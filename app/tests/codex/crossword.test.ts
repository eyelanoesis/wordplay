// The crossword grid's rules, as the Swift CrosswordModel applies them.
import { describe, expect, test } from "vitest";
import { CrosswordModel, MAX_WORDS, cellKey, cellOf } from "../../src/codex/crosswordModel";

function seeded(word: string): CrosswordModel {
  const m = new CrosswordModel();
  m.seed(word, 0);
  return m;
}

describe("crossword grid", () => {
  test("seedIsCenteredAndHorizontal", () => {
    const e = seeded("stone").entry("stone")!;
    expect(e.start).toEqual({ x: -2, y: 0 });
    expect(e.horizontal).toBe(true);
    expect(e.relation).toBeNull();
  });

  test("weavesAcrossTheHostMiddleOut", () => {
    const m = seeded("stone");
    expect(m.weave("notes", "stone", "anagram", "d", false, 0)).toBe(true);
    const e = m.entry("notes")!;
    // the host's middle letter (o, x=0) is tried first; notes has o at 1
    expect(e.horizontal).toBe(false);
    expect(e.start).toEqual({ x: 0, y: -1 });
    expect(m.crossings.get(cellKey({ x: 0, y: 0 }))).toBe("anagram");
    expect(m.wordAt({ x: 0, y: 0 })).toBe("notes"); // newest on top
  });

  test("refusesDuplicatesStrangersAndNoSharedLetter", () => {
    const m = seeded("stone");
    expect(m.weave("stone", "stone", "rhyme", "", false, 0)).toBe(false);
    expect(m.weave("tone", "absent", "rhyme", "", false, 0)).toBe(false);
    expect(m.weave("hazy", "stone", "rhyme", "", false, 0)).toBe(false);
    expect(m.placed).toHaveLength(1);
  });

  test("neverTouchesAParallelNeighbor", () => {
    const m = seeded("to");
    expect(m.weave("oat", "to", "hidden", "", false, 0)).toBe(true); // vertical on o
    // the only other crossing is on t, flush beside "oat"
    expect(m.weave("tin", "to", "rhyme", "", false, 0)).toBe(false);
  });

  test("everyCellAgreesAfterManyWeaves", () => {
    const m = seeded("everything");
    const words = ["thing", "very", "ever", "ring", "night", "grin", "think", "eighty", "nerve"];
    let host = "everything";
    for (const w of words) if (m.weave(w, host, "hidden", "", true, 0)) host = w;
    expect(m.placed.length).toBeGreaterThan(4);
    for (const p of m.placed) {
      p.letters.forEach((ch, k) => expect(m.letters.get(cellKey(cellOf(p, k)))).toBe(ch));
      expect(m.letters.has(cellKey(cellOf(p, -1)))).toBe(false);
      expect(m.letters.has(cellKey(cellOf(p, p.letters.length)))).toBe(false);
    }
  });

  test("clearForgetsEverythingAndPageHasALimit", () => {
    const m = seeded("stone");
    m.weave("notes", "stone", "anagram", "", false, 0);
    m.clear();
    expect(m.placed).toHaveLength(0);
    expect(m.letters.size + m.crossings.size).toBe(0);
    expect(m.wordAt({ x: 0, y: 0 })).toBeNull();
    expect(MAX_WORDS).toBe(120);
  });
});
