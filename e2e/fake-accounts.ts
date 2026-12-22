import type { BrowserContext, Route } from "@playwright/test";

type Row = Record<string, unknown>;
const KEYS: Record<string, string[]> = {
  journal_entries: ["user_id", "id"],
  checkins: ["user_id", "id"],
  breath_sessions: ["user_id", "at"],
  practice_ticks: ["user_id", "week", "day"],
};
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
  "access-control-expose-headers": "*",
  // Without it the client doesn't trust the error codes.
  "x-supabase-api-version": "2024-01-01",
};

/**
 * Stands in for Supabase Auth and the account tables, so tests never create
 * accounts in the real project. Attach it to several contexts to act as
 * several devices. Like the real policies, it only serves a person their own
 * rows. Everything else (quotes) still goes to Supabase.
 */
export class FakeAccounts {
  users = new Map<string, { id: string; email: string; password: string }>();
  tables: Record<string, Row[]> = { journal_entries: [], checkins: [], breath_sessions: [], practice_ticks: [] };
  /** Table requests fail while true. */
  broken = false;

  async attach(context: BrowserContext) {
    await context.route(/\/auth\/v1\//, (route) => this.auth(route));
    await context.route(/\/rest\/v1\/(journal_entries|checkins|breath_sessions|practice_ticks|rpc\/delete_account)/, (route) =>
      this.rest(route),
    );
  }

  private json = (route: Route, status: number, body: unknown) =>
    route.fulfill({ status, headers: CORS, contentType: "application/json", body: JSON.stringify(body) });

  private session(user: { id: string; email: string }) {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    return {
      access_token: `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: user.id, exp, role: "authenticated" })}.c2ln`,
      token_type: "bearer",
      expires_in: 3600,
      expires_at: exp,
      refresh_token: `refresh-${user.id}`,
      user: { id: user.id, email: user.email, aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "" },
    };
  }

  private auth(route: Route) {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    if (url.pathname.endsWith("/logout")) return route.fulfill({ status: 204, headers: CORS });
    if (url.pathname.endsWith("/user") && request.method() === "PUT") return this.updateUser(route);
    const { email, password } = request.postDataJSON() ?? {};
    const user = this.users.get(email);
    if (url.pathname.endsWith("/signup")) {
      if (user) return this.json(route, 422, { code: "user_already_exists", message: "User already registered" });
      const created = { id: crypto.randomUUID(), email, password };
      this.users.set(email, created);
      return this.json(route, 200, this.session(created));
    }
    if (url.searchParams.get("grant_type") === "password" && user?.password === password && user) {
      return this.json(route, 200, this.session(user));
    }
    return this.json(route, 400, { code: "invalid_credentials", message: "Invalid login credentials" });
  }

  /** Changes the signed-in person's password, refusing the one they have. */
  private updateUser(route: Route) {
    const request = route.request();
    const token = request.headers()["authorization"]?.split(".")[1];
    const me = token && JSON.parse(Buffer.from(token, "base64url").toString()).sub;
    const user = [...this.users.values()].find((u) => u.id === me);
    if (!user) return this.json(route, 401, { code: "bad_jwt", message: "invalid JWT" });
    const { password } = request.postDataJSON() ?? {};
    if (password === user.password) {
      return this.json(route, 422, { code: "same_password", message: "New password should be different" });
    }
    user.password = password;
    return this.json(route, 200, this.session(user).user);
  }

  private rest(route: Route) {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    if (this.broken) return this.json(route, 503, { message: "unavailable" });
    const url = new URL(request.url());
    const table = url.pathname.split("/").pop()!;
    const token = request.headers()["authorization"]?.split(".")[1];
    const me = token && JSON.parse(Buffer.from(token, "base64url").toString()).sub;
    if (!me) return this.json(route, 401, { code: "42501", message: "permission denied" });

    if (table === "delete_account") {
      for (const [email, user] of this.users) if (user.id === me) this.users.delete(email);
      for (const name of Object.keys(this.tables)) this.tables[name] = this.tables[name].filter((r) => r.user_id !== me);
      return route.fulfill({ status: 204, headers: CORS });
    }

    const filters = [...url.searchParams].filter(([, value]) => /^(eq|gte)\./.test(value));
    const matches = (row: Row) =>
      row.user_id === me &&
      filters.every(([column, value]) => {
        const [, op, wanted] = /^(eq|gte)\.(.*)$/.exec(value)!;
        return op === "eq" ? String(row[column]) === wanted : String(row[column]) >= wanted;
      });

    if (request.method() === "GET") return this.json(route, 200, this.tables[table].filter(matches));
    if (request.method() === "DELETE") {
      this.tables[table] = this.tables[table].filter((row) => !matches(row));
      return route.fulfill({ status: 204, headers: CORS });
    }
    const rows: Row[] = [request.postDataJSON()].flat();
    if (rows.some((row) => row.user_id !== me)) return this.json(route, 403, { code: "42501", message: "row-level security" });
    const id = (row: Row) => KEYS[table].map((key) => row[key]).join("|");
    const incoming = new Set(rows.map(id));
    this.tables[table] = [...this.tables[table].filter((row) => !incoming.has(id(row))), ...rows];
    return route.fulfill({ status: 201, headers: CORS });
  }
}
