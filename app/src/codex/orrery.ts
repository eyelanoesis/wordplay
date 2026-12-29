// The orrery: the codex in the round.
//
// The same inscriptions as the flat codex, lifted into three dimensions —
// words as bodies in an armillary sphere, chained outward from the seed at the
// center. Navigated like a 3D modelling app: drag to orbit, wheel/pinch to
// dolly, ⌥-drag (or two-finger drag) to pan. Shares the codex's model, so both
// pages show one web.
//
// Ported 1:1 from the frozen Swift `OrreryPageView.swift` (v7.x); the layout,
// projection, and ink are the same maths.
import { M, expand, type CodexWord } from "./model";
import { REL_META } from "./relMeta";
import { S } from "./settings";
import { pronOf } from "./engineAdapter";

type Vec3 = [number, number, number];

const INK = "82,56,31";
const OCHRE = "158,46,26";
const FRONTIER = "33,107,97"; // verdigris — the unopened edge

export const O = {
  yaw: 0.6,
  pitch: -0.3,
  dist: 720,
  panX: 0,
  panY: 0,
  hovered: null as string | null,
  /** eased orbit pivot — the sphere turns around the active word */
  anchor: [0, 0, 0] as Vec3,
  positions: new Map<string, Vec3>(),
  /** the inscriptions last laid out, to know when to relayout */
  builtFor: "",
};

// ── layout ────────────────────────────────────────────────────────────────
// Deterministic, derived from the codex's parent chains: seed at the origin;
// each child leaves its parent along a seeded direction biased outward, so
// chains of circles become chains of arms.

function randUnit(seed: number): Vec3 {
  let h = seed >>> 0;
  const next = (): number => {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return ((h >>> 11) % 2000) / 1000 - 1; // -1…1
  };
  let v: Vec3 = [next(), next(), next()];
  const len = Math.hypot(v[0], v[1], v[2]);
  if (len < 0.001) v = [0, 1, 0];
  return norm(v);
}

