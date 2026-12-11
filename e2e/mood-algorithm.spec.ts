import { expect, test } from "@playwright/test";
import { HARD_REASONS, assessMood, describe, toggleReason } from "../src/lib/mood";

// Pure functions: run once, not per viewport.
test.beforeEach(({}, info) => test.skip(info.project.name !== "mobile", "pure logic, one project"));

test.describe("assessMood", () => {
  test("Great and Good assign no mood, whatever the reasons", () => {
    expect(assessMood("great", ["slept"])).toEqual({ mood: null, intensity: null });
    expect(assessMood("good", ["done", "people"])).toEqual({ mood: null, intensity: null });
  });

  test("each single reason points to its mood", () => {
    const expected = {
      racing: "anxiety",
      worried: "anxiety",
      empty: "burnout",
      plate: "overwhelm",
      lonely: "sadness",
      wrong: "sadness",
    };
    for (const [id, mood] of Object.entries(expected)) {
      expect(assessMood("low", [id]).mood, id).toBe(mood);
    }
  });

  test("intensity comes from the overall answer", () => {
    expect(assessMood("okay", ["empty"]).intensity).toBe("mild");
    expect(assessMood("low", ["empty"]).intensity).toBe("moderate");
    expect(assessMood("rough", ["empty"]).intensity).toBe("strong");
  });

  test("weights add up across two reasons", () => {
    // anxiety 2 + overwhelm (1 + 3): overwhelm wins.
    expect(assessMood("low", ["worried", "plate"]).mood).toBe("overwhelm");
    // sadness 2, anxiety (1 + 2): anxiety wins even though "wrong" was first.
    expect(assessMood("low", ["wrong", "worried"]).mood).toBe("anxiety");
  });

  test("a tie goes to the first reason picked", () => {
    expect(assessMood("rough", ["racing", "lonely"]).mood).toBe("anxiety");
    expect(assessMood("rough", ["lonely", "racing"]).mood).toBe("sadness");
    expect(assessMood("okay", ["empty", "plate"]).mood).toBe("burnout");
  });

  test("'Not sure' gives no mood but keeps the intensity", () => {
    expect(assessMood("low", ["unsure"])).toEqual({ mood: null, intensity: "moderate" });
  });

  test("unknown reasons are ignored", () => {
    expect(assessMood("low", ["nope", "plate"]).mood).toBe("overwhelm");
  });

  test("every hard reason except 'Not sure' points somewhere", () => {
    for (const r of HARD_REASONS) {
      expect(Object.keys(r.weights).length > 0, r.id).toBe(!r.exclusive);
    }
  });
});

test.describe("toggleReason", () => {
  test("keeps at most two, dropping the oldest", () => {
    let picked: string[] = [];
    picked = toggleReason(picked, "racing", "low");
    picked = toggleReason(picked, "empty", "low");
    picked = toggleReason(picked, "plate", "low");
    expect(picked).toEqual(["empty", "plate"]);
  });

  test("tapping a picked reason unpicks it", () => {
    expect(toggleReason(["racing", "empty"], "racing", "low")).toEqual(["empty"]);
  });

  test("'Not sure' can't be combined", () => {
    expect(toggleReason(["racing", "empty"], "unsure", "low")).toEqual(["unsure"]);
    expect(toggleReason(["unsure"], "racing", "low")).toEqual(["racing"]);
  });
});

test("describe", () => {
  expect(describe("low", "anxiety")).toBe("Low · Anxious");
  expect(describe("good", null)).toBe("Good · Doing well");
  expect(describe("okay", null)).toBe("Okay");
});
