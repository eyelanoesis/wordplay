// Regressions: the orrery once drew its rings and threads but no words, and
// lost words when one faded in the same beat that another arrived.
import { expect, test } from "vitest";
import { M, type CodexWord } from "../../src/codex/model";
import { drawOrrery, O, rebuildPositions } from "../../src/codex/orrery";

function word(id: string, parent: string | null): CodexWord {
  return {
    id, parent, rel: parent ? "rhyme" : null, detail: "", x: 0, y: 0, dx: 0, dy: 0,
    gen: parent ? 1 : 0, born: Date.now() - 5000, expanded: false, viral: false,
    cx: null, cy: null, cr: 0, expandedAt: null, dying: null,
  };
}

test("orreryDrawsItsWords", () => {
  M.words = [word("moon", null), word("june", "moon")];
  const written: string[] = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (t, k) => {
      if (k === "fillText") return (s: string) => written.push(s);
      if (k === "createRadialGradient") return () => ({ addColorStop() {} });
      return k in t ? t[k as string] : () => {};
    },
  }) as unknown as CanvasRenderingContext2D;
  drawOrrery(ctx, 800, 600, true);
  expect(written.sort()).toEqual(["june", "moon"]);
});

test("orreryRelaysOutWhenOneWordReplacesAnother", () => {
  M.words = [word("moon", null), word("june", "moon")];
  rebuildPositions();
  M.words = [word("moon", null), word("tune", "moon")];
  rebuildPositions();
  expect(O.positions.has("tune")).toBe(true);
});