function norm(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function rebuildPositions(): void {
  const token = M.words.map((w) => w.id).join(" ");
  if (O.builtFor === token) return;
  O.builtFor = token;
  const out = new Map<string, Vec3>();
  for (const w of M.words) {
    // parents precede children in insertion order
    if (w.gen === 0) {
      out.set(w.id, [0, 0, 0]);
      continue;
    }
    const pp = w.parent ? out.get(w.parent) : undefined;
    if (!pp) {
      const r = randUnit(hashStr(w.id));
      out.set(w.id, [r[0] * 240, r[1] * 240, r[2] * 240]);
      continue;
    }
    const outward = Math.hypot(pp[0], pp[1], pp[2]) < 0.001 ? randUnit(hashStr(w.id)) : norm(pp);
    const jitter = randUnit(Math.imul(hashStr(w.id), 31) + w.gen);
    const dir = norm([
      outward[0] + jitter[0] * 1.1,
      outward[1] + jitter[1] * 1.1,
      outward[2] + jitter[2] * 1.1,
    ]);
    const reach = 150 * Math.pow(0.92, w.gen - 1);
    out.set(w.id, [pp[0] + dir[0] * reach, pp[1] + dir[1] * reach, pp[2] + dir[2] * reach]);
  }
  O.positions = out;
}

// ── projection ────────────────────────────────────────────────────────────

function rotated(v: Vec3): Vec3 {
  const cy = Math.cos(O.yaw),
    sy = Math.sin(O.yaw);
  const cp = Math.cos(O.pitch),
    sp = Math.sin(O.pitch);
  const x = v[0] * cy + v[2] * sy;
  const z0 = -v[0] * sy + v[2] * cy;
  const y = v[1] * cp - z0 * sp;
  const z = v[1] * sp + z0 * cp;
  return [x, y, z];
}

/** Screen point + scale, or null when behind the near plane. */
function project(v: Vec3, W: number, H: number): { x: number; y: number; s: number } | null {
  const p = rotated([v[0] - O.anchor[0], v[1] - O.anchor[1], v[2] - O.anchor[2]]);
  const depth = p[2] + O.dist;
  if (depth <= 80) return null;
  const s = 560 / depth;
  return { x: W / 2 + O.panX + p[0] * s, y: H / 2 + O.panY + p[1] * s, s };
}

export function nearestWord(px: number, py: number, W: number, H: number, reach = 28): string | null {
  let best: [string, number] | null = null;
  for (const w of M.words) {
    const pos = O.positions.get(w.id);
    if (!pos) continue;
    const p = project(pos, W, H);
    if (!p) continue;
    const d = Math.hypot(p.x - px, p.y - py);
    if (d < reach && (best === null || d < best[1])) best = [w.id, d];
  }
  return best ? best[0] : null;
}

// ── drawing ───────────────────────────────────────────────────────────────

export function drawOrrery(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  ready: boolean,
): void {
  // Words are born on the wall clock, not on the animation-frame clock (which
  // counts from page load) — mixing them drives every word's alpha below zero.
  const nowMs = Date.now();
  rebuildPositions();

  // The orbit pivot glides to the active word — the anchor of the view.
  const target = (M.current && O.positions.get(M.current)) || ([0, 0, 0] as Vec3);
  O.anchor = [
    O.anchor[0] + (target[0] - O.anchor[0]) * 0.06,
    O.anchor[1] + (target[1] - O.anchor[1]) * 0.06,
    O.anchor[2] + (target[2] - O.anchor[2]) * 0.06,
  ];

  // Parchment wash, same hand as the codex.
  const g = ctx.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, Math.max(W, H) * 0.8);
  g.addColorStop(0, "#eee3ca");
  g.addColorStop(1, "#d9c8a1");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  drawArmillary(ctx, W, H);

  if (!M.words.length) {
    ctx.fillStyle = `rgba(${INK},0.45)`;
    ctx.font = "italic 20px Georgia";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      ready ? "speak a word, and the sphere will turn around it" : "the codex is being bound…",
      W / 2,
      H / 2,
    );
    return;
  }

  // Edges first (parent → child), then words back-to-front.
  ctx.lineWidth = 0.7;
  for (const w of M.words) {
    if (!w.parent) continue;
    const a = O.positions.get(w.parent);
    const b = O.positions.get(w.id);
    if (!a || !b) continue;
    const pa = project(a, W, H);
    const pb = project(b, W, H);
    if (!pa || !pb) continue;
    ctx.strokeStyle = `rgba(${INK},${0.1 + 0.14 * Math.min(pb.s, 1)})`;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }

  const ordered = M.words
    .map((entry) => {
      const pos = O.positions.get(entry.id);
      if (!pos) return null;
      const p = project(pos, W, H);
      if (!p) return null;
      return { entry, p, depth: rotated([pos[0] - O.anchor[0], pos[1] - O.anchor[1], pos[2] - O.anchor[2]])[2] };
    })
    .filter((v): v is { entry: CodexWord; p: { x: number; y: number; s: number }; depth: number } => v !== null)
    .sort((a, b) => b.depth - a.depth); // far first

  for (const { entry, p } of ordered) drawWord(ctx, entry, p.x, p.y, p.s, nowMs);

  drawHoverCard(ctx, W, H);
}

