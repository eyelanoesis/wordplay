// The crossword page: the web as a self-writing crossword on an endless grid,
// words crossing at shared letters, crossing cells tinted by the dimension
// that binds them. It has its own model — the codex and orrery share theirs.
//
// Ported from `CrosswordPageView` in the frozen Swift `WebExplorerView.swift`.
import type { Relation } from "../engine";
import { CrosswordModel, cellKey, cellOf, type Cell } from "./crosswordModel";
import { connections, findPath, pronOf } from "./engineAdapter";
import { REL_META } from "./relMeta";
import { S } from "./settings";
import { chime, infection } from "./sound";
import { V } from "./view";

const CELL = 34;
const PAPER = "#f6f4ed";
const INK = "33,31,28";
const FRONTIER = "33,107,97"; // verdigris — unexplored, click to grow
const VIRAL = "184,38,31"; // grew on its own
const MONO = "ui-monospace, Menlo, Consolas, monospace";

/** The weave log's word for each kind of crossing. */
const NOTATION: Record<Relation, string> = {
  anagram: "letter permutation",
  oneLetter: "single-letter mutation",
  homophone: "identical phonetics",
  rhyme: "rhyme bond",
  fusion: "phonetic fusion",
  hidden: "substring",
  audible: "audible substring",
  reversal: "mirror word",
  association: "semantic association",
};

const X = new CrosswordModel();
let camX = 0,
  camY = 0,
  zoom = 1;
let hovered: string | null = null;
let busy = false;
let lastSpread = 0;
/** bumped by clear/seed, so a chain still being woven knows to stop */
let generation = 0;

const $ = (id: string): HTMLElement => document.getElementById(id)!;

// ── the panel: log, status, count ─────────────────────────────────────────

const logLines: string[] = [];

function record(line: string): void {
  logLines.push(`[${new Date().toTimeString().slice(0, 8)}] ${line}`);
  if (logLines.length > 200) logLines.shift();
  renderLog();
}

function renderLog(): void {
  const el = $("weavelines");
  el.replaceChildren(
    ...(logLines.length ? logLines : ["> awaiting first word_"]).map((l) => {
      const div = document.createElement("div");
      if (l.includes("!!")) div.className = "v";
      div.textContent = l;
      return div;
    }),
  );
  el.parentElement!.scrollTop = el.parentElement!.scrollHeight;
}

function setStatus(s: string): void {
  $("cwstatus").textContent = s;
}

function updateCount(): void {
  $("cwcount").textContent = X.isFull
    ? "page full — clear to begin again"
    : `${X.placed.length} words woven`;
}

/** Point the shared inscribe button at this page's words and state. */
export function crosswordSyncHud(): void {
  if (V.page !== "crossword") return;
  const to = ($("toword") as HTMLInputElement).value.trim();
  const go = $("go") as HTMLButtonElement;
  go.textContent = to ? "Weave path" : "Lay it down";
  go.disabled = busy;
}

function setBusy(on: boolean): void {
  busy = on;
  crosswordSyncHud();
}

// ── growth ────────────────────────────────────────────────────────────────

export function crosswordClear(): void {
  generation++;
  X.clear();
  hovered = null;
  camX = camY = 0;
  zoom = 1;
  logLines.length = 0;
  setBusy(false);
  setStatus("");
  renderLog();
  updateCount();
}

function seed(word: string): void {
  crosswordClear();
  X.seed(word, Date.now());
  updateCount();
}

function expand(target: string, auto: boolean): void {
  if (busy) return;
  if (!S.relationsOn.size) {
    setStatus("all dimensions are off — switch some on in the ☰ menu or click the legend below");
    return;
  }
  setBusy(true);
  const mine = generation;
  const count = auto ? Math.max(1, S.perRelation - 2) : S.perRelation;
  setTimeout(() => {
    if (mine !== generation) return; // cleared or reseeded meanwhile
    const found = connections(target, count, S.relationsOn);
    let woven = 0;
    for (const c of found) {
      if (X.weave(c.word, target, c.relation, c.detail, auto, Date.now())) woven++;
    }
    X.markExpanded(target);
    if (woven > 0) {
      record(
        auto
          ? `!! ${target} grew · +${woven} words`
          : `${target}: wove ${woven} of ${found.length} connections`,
      );
      if (auto) infection();
      else chime(X.entry(target)?.relation ?? null);
    } else {
      record(`${target}: no room to weave`);
    }
    updateCount();
    setBusy(false);
  }, 10);
}

