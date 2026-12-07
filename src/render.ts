import { Sim, P, HEAD_R, SURGE_SIZE, type Bubble, type Pop } from "./sim.ts";
import { drawSky, drawForeground } from "./sky.ts";

// Character art, drawn in code: a woman seen in side profile, asleep, in a
// full-body suit with gloves and boots. Every shape is rebuilt each frame from
// the live physics points, so it bends, drapes and stretches as the simulation
// does. Flat fills only (no gradients or blur) to stay cheap on phones.

const SUIT = "#1f8a8f";
const SUIT_HI = "#2a9da0";
const SUIT_FAR = "#176a70";
const SUIT_RIM = "#15626a";
const TRIM = "#f2b53a";
const TRIM_HI = "#f8cf6e";
const TRIM_FAR = "#c9922a";
const TRIM_FAR_HI = "#d6a546";
const SOLE = "#8a5a1c";
const SKIN = "#f1c7a4";
const SKIN_SHADE = "#e0ae8b";
const HAIR = "#7a3b2e";
const HAIR_HI = "#96503a";
const INK = "#4a2e26";

export interface View {
  cx: number; // world point at the centre of the screen
  cy: number;
  scale: number; // pixels per world unit
  w: number; // css pixels
  h: number;
}

function dot(ix: number, iy: number, salt: number): number {
  let h = (ix * 73856093) ^ (iy * 19349663) ^ (salt * 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const visible: Bubble[] = [];

export function draw(ctx: CanvasRenderingContext2D, sim: Sim, v: View, dt: number) {
  drawSky(ctx, v, sim.time);

  ctx.save();
  ctx.translate(v.w / 2, v.h / 2);
  ctx.scale(v.scale, v.scale);
  ctx.translate(-v.cx, -v.cy);

  const hw = v.w / 2 / v.scale, hh = v.h / 2 / v.scale;
  sim.bubblesIn(v.cx - hw, v.cy - hh, v.cx + hw, v.cy + hh, visible);
  sim.relaxWobble(visible, dt);
  for (const b of visible) drawBubble(ctx, b, sim.time);
  for (const p of sim.pops) drawPop(ctx, p);
  drawDoll(ctx, sim);
  ctx.restore();
  drawForeground(ctx, v, sim.time);
}

function drawBubble(ctx: CanvasRenderingContext2D, b: Bubble, time: number) {
  ctx.save();
  ctx.translate(b.x + b.ox + b.pullX, b.y + b.oy + b.pullY);
  // rubber band: stretched toward wherever it has been pulled
  const pl = Math.hypot(b.pullX, b.pullY);
  if (pl > 0.5) {
    const pa = Math.atan2(b.pullY, b.pullX);
    const st = Math.min(0.42, (pl / b.r) * 0.3);
    ctx.rotate(pa);
    ctx.scale(1 + st, 1 - st * 0.55);
    ctx.rotate(-pa);
  }
  // squash along the last impact direction
  const ang = Math.atan2(b.ny, b.nx);
  ctx.rotate(ang);
  ctx.scale(1 - b.wob, 1 + b.wob);
  ctx.rotate(-ang);
  const r = b.r * (1 + SURGE_SIZE * b.swell);
  if (b.bumper) { drawBumper(ctx, b, r, time); ctx.restore(); return; }
  // pearly, slightly see-through, in dusk colours from aqua through lilac to rose
  const hue = 175 + b.hue * 165;
  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.05, 0, 0, r);
  g.addColorStop(0, `hsla(${hue}, 90%, 98%, 0.92)`);
  g.addColorStop(0.4, `hsla(${hue}, 70%, 90%, 0.72)`);
  g.addColorStop(0.82, `hsla(${hue + 20}, 60%, 80%, 0.66)`);
  g.addColorStop(1, `hsla(${hue + 40}, 75%, 88%, 0.9)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = Math.max(1, r * 0.025);
  ctx.strokeStyle = `hsla(${hue + 40}, 90%, 95%, 0.55)`;
  ctx.stroke();
  // small specular glint
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.beginPath();
  ctx.ellipse(-r * 0.42, -r * 0.5, r * 0.16, r * 0.09, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Pinball bumper: almost an ordinary bubble, given away only by a faint warm
 *  blush and a soft inner ring, until it fires and flashes. */
function drawBumper(ctx: CanvasRenderingContext2D, b: Bubble, r: number, time: number) {
  const pulse = 0.5 + 0.5 * Math.sin(time * 1.6 + b.hue * 20);
  const f = b.flash * 0.45; // a soft warm bloom as it swells, nothing flashy
  if (f > 0) {
    const glow = ctx.createRadialGradient(0, 0, r * 0.7, 0, 0, r * (1.3 + 0.6 * f));
    glow.addColorStop(0, `rgba(255, 226, 190, ${0.3 * f})`);
    glow.addColorStop(1, "rgba(255, 226, 170, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, r * (1.3 + 0.6 * f), 0, Math.PI * 2); ctx.fill();
  }
  // same pearly body as the others, in a warm rose-peach
  const hue = 345 + b.hue * 35;
  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.05, 0, 0, r);
  g.addColorStop(0, `hsla(${hue}, 90%, 98%, ${0.92 + 0.08 * f})`);
  g.addColorStop(0.4, `hsla(${hue}, 75%, ${90 + 8 * f}%, ${0.72 + 0.25 * f})`);
  g.addColorStop(0.82, `hsla(${hue + 15}, 70%, ${82 + 14 * f}%, ${0.68 + 0.3 * f})`);
  g.addColorStop(1, `hsla(${hue + 30}, 85%, 90%, 0.9)`);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = Math.max(1, r * 0.025);
  ctx.strokeStyle = `hsla(${hue + 30}, 90%, 95%, 0.55)`;
  ctx.stroke();
  // the tell: one faint ring that breathes slowly
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.14 + 0.12 * pulse + 0.6 * f})`;
  ctx.lineWidth = Math.max(1, r * 0.04);
  ctx.beginPath(); ctx.arc(0, 0, r * (0.56 + 0.03 * pulse), 0, Math.PI * 2); ctx.stroke();
  // usual glint
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.beginPath(); ctx.ellipse(-r * 0.42, -r * 0.5, r * 0.16, r * 0.09, -0.6, 0, Math.PI * 2); ctx.fill();
}

/** A burst bubble: a thin ring racing outward, a fading film, and a spray of droplets. */
function drawPop(ctx: CanvasRenderingContext2D, p: Pop) {
  const t = Math.min(1, p.age / 0.55);
  const ease = 1 - (1 - t) * (1 - t);
  const hue = 175 + p.hue * 165;
  ctx.save();
  ctx.translate(p.x, p.y);
  // the film snapping away
  if (t < 0.35) {
    ctx.fillStyle = `hsla(${hue}, 80%, 95%, ${0.5 * (1 - t / 0.35)})`;
    ctx.beginPath(); ctx.arc(0, 0, p.r * (1 + 0.12 * t), 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = `hsla(${hue + 40}, 90%, 96%, ${0.9 * (1 - t)})`;
  ctx.lineWidth = Math.max(1, p.r * 0.07 * (1 - t));
  ctx.beginPath(); ctx.arc(0, 0, p.r * (1 + 0.45 * ease), 0, Math.PI * 2); ctx.stroke();
  // droplets fly out from the rim and sag under gravity
  const n = 16;
  ctx.fillStyle = `hsla(${hue}, 85%, 94%, ${1 - t})`;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + p.hue * 9;
    const d = p.r * (1 + (0.55 + 0.5 * dot(i, 7, 3)) * ease);
    const x = Math.cos(a) * d, y = Math.sin(a) * d + 60 * t * t;
    ctx.beginPath(); ctx.arc(x, y, Math.max(0.6, p.r * 0.045 * (1 - t * 0.6) * (0.6 + dot(i, 9, 5))), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// The doll
// ---------------------------------------------------------------------------

type Ctx = CanvasRenderingContext2D;

/** Fill a tapered capsule: circles (ax,ay,ra) and (bx,by,rb) joined by their outer tangents. */
function taper(ctx: Ctx, ax: number, ay: number, ra: number, bx: number, by: number, rb: number) {
  const dx = bx - ax, dy = by - ay;
  const d = Math.hypot(dx, dy);
  ctx.beginPath();
  if (d <= Math.abs(ra - rb) + 1e-6) {
    if (ra >= rb) ctx.arc(ax, ay, ra, 0, Math.PI * 2);
    else ctx.arc(bx, by, rb, 0, Math.PI * 2);
  } else {
    const a = Math.atan2(dy, dx), phi = Math.acos((ra - rb) / d);
    ctx.arc(ax, ay, ra, a + phi, a + Math.PI * 2 - phi);
    ctx.arc(bx, by, rb, a - phi, a + phi);
    ctx.closePath();
  }
  ctx.fill();
}

/** A flat band across a limb at (x,y), running `len` along the unit direction (dx,dy). */
function band(ctx: Ctx, x: number, y: number, dx: number, dy: number, r: number, len: number) {
  ctx.beginPath();
  ctx.moveTo(x - dy * r, y + dx * r);
  ctx.lineTo(x + dy * r, y - dx * r);
  ctx.lineTo(x + dx * len + dy * r * 0.97, y + dy * len - dx * r * 0.97);
  ctx.lineTo(x + dx * len - dy * r * 0.97, y + dy * len + dx * r * 0.97);
  ctx.closePath();
  ctx.fill();
}

/** How much a segment thins when the gel stretches it past its rest length. */
function thin(rest: number, len: number): number {
  return Math.sqrt(rest / Math.max(rest, len));
}

interface LimbPaint {
  suit: string;
  trim: string;
  cuff: string;
  grow: number; // extra radius, used to draw a darker rim behind the near arm
}

// Facing convention (never flips): for a segment whose "down" direction is d,
// the body's front is at (d.y, -d.x). In the upright start pose that is +x.

function drawArm(ctx: Ctx, sx: number, sy: number, ex: number, ey: number, wx: number, wy: number, c: LimbPaint, flat: boolean) {
  const g = c.grow;
  const l1 = Math.hypot(ex - sx, ey - sy), l2 = Math.hypot(wx - ex, wy - ey) || 1e-6;
  const s1 = thin(32, l1), s2 = thin(32, l2);
  const dx = (wx - ex) / l2, dy = (wy - ey) / l2;
  const re = 4.7 * Math.min(s1, s2) + g;
  ctx.fillStyle = c.suit;
  taper(ctx, sx, sy, 6.7 * s1 + g, ex, ey, re);
  // forearm: a slight swell below the elbow, then down to the wrist
  const bx = ex + dx * l2 * 0.28, by = ey + dy * l2 * 0.28;
  const rb = 5.0 * s2 + g, rw = 3.4 * s2 + g;
  taper(ctx, ex, ey, re, bx, by, rb);
  taper(ctx, bx, by, rb, wx, wy, rw);
  // glove
  const u = 0.52;
  const gx = bx + (wx - bx) * u, gy = by + (wy - by) * u;
  const rg = rb + (rw - rb) * u + 0.45;
  ctx.fillStyle = c.trim;
  taper(ctx, gx, gy, rg, wx, wy, rw + 0.45);
  // mitten hand, wrist a little limp
  ctx.save();
  ctx.translate(wx, wy);
  ctx.rotate(Math.atan2(dy, dx) - Math.PI / 2 - 0.22);
  ctx.scale(0.86, 0.86);
  taper(ctx, 0, 0, 3.6 + g, 0.3, 6.4, 4.0 + g);
  taper(ctx, 0.3, 6.4, 4.0 + g, 2.2, 11.6, 2.7 + g);
  taper(ctx, 2.4, 3.6, 1.9 + g, 5.2, 8.2, 1.5 + g);
  ctx.restore();
  if (!flat) {
    ctx.fillStyle = c.cuff;
    band(ctx, gx - dx * 1.2, gy - dy * 1.2, dx, dy, rg + 0.5, 2.6);
  }
}

function drawLeg(ctx: Ctx, hx: number, hy: number, kx: number, ky: number, fx: number, fy: number, c: LimbPaint) {
  const l1 = Math.hypot(kx - hx, ky - hy), l2 = Math.hypot(fx - kx, fy - ky) || 1e-6;
  const s1 = thin(44, l1), s2 = thin(44, l2);
  const dx = (fx - kx) / l2, dy = (fy - ky) / l2;
  const rk = 6.7 * Math.min(s1, s2);
  ctx.fillStyle = c.suit;
  taper(ctx, hx, hy, 10.6 * s1, kx, ky, rk);
  // calf: bulges toward the back, then tapers to the ankle
  const cxp = kx + dx * l2 * 0.3 + dy * -1.4 * s2, cyp = ky + dy * l2 * 0.3 + dx * 1.4 * s2;
  const rc = 7.1 * s2, ra = 4.3 * s2;
  taper(ctx, kx, ky, rk, cxp, cyp, rc);
  taper(ctx, cxp, cyp, rc, fx, fy, ra);
  // boot shaft
  const u = 0.5;
  const bx = cxp + (fx - cxp) * u, by = cyp + (fy - cyp) * u;
  const rb = rc + (ra - rc) * u + 0.5;
  ctx.fillStyle = c.trim;
  taper(ctx, bx, by, rb, fx, fy, ra + 0.5);
  // foot: heel behind the ankle, toes forward and drooping
  ctx.save();
  ctx.translate(fx, fy);
  ctx.rotate(Math.atan2(dy, dx) - Math.PI / 2 + 0.38);
  ctx.beginPath();
  ctx.moveTo(-4.7, -2.5);
  ctx.quadraticCurveTo(-6.6, 4.6, -3.4, 6.0);
  ctx.lineTo(11.5, 6.2);
  ctx.quadraticCurveTo(17.2, 6.2, 16.0, 3.0);
  ctx.quadraticCurveTo(10.0, -0.8, 4.4, -4.2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = SOLE;
  ctx.lineWidth = 1.3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-4.2, 5.6);
  ctx.lineTo(11.5, 6.0);
  ctx.quadraticCurveTo(15.8, 6.0, 16.2, 4.2);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = c.cuff;
  band(ctx, bx - dx * 1.4, by - dy * 1.4, dx, dy, rb + 0.5, 3);
}

// Torso profile: [distance down the spine from the neck point, front depth, back depth].
// Neck point = 0, chest = 18, pelvis = 58.
const TORSO: [number, number, number][] = [
  [-3.5, 3.4, 4.0],
  [0, 6.6, 7.6],
  [6, 8.8, 9.8],
  [13, 11.6, 10.6],
  [19, 12.6, 10.0],
  [25, 10.0, 8.8],
  [33, 8.0, 7.4],
  [40, 7.8, 7.6],
  [48, 9.2, 10.8],
  [55, 9.8, 12.8],
  [61, 9.0, 12.0],
  [67, 4.5, 7.5],
];
const tFront = new Float64Array(TORSO.length * 2);
const tBack = new Float64Array(TORSO.length * 2);

/** Spine parameter for a distance below the neck (the curve hits the chest at t = 0.5). */
function spineT(s: number): number {
  return s < 0 ? s / 14 : (-14 + Math.sqrt(196 + 176 * s)) / 88;
}

function smoothClosed(ctx: Ctx, pts: Float64Array[], counts: number) {
  // closed curve through the midpoints of front (forward) then back (reversed)
  const n = counts * 2;
  const px = (i: number) => (i < counts ? pts[0][i * 2] : pts[1][(n - 1 - i) * 2]);
  const py = (i: number) => (i < counts ? pts[0][i * 2 + 1] : pts[1][(n - 1 - i) * 2 + 1]);
  ctx.beginPath();
  ctx.moveTo((px(n - 1) + px(0)) / 2, (py(n - 1) + py(0)) / 2);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    ctx.quadraticCurveTo(px(i), py(i), (px(i) + px(j)) / 2, (py(i) + py(j)) / 2);
  }
  ctx.closePath();
}

const HEAD_LIFT = 4.5;
const HEAD_K = 0.94;

export function drawDoll(ctx: Ctx, sim: Sim) {
  const X = sim.x, Y = sim.y;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const nx = X[P.neck], ny = Y[P.neck];
  const cx = X[P.chest], cy = Y[P.chest];
  const px = X[P.pelvis], py = Y[P.pelvis];
  let hx = X[P.head], hy = Y[P.head];

  const far: LimbPaint = { suit: SUIT_FAR, trim: TRIM_FAR, cuff: TRIM_FAR_HI, grow: 0 };
  const near: LimbPaint = { suit: SUIT, trim: TRIM, cuff: TRIM_HI, grow: 0 };
  const nearArm: LimbPaint = { suit: SUIT_HI, trim: TRIM, cuff: TRIM_HI, grow: 0 };
  const rim: LimbPaint = { suit: SUIT_RIM, trim: TRIM_FAR, cuff: TRIM_FAR, grow: 0.9 };

  // ---- head frame: up = neck -> head, front = up turned a quarter turn ----
  let ux = hx - nx, uy = hy - ny;
  const ul = Math.hypot(ux, uy) || 1;
  ux /= ul; uy /= ul;
  const fx = -uy, fy = ux;
  // drawn a little above the physics point and slightly smaller, so there is a visible neck
  hx += ux * HEAD_LIFT; hy += uy * HEAD_LIFT;
  const hp = (lx: number, ly: number): [number, number] => [hx + (fx * lx - ux * ly) * HEAD_K, hy + (fy * lx - uy * ly) * HEAD_K];
  // shoulder joint: just below the neck point, along the spine
  let shx = cx - nx, shy = cy - ny;
  const shl = Math.hypot(shx, shy) || 1;
  shx = nx + (shx / shl) * 4.5; shy = ny + (shy / shl) * 4.5;

  // ---- far-side limbs ----
  drawArm(ctx, shx, shy, X[P.elbowR], Y[P.elbowR], X[P.handR], Y[P.handR], far, false);
  drawLeg(ctx, px, py, X[P.kneeR], Y[P.kneeR], X[P.footR], Y[P.footR], far);

  // ---- ponytail (behind the head), from the back of the crown through hair1..3 ----
  const [ax, ay] = hp(-11.2, -7.5);
  ctx.fillStyle = HAIR;
  taper(ctx, ax, ay, 4.0, X[P.hair1], Y[P.hair1], 4.7);
  taper(ctx, X[P.hair1], Y[P.hair1], 4.7, X[P.hair2], Y[P.hair2], 4.1);
  taper(ctx, X[P.hair2], Y[P.hair2], 4.1, X[P.hair3], Y[P.hair3], 2.0);

  // ---- neck ----
  const [kx, ky] = hp(-3.2, 7.5);
  ctx.fillStyle = SKIN_SHADE;
  taper(ctx, nx, ny, 4.9, kx, ky, 4.5);

  // ---- torso: offsets either side of a curved spine through neck, chest, pelvis ----
  const breath = Math.sin((sim.time * 2 * Math.PI) / 3.8);
  const qx = 2 * cx - 0.5 * (nx + px), qy = 2 * cy - 0.5 * (ny + py);
  const spine = (t: number, front: number, back: number, out: Float64Array, o: number, outB: Float64Array) => {
    const a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t;
    const sx = a * nx + b * qx + c * px, sy = a * ny + b * qy + c * py;
    let dx = (1 - t) * (qx - nx) + t * (px - qx), dy = (1 - t) * (qy - ny) + t * (py - qy);
    const dl = Math.hypot(dx, dy) || 1;
    dx /= dl; dy /= dl;
    out[o] = sx + dy * front; out[o + 1] = sy - dx * front;
    outB[o] = sx - dy * back; outB[o + 1] = sy + dx * back;
  };
  for (let i = 0; i < TORSO.length; i++) {
    const [s, f, b] = TORSO[i];
    // the ribcage swells a touch with each breath
    const k = s > 4 && s < 30 ? 1 + 0.045 * breath : 1;
    spine(spineT(s), f * k, b * (1 + (k - 1) * 0.5), tFront, i * 2, tBack);
  }
  ctx.fillStyle = SUIT;
  smoothClosed(ctx, [tFront, tBack], TORSO.length);
  ctx.fill();
  // belt, sitting low on the waist
  {
    const b0 = new Float64Array(4), b1 = new Float64Array(4);
    spine(spineT(43.5), 8.1, 8.3, b0, 0, b0.subarray(2));
    spine(spineT(47.5), 8.7, 9.7, b1, 0, b1.subarray(2));
    ctx.fillStyle = TRIM;
    ctx.beginPath();
    ctx.moveTo(b0[0], b0[1]); ctx.lineTo(b1[0], b1[1]); ctx.lineTo(b1[2], b1[3]); ctx.lineTo(b0[2], b0[3]);
    ctx.closePath();
    ctx.fill();
  }
  // collar
  {
    const dx = kx - nx, dy = ky - ny, dl = Math.hypot(dx, dy) || 1;
    ctx.fillStyle = TRIM;
    band(ctx, nx + (dx / dl) * 3.0, ny + (dy / dl) * 3.0, dx / dl, dy / dl, 5.0, 2.6);
  }

  // ---- head, in profile ----
  ctx.save();
  ctx.translate(hx, hy);
  ctx.scale(HEAD_K, HEAD_K);
  ctx.rotate(Math.atan2(uy, ux) + Math.PI / 2); // local -y is up (away from the neck), +x is the way she faces
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.moveTo(-1, -13.4);
  ctx.bezierCurveTo(5.5, -13.6, 10.3, -10.4, 10.8, -5.2); // forehead
  ctx.quadraticCurveTo(10.9, -3.0, 10.2, -1.8); // brow into the bridge
  ctx.quadraticCurveTo(12.0, 1.2, 14.4, 2.6); // nose
  ctx.quadraticCurveTo(15.0, 4.2, 11.7, 4.7);
  ctx.quadraticCurveTo(11.0, 5.3, 11.9, 6.3); // upper lip
  ctx.quadraticCurveTo(12.3, 7.1, 10.9, 7.5);
  ctx.quadraticCurveTo(12.0, 8.0, 11.5, 9.0); // lower lip
  ctx.quadraticCurveTo(9.9, 9.9, 10.4, 11.6); // chin
  ctx.quadraticCurveTo(10.6, 14.5, 7.2, 14.6);
  ctx.quadraticCurveTo(1.5, 14.0, -2.8, 9.8); // jaw
  ctx.quadraticCurveTo(-5.0, 8.4, -9.0, 7.0);
  ctx.quadraticCurveTo(-13.4, 4.0, -13.4, -1.5); // back of the skull
  ctx.bezierCurveTo(-13.4, -9.0, -8.0, -13.2, -1, -13.4);
  ctx.fill();
  // hair, swept back
  ctx.fillStyle = HAIR;
  ctx.beginPath();
  ctx.moveTo(8.9, -9.6);
  ctx.bezierCurveTo(6.5, -15.6, -5.0, -16.4, -10.6, -11.2);
  ctx.bezierCurveTo(-15.8, -6.4, -15.2, 2.5, -10.4, 7.6);
  ctx.quadraticCurveTo(-8.0, 9.6, -6.0, 7.2);
  ctx.quadraticCurveTo(-6.2, 4.0, -4.6, 1.6);
  ctx.quadraticCurveTo(-2.6, -2.4, 0.4, -1.4);
  ctx.quadraticCurveTo(1.4, 1.6, 2.4, 3.2);
  ctx.quadraticCurveTo(3.2, -2.6, 6.4, -5.4);
  ctx.quadraticCurveTo(8.8, -7.2, 8.9, -9.6);
  ctx.fill();
  // a lighter sweep of hair toward the tie
  ctx.strokeStyle = HAIR_HI;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(5.5, -10.4);
  ctx.quadraticCurveTo(-3.0, -13.6, -10.0, -8.2);
  ctx.moveTo(1.5, -5.2);
  ctx.quadraticCurveTo(-5.0, -8.0, -10.6, -6.0);
  ctx.stroke();
  // ear
  ctx.fillStyle = SKIN;
  ctx.beginPath(); ctx.ellipse(-2.0, 2.2, 2.0, 3.1, -0.25, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = SKIN_SHADE;
  ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.arc(-1.8, 2.2, 1.3, -0.5 * Math.PI, 0.6 * Math.PI); ctx.stroke();
  // cheek
  ctx.fillStyle = "rgba(232,128,118,0.22)";
  ctx.beginPath(); ctx.arc(6.2, 4.4, 2.6, 0, Math.PI * 2); ctx.fill();
  // closed eye, brow, relaxed mouth
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(5.2, -1.5);
  ctx.quadraticCurveTo(7.3, 0.3, 9.3, -1.2);
  ctx.lineTo(10.0, -0.5);
  ctx.stroke();
  ctx.strokeStyle = HAIR;
  ctx.beginPath();
  ctx.moveTo(5.2, -4.6);
  ctx.quadraticCurveTo(7.6, -6.0, 9.9, -4.8);
  ctx.stroke();
  ctx.strokeStyle = "#b25f5c";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(11.2, 7.5);
  ctx.quadraticCurveTo(9.9, 7.7, 8.8, 7.2);
  ctx.stroke();
  // hair tie
  ctx.fillStyle = TRIM;
  ctx.beginPath(); ctx.arc(-11.2, -7.5, 2.3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // ---- near-side limbs ----
  drawLeg(ctx, px, py, X[P.kneeL], Y[P.kneeL], X[P.footL], Y[P.footL], near);
  drawArm(ctx, shx, shy, X[P.elbowL], Y[P.elbowL], X[P.handL], Y[P.handL], rim, true);
  drawArm(ctx, shx, shy, X[P.elbowL], Y[P.elbowL], X[P.handL], Y[P.handL], nearArm, false);
}