/** Three faint great circles — the armillary rings the sphere hangs in. */
function drawArmillary(ctx: CanvasRenderingContext2D, W: number, H: number): void {
  const R = 250;
  const rings: Array<[Vec3, Vec3]> = [
    [[1, 0, 0], [0, 0, 1]], // equator
    [[1, 0, 0], [0, 1, 0]], // meridian
    [[0, 1, 0], [0, 0, 1]], // colure
  ];
  ctx.strokeStyle = `rgba(${INK},0.08)`;
  ctx.lineWidth = 1;
  for (const [u, v] of rings) {
    ctx.beginPath();
    let started = false;
    for (let k = 0; k <= 72; k++) {
      const a = (k / 72) * 2 * Math.PI;
      // Rings ride with the anchor — the celestial frame of the view.
      const world: Vec3 = [
        (u[0] * Math.cos(a) + v[0] * Math.sin(a)) * R + O.anchor[0],
        (u[1] * Math.cos(a) + v[1] * Math.sin(a)) * R + O.anchor[1],
        (u[2] * Math.cos(a) + v[2] * Math.sin(a)) * R + O.anchor[2],
      ];
      const p = project(world, W, H);
      if (!p) {
        started = false;
        continue;
      }
      if (started) ctx.lineTo(p.x, p.y);
      else {
        ctx.moveTo(p.x, p.y);
        started = true;
      }
    }
    ctx.stroke();
  }
}

