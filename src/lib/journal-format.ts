/**
 * Journal entries are stored as a small Markdown subset, written by the editor
 * (`journal-markdown.ts`) and read back here for display, without loading the
 * editor. Older entries are plain text, which is already valid.
 *
 *   # Title   ## Heading   ### Subheading
 *   **bold**  *italic*  ++underline++  ~~strikethrough~~
 *   * bullet   - dash   1. numbered   - [ ] to do   - [x] done
 *
 * Every line is its own block, so line breaks survive as they were typed.
 */

export type Span = { text: string; bold?: true; italic?: true; underline?: true; strike?: true };

export type Block =
  | { kind: "paragraph"; spans: Span[] }
  | { kind: "title" | "heading" | "subheading"; spans: Span[] }
  | { kind: "bullet" | "dash"; items: Span[][] }
  | { kind: "number"; start: number; items: Span[][] }
  | { kind: "check"; items: { checked: boolean; index: number; spans: Span[] }[] };

const HEADING = /^(#{1,6}) (.*)$/;
const CHECK = /^\s*[-*+] \[( |x|X)\] ?(.*)$/;
const BULLET = /^\s*([-*+]) (.*)$/;
const NUMBER = /^\s*(\d+)\. (.*)$/;
const HEADINGS = ["title", "heading", "subheading"] as const;

type Format = "bold" | "italic" | "underline" | "strike";
const DELIMITERS: [string, Format][] = [
  ["**", "bold"],
  ["~~", "strike"],
  ["++", "underline"],
  ["*", "italic"],
];

/**
 * Whether a delimiter at `from` opens a format: text follows it straight away,
 * isn't the delimiter again, and the delimiter appears again, unescaped, after
 * at least one character. So `2 * 3`, a lone `**` and `a ** b **` stay as typed.
 */
function opens(text: string, delimiter: string, from: number) {
  const start = from + delimiter.length;
  if (!/\S/.test(text[start] ?? "") || text.startsWith(delimiter, start)) return false;
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] === "\\") i++;
    else if (text.startsWith(delimiter, i)) return true;
  }
  return false;
}

/** One line's text and its bold, italic, underline and strikethrough runs. */
export function parseInline(text: string): Span[] {
  const spans: Span[] = [];
  const on: Partial<Record<Format, true>> = {};
  let run = "";
  const flush = () => {
    if (run) spans.push({ text: run, ...on });
    run = "";
  };

  for (let i = 0; i < text.length; ) {
    const char = text[i];
    // A backslash before punctuation keeps it literal.
    if (char === "\\" && /[!-/:-@[-`{-~]/.test(text[i + 1] ?? "")) {
      run += text[i + 1];
      i += 2;
      continue;
    }
    // Numeric references, which the editor writes for a few characters.
    const ref = /^&#(x[0-9a-f]+|\d+);/i.exec(text.slice(i));
    if (ref) {
      const code = ref[1][0].toLowerCase() === "x" ? parseInt(ref[1].slice(1), 16) : Number(ref[1]);
      run += code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ref[0];
      i += ref[0].length;
      continue;
    }
    const match = DELIMITERS.find(([d, format]) => text.startsWith(d, i) && (on[format] || opens(text, d, i)));
    if (match) {
      const [delimiter, format] = match;
      flush();
      if (on[format]) delete on[format];
      else on[format] = true;
      i += delimiter.length;
      continue;
    }
    run += char;
    i++;
  }
  flush();
  return spans;
}

/** The entry's blocks, for display. */
export function parseEntry(markdown: string): Block[] {
  const blocks: Block[] = [];
  let checks = 0;
  for (const line of markdown.split("\n")) {
    const last = blocks.at(-1);
    let m: RegExpExecArray | null;
    if ((m = HEADING.exec(line))) {
      blocks.push({ kind: HEADINGS[Math.min(m[1].length, 3) - 1], spans: parseInline(m[2]) });
    } else if ((m = CHECK.exec(line))) {
      const item = { checked: m[1] !== " ", index: checks++, spans: parseInline(m[2]) };
      if (last?.kind === "check") last.items.push(item);
      else blocks.push({ kind: "check", items: [item] });
    } else if ((m = BULLET.exec(line))) {
      const kind = m[1] === "-" ? "dash" : "bullet";
      if (last?.kind === kind) last.items.push(parseInline(m[2]));
      else blocks.push({ kind, items: [parseInline(m[2])] });
    } else if ((m = NUMBER.exec(line))) {
      if (last?.kind === "number") last.items.push(parseInline(m[2]));
      else blocks.push({ kind: "number", start: Number(m[1]), items: [parseInline(m[2])] });
    } else {
      blocks.push({ kind: "paragraph", spans: parseInline(line) });
    }
  }
  return blocks;
}

const plain = (spans: Span[]) => spans.map((s) => s.text).join("");

/** What the entry says, without its formatting: one line per block or list item. */
export function visibleText(markdown: string): string {
  return parseEntry(markdown)
    .flatMap((block) => {
      if ("spans" in block) return [plain(block.spans)];
      return block.kind === "check" ? block.items.map((item) => plain(item.spans)) : block.items.map(plain);
    })
    .join("\n");
}

/** Ticks or unticks the `index`th checklist item (counting from 0). */
export function toggleCheck(markdown: string, index: number): string {
  let seen = 0;
  return markdown
    .split("\n")
    .map((line) => {
      if (!CHECK.test(line) || seen++ !== index) return line;
      return line.replace(/\[( |x|X)\]/, (box) => (box === "[ ]" ? "[x]" : "[ ]"));
    })
    .join("\n");
}