function weavePath(a: string, b: string): void {
  setBusy(true);
  setStatus(`searching for a way from ${a} to ${b}…`);
  const asked = generation;
  setTimeout(() => {
    if (asked !== generation) return;
    const steps = findPath(a, b); // the classic road, as on the Mac
    if (!steps || steps.length < 2) {
      setStatus(steps ? "same word twice — nothing to weave" : "no path found within search bounds");
      setBusy(false);
      return;
    }
    seed(steps[0]!.word);
    setBusy(true);
    record(`path ${a} ⇢ ${b}: weaving.`);
    chime(null);
    const mine = generation;
    const finish = (status: string): void => {
      setStatus(status);
      setBusy(false);
    };
    const lay = (i: number): void => {
      if (mine !== generation) return;
      const prev = steps[i - 1]!.word;
      const step = steps[i]!;
      const rel = step.relation ?? "rhyme";
      if (!X.weave(step.word, prev, rel, step.detail, false, Date.now())) {
        record(`${step.word}: no legal crossing — chain breaks here`);
        finish("the chain could not be fully woven — some links share no letters");
        return;
      }
      record(`${prev} ⨯ ${step.word} · ${NOTATION[rel]}`);
      chime(step.relation);
      X.markExpanded(step.word);
      updateCount();
      if (i + 1 < steps.length) setTimeout(() => lay(i + 1), 450);
      else finish(`path woven: ${a} ⇢ ${b}, ${steps.length - 1} crossings`);
    };
    setTimeout(() => lay(1), 450);
  }, 30);
}

export function crosswordGo(a: string, b: string): void {
  if (!a || busy) return;
  if (b) {
    weavePath(a, b);
    return;
  }
  seed(a);
  record(`${a}: laid across the page.`);
  chime(null);
  expand(a, false);
}

/** While this page shows and self-writing plays, it grows an unexplored word. */
export function startCrosswordLoop(): void {
  setInterval(() => {
    if (V.page !== "crossword" || !S.autoSpread || busy || X.isFull || !S.relationsOn.size) return;
    if (Date.now() - lastSpread < S.cadenceSeconds * 1000) return;
    const unopened = X.placed.filter((p) => !p.expanded);
    if (!unopened.length) return;
    lastSpread = Date.now();
    expand(unopened[Math.floor(Math.random() * unopened.length)]!.id, true);
  }, 500);
}

// ── drawing ───────────────────────────────────────────────────────────────