function drawWord(
  ctx: CanvasRenderingContext2D,
  entry: CodexWord,
  x: number,
  y: number,
  s: number,
  nowMs: number,
): void {
  const grown = 1 - Math.pow(1 - Math.min((nowMs - entry.born) / 500, 1), 3);
  const isCurrent = entry.id === M.current;
  const isHovered = entry.id === O.hovered;
  const aged = 1 - 0.4 * Math.min((nowMs - entry.born) / 150000, 1);
  let alpha = grown * aged * (isCurrent || isHovered ? 1 : 0.82);
  if (entry.dying) alpha *= Math.max(0, 1 - (nowMs - entry.dying) / 1800);
  alpha *= Math.min(1, 0.35 + s); // haze with distance
  if (alpha <= 0.01) return;

  const base = entry.gen === 0 ? 24 : isCurrent ? 15 : 13;
  const fontSize = Math.max(5, Math.min(30, base * s * 1.15));
  // Navigation ink: ochre = self-written, verdigris = unopened frontier.
  const rgb = entry.viral
    ? OCHRE
    : !entry.expanded && !entry.dying && entry.gen > 0
      ? FRONTIER
      : INK;
  const weight = entry.gen === 0 || isCurrent ? "600 " : "";
  ctx.fillStyle = `rgba(${rgb},${alpha})`;
  ctx.font = `${weight}italic ${fontSize}px Georgia`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(entry.id, x, y);

  if (entry.rel) {
    const meta = REL_META[entry.rel];
    const markY = y - fontSize * 0.9;
    if (S.glyphsOn) {
      ctx.fillStyle = meta.color;
      ctx.globalAlpha = 0.9 * alpha;
      ctx.font = `${Math.max(6, Math.min(16, 11 * s * 1.15))}px Georgia`;
      ctx.fillText(meta.glyph, x, markY);
      ctx.globalAlpha = 1;
    } else {
      const r = Math.max(1.5, Math.min(4, 2.6 * s));
      ctx.fillStyle = meta.color;
      ctx.globalAlpha = 0.75 * alpha;
      ctx.beginPath();
      ctx.arc(x, markY, r, 0, 7);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

function drawHoverCard(ctx: CanvasRenderingContext2D, W: number, H: number): void {
  const id = O.hovered;
  if (!id || dragging) return;
  const entry = M.words[M.index.get(id) ?? -1];
  if (!entry || !entry.detail) return;
  const pos = O.positions.get(id);
  if (!pos) return;
  const at = project(pos, W, H);
  if (!at) return;

  const lines: string[] = [];
  if (entry.rel) {
    const meta = REL_META[entry.rel];
    lines.push(`${S.glyphsOn ? meta.glyph + " " : ""}${meta.name} — ${meta.explanation}`);
  }
  lines.push(entry.detail);
  if (entry.parent) {
    lines.push(
      M.index.has(entry.parent)
        ? `joined through ${entry.parent}`
        : `joined through ${entry.parent}, whose ink has since faded`,
    );
  }
  const ph = pronOf(id);
  if (ph) lines.push(`/${ph.join(" ")}/`);
  lines.push(entry.viral ? "inscribed by the codex itself · click to open it" : "click to open it");

  ctx.font = "13px Georgia";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const lineH = 17;
  const wrapped: string[] = [];
  for (const line of lines) {
    // soft-wrap long explanations at ~420px
    let cur = "";
    for (const word of line.split(" ")) {
      const test = cur ? cur + " " + word : word;
      if (ctx.measureText(test).width > 400 && cur) {
        wrapped.push(cur);
        cur = word;
      } else cur = test;
    }
    wrapped.push(cur);
  }
  const cw = Math.min(420, Math.max(...wrapped.map((l) => ctx.measureText(l).width)) + 16);
  const ch = wrapped.length * lineH + 10;
  let cx = at.x - cw / 2;
  let cy = at.y - ch - 24;
  cx = Math.min(Math.max(cx, 8), W - cw - 8);
  if (cy < 8) cy = at.y + 20;

  ctx.fillStyle = "rgba(242,235,212,0.97)";
  ctx.strokeStyle = `rgba(${INK},0.5)`;
  ctx.lineWidth = 1;
  roundRect(ctx, cx, cy, cw, ch, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = `rgba(${INK},0.9)`;
  wrapped.forEach((line, i) => ctx.fillText(line, cx + 8, cy + 5 + i * lineH));
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ── input: orbit, dolly, pan, tap-to-open ─────────────────────────────────

let dragging = false;
let moved = 0;
let lastX = 0,
  lastY = 0;
const pointers = new Map<number, { x: number; y: number }>();
let pinchDist = 0;

/** True when the orrery consumed the event. */
export function orreryPointerDown(e: PointerEvent): void {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    if (a && b) pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    dragging = false;
    return;
  }
  dragging = true;
  moved = 0;
  lastX = e.clientX;
  lastY = e.clientY;
}

export function orreryPointerMove(e: PointerEvent, W: number, H: number): void {
  if (!pointers.has(e.pointerId)) {
    // hover (mouse only)
    if (e.pointerType === "mouse") O.hovered = nearestWord(e.clientX, e.clientY, W, H);
    return;
  }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    if (!a || !b) return;
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchDist > 0) O.dist = Math.min(2600, Math.max(180, O.dist / (dist / pinchDist)));
    pinchDist = dist;
    return;
  }

  if (!dragging) return;
  const dx = e.clientX - lastX,
    dy = e.clientY - lastY;
  moved += Math.abs(dx) + Math.abs(dy);
  lastX = e.clientX;
  lastY = e.clientY;
  if (moved <= 6) return;
  if (e.altKey || e.shiftKey) {
    O.panX += dx;
    O.panY += dy;
  } else {
    O.yaw += dx * 0.008;
    O.pitch = Math.min(1.45, Math.max(-1.45, O.pitch + dy * 0.008));
  }
}

export function orreryPointerUp(e: PointerEvent, W: number, H: number): void {
  const had = pointers.has(e.pointerId);
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchDist = 0;
  if (!had) return;
  const wasDrag = dragging;
  dragging = false;
  if (!wasDrag || moved > 6) return;
  const hit = nearestWord(e.clientX, e.clientY, W, H);
  if (hit) {
    if (e.pointerType !== "mouse" && O.hovered !== hit) {
      O.hovered = hit; // first tap reveals, second opens
      return;
    }
    expand(hit, false);
  }
}

export function orreryWheel(e: WheelEvent): void {
  O.dist = Math.min(2600, Math.max(180, O.dist * (e.deltaY < 0 ? 0.92 : 1.087)));
}

/** Frame the whole sphere again. */
export function orreryReset(): void {
  O.yaw = 0.6;
  O.pitch = -0.3;
  O.dist = 720;
  O.panX = 0;
  O.panY = 0;
}