export function drawCrossword(ctx: CanvasRenderingContext2D, W: number, H: number): void {
  const now = Date.now();
  const ox = W / 2 + camX,
    oy = H / 2 + camY;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  const left = -ox / zoom,
    top = -oy / zoom,
    right = left + W / zoom,
    bottom = top + H / zoom;

  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(zoom, zoom);

  // Faint ruled grid across the visible page.
  ctx.beginPath();
  for (let x = Math.floor(left / CELL) * CELL; x < right; x += CELL) {
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
  }
  for (let y = Math.floor(top / CELL) * CELL; y < bottom; y += CELL) {
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
  }
  ctx.strokeStyle = `rgba(${INK},0.045)`;
  ctx.lineWidth = 1 / zoom;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const entry of X.placed) {
    const grown = 1 - Math.pow(1 - Math.min((now - entry.born) / 400, 1), 3);
    const isCurrent = entry.id === X.current;
    const isHovered = entry.id === hovered;
    const pulse = isCurrent ? 0.75 + (0.25 * (1 + Math.sin((now / 1000) * 2.2))) / 2 : 1;
    // Navigation ink: red = self-written, verdigris = unexplored, dark = grown.
    const rgb = entry.viral ? VIRAL : !entry.expanded && entry.relation ? FRONTIER : INK;
    entry.letters.forEach((ch, k) => {
      const cell = cellOf(entry, k);
      const x = cell.x * CELL,
        y = cell.y * CELL;
      if (x > right || x + CELL < left || y > bottom || y + CELL < top) return;
      ctx.beginPath();
      ctx.roundRect(x + 1.2, y + 1.2, CELL - 2.4, CELL - 2.4, 4);
      const tint = X.crossings.get(cellKey(cell));
      ctx.globalAlpha = grown * (tint ? 0.3 : entry.viral ? 0.1 : 1);
      ctx.fillStyle = tint ? REL_META[tint].color : entry.viral ? "#f2594d" : "#fff";
      ctx.fill();
      ctx.globalAlpha = grown;
      ctx.strokeStyle = `rgba(${INK},${isCurrent ? 1 : isHovered ? 0.7 : 0.22})`;
      ctx.lineWidth = isCurrent ? 1.8 : 1;
      ctx.stroke();
      ctx.globalAlpha = grown * pulse;
      ctx.fillStyle = `rgb(${rgb})`;
      ctx.font = `bold ${CELL * 0.5}px ${MONO}`;
      ctx.fillText(ch.toUpperCase(), x + CELL / 2, y + CELL / 2);
    });
  }
  ctx.restore();

  if (!X.placed.length) {
    ctx.fillStyle = `rgba(${INK},0.35)`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const lines =
      W < 720
        ? ["type a word — then grow it,", "or press play to let it write itself"]
        : ["type a word — then grow it, or press play to let it write itself"];
    ctx.font = `${W < 720 ? 14 : 18}px ${MONO}`;
    lines.forEach((l, i) => ctx.fillText(l, W / 2, H / 2 + i * 22));
    return;
  }
  drawHoverCard(ctx, W, H);
}

function drawHoverCard(ctx: CanvasRenderingContext2D, W: number, H: number): void {
  const entry = hovered && !panning ? X.entry(hovered) : undefined;
  if (!entry) return;
  const lines: string[] = [];
  if (entry.relation) {
    const meta = REL_META[entry.relation];
    lines.push(`${meta.name} — ${meta.explanation}`);
  }
  lines.push(entry.detail);
  const phones = pronOf(entry.id);
  if (phones) lines.push(`/${phones.join(" ")}/`);
  lines.push(
    entry.viral
      ? "woven by the puzzle itself · click to grow it"
      : "click to grow its connections",
  );

  ctx.font = `12px ${MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const maxW = Math.min(420, W - 32);
  const wrapped: string[] = [];
  for (const line of lines) {
    let cur = "";
    for (const word of line.split(" ")) {
      const next = cur ? `${cur} ${word}` : word;
      if (cur && ctx.measureText(next).width > maxW) {
        wrapped.push(cur);
        cur = word;
      } else cur = next;
    }
    wrapped.push(cur);
  }
  const lineH = 16;
  const w = Math.max(...wrapped.map((l) => ctx.measureText(l).width));
  const h = wrapped.length * lineH;
  const ax = W / 2 + camX + entry.start.x * CELL * zoom;
  const ay = H / 2 + camY + entry.start.y * CELL * zoom;
  const x = Math.min(Math.max(ax, 16), W - w - 16);
  let y = ay - h - 16;
  if (y < 8) y = ay + CELL * zoom + 12;

  ctx.beginPath();
  ctx.roundRect(x - 8, y - 5, w + 16, h + 10, 6);
  ctx.fillStyle = "rgba(255,255,255,0.97)";
  ctx.fill();
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = entry.relation ? REL_META[entry.relation].color : `rgb(${INK})`;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = `rgba(${INK},0.9)`;
  wrapped.forEach((l, i) => ctx.fillText(l, x, y + i * lineH));
}

/** Export the visible page at 2×, whatever the screen's own density. */
export function crosswordSavePng(W: number, H: number): void {
  if (!X.placed.length) return;
  const c = document.createElement("canvas");
  c.width = W * 2;
  c.height = H * 2;
  const ctx = c.getContext("2d")!;
  ctx.scale(2, 2);
  drawCrossword(ctx, W, H);
  const a = document.createElement("a");
  a.download = `crossword-${X.current ?? "web"}.png`;
  a.href = c.toDataURL("image/png");
  a.click();
  setStatus(`saved ${a.download}`);
}

// ── input: tap grows a word, drag pans the page, wheel/pinch zooms ─────────

const pointers = new Map<number, { x: number; y: number }>();
let panning = false;
let dragging = false;
let startX = 0,
  startY = 0,
  lastX = 0,
  lastY = 0;
let pinchDist = 0;

function cellAt(px: number, py: number, W: number, H: number): Cell {
  return {
    x: Math.floor((px - W / 2 - camX) / zoom / CELL),
    y: Math.floor((py - H / 2 - camY) / zoom / CELL),
  };
}

/** Zoom about a screen point: the world under it stays put. */
function zoomAbout(px: number, py: number, factor: number, W: number, H: number): void {
  const next = Math.min(4, Math.max(0.25, zoom * factor));
  const wx = (px - W / 2 - camX) / zoom,
    wy = (py - H / 2 - camY) / zoom;
  zoom = next;
  camX = px - W / 2 - wx * next;
  camY = py - H / 2 - wy * next;
}

function pinchState(): { d: number; x: number; y: number } {
  const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
  return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function crosswordPointerDown(e: PointerEvent): void {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    pinchDist = pinchState().d;
    dragging = panning = false;
    return;
  }
  dragging = true;
  panning = false;
  startX = lastX = e.clientX;
  startY = lastY = e.clientY;
}

export function crosswordPointerMove(e: PointerEvent, W: number, H: number): void {
  if (!pointers.has(e.pointerId)) {
    if (e.pointerType === "mouse") hovered = X.wordAt(cellAt(e.clientX, e.clientY, W, H));
    return;
  }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const p = pinchState();
    if (pinchDist > 0) zoomAbout(p.x, p.y, p.d / pinchDist, W, H);
    pinchDist = p.d;
    return;
  }
  if (!dragging) return;
  if (Math.hypot(e.clientX - startX, e.clientY - startY) > 6) panning = true;
  if (panning) {
    camX += e.clientX - lastX;
    camY += e.clientY - lastY;
  }
  lastX = e.clientX;
  lastY = e.clientY;
}

export function crosswordPointerUp(e: PointerEvent, W: number, H: number): void {
  if (!pointers.delete(e.pointerId)) return;
  if (pointers.size < 2) pinchDist = 0;
  const tapped = dragging && !panning && e.type === "pointerup";
  dragging = panning = false;
  if (!tapped) return;
  const hit = X.wordAt(cellAt(e.clientX, e.clientY, W, H));
  if (e.pointerType !== "mouse" && hovered !== hit) {
    hovered = hit; // touch: first tap explains, second grows
    return;
  }
  if (hit) expand(hit, false);
}

export function crosswordPointerLeave(e: PointerEvent): void {
  // a lifted finger also "leaves"; the word it revealed must stay armed
  if (e.pointerType === "mouse") hovered = null;
}

export function crosswordWheel(e: WheelEvent, W: number, H: number): void {
  // Trackpads send small deltas and pinches arrive as ctrl+wheel; a mouse
  // notch is ~100px, so cap the step.
  const step = Math.max(-0.1, Math.min(0.1, -e.deltaY * (e.ctrlKey ? 0.01 : 0.004)));
  zoomAbout(e.clientX, e.clientY, Math.exp(step), W, H);
}

/** Draw the panel's resting state at boot. */
export function initCrossword(): void {
  renderLog();
  updateCount();
}
