// Gel-doll physics: point masses joined by slightly stretchy links, falling
// through an endless field of soft, springy bubbles. No rendering in here, so
// the same code runs headless for tuning.

export interface Tuning {
  gravity: number; // units / s^2
  drag: number; // 1 / s, linear air drag (gives the floaty terminal speed)
  linkStretch: number; // compliance of limb links (gel stretch)
  stretchLimit: number; // links go firm beyond this fraction of extra length
  linkDamping: number; // 1 / s, kills springy oscillation along links
  whipLimit: number; // max speed of any part relative to the whole body
  bubbleSoftness: number; // compliance of bubble contact (bounce)
  contactDamping: number; // 1 / s, energy lost per contact
  friction: number; // slipperiness of bubble surfaces
  bubbleChance: number; // chance a grid cell holds a bubble in the open clearings
  bandChance: number; // the chance inside the first obstruction bands
  bubbleChanceDeep: number; // the chance inside bands far below (never a solid floor)
  bandLength: number; // typical world-unit spacing of bands and clearings
  densityDepth: number; // world units over which bands thicken (about 63% of the way by this depth)
  companionChance: number; // chance a bubble in the open has a second one close beside it
  centerBias: number; // 0 = even spread, 1 = strongly favour her fall line
  centerWidth: number; // half-width of the favoured lane, world units
  tapPops: number; // bubbles the player may pop by tapping, per round
  bubbleMin: number; // smallest bubble radius
  bumperChance: number; // share of mid-sized bubbles that are pinball bumpers
  bumperPush: number; // gentle whole-body acceleration while a bumper swells, units / s^2
  shiverEvery: number; // average seconds between a bubble's idle shivers
  shiverSize: number; // how far a shiver moves the bubble, world units
  popAfterMin: number; // seconds caught before a bubble pops
  popAfterMax: number;
  armSwapEvery: number; // seconds for the heavier arm to swap sides and back
  legSwapEvery: number; // same for the legs, deliberately out of step with the arms
  endSwapEvery: number; // seconds for head-first / feet-first bias to swap and return
  skyGap: number; // bubbles vanish this far above her deepest point
  breath: number; // fraction the torso length heaves
}

export const defaultTuning: Tuning = {
  gravity: 620,
  drag: 2.8,
  linkStretch: 5e-5,
  stretchLimit: 0.1,
  linkDamping: 14,
  whipLimit: 1100,
  bubbleSoftness: 4.5e-4,
  contactDamping: 4,
  friction: 0.1,
  bubbleChance: 0.09,
  bandChance: 0.25,
  bubbleChanceDeep: 0.38,
  bandLength: 1700,
  densityDepth: 18000,
  companionChance: 0.6,
  centerBias: 1,
  centerWidth: 150,
  tapPops: 3,
  bubbleMin: 24,
  bumperChance: 0.2,
  bumperPush: 1050,
  shiverEvery: 9,
  shiverSize: 1.7,
  popAfterMin: 15,
  popAfterMax: 25,
  armSwapEvery: 14,
  legSwapEvery: 23,
  endSwapEvery: 37,
  skyGap: 620,
  breath: 0.035,
};

export interface Bubble {
  key: string;
  x: number;
  y: number;
  r: number;
  hue: number;
  // visual wobble: a damped spring kicked by impacts
  wob: number;
  wobV: number;
  nx: number;
  ny: number;
  bumper: boolean;
  flash: number; // glow, follows the swell
  cool: number; // seconds until a bumper can surge again
  surge: number; // seconds into the current surge, or -1
  swell: number; // 0..1, how swollen it is right now
  mark: number;
  popped: boolean;
  // shiver: a brief, small side-to-side jiggle that really moves the bubble
  ox: number;
  oy: number;
  shT: number; // seconds into the current shiver, or -1 when idle
  shA: number; // its size in world units
  shDx: number;
  shDy: number;
  shNext: number; // seconds until the next spontaneous shiver
  // rubber band: where the player has pulled it, and how it springs back
  pullX: number;
  pullY: number;
  pullVX: number;
  pullVY: number;
  fromX: number; // pull at the start of this step, for smooth motion within it
  fromY: number;
  held: boolean;
  aimX: number;
  aimY: number;
}

/** A bubble that has just burst; the renderer animates it from `age`. */
export interface Pop {
  x: number;
  y: number;
  r: number;
  hue: number;
  age: number;
}

export interface Link {
  a: number;
  b: number;
  len: number;
  rest: number;
  compliance: number;
  radius: number; // > 0 means it collides as a capsule
  limit: number; // firm stretch limit as a fraction (0 = none)
  damp: number; // 1 / s
  breathes: boolean;
}

interface MinDist {
  a: number;
  b: number;
  min: number;
}

/** Angle limit between segment a->b and segment c->d. The angle is measured
 *  clockwise on screen; she faces screen-right when upright, so for a knee
 *  (thigh -> shin) positive is a normal bend and negative is bending backwards. */
export interface Joint {
  name: string;
  a: number; b: number; c: number; d: number;
  lo: number; hi: number;
}

interface Contact {
  a: number;
  b: number;
  t: number;
  nx: number;
  ny: number;
  push: number;
  bubble: Bubble;
}

// Particle indices
export const P = {
  head: 0,
  neck: 1,
  chest: 2,
  pelvis: 3,
  elbowL: 4,
  handL: 5,
  elbowR: 6,
  handR: 7,
  kneeL: 8,
  footL: 9,
  kneeR: 10,
  footR: 11,
  hair1: 12,
  hair2: 13,
  hair3: 14,
} as const;

export const N = 15;
export const HEAD_R = 13;
const CELL = 150;
const SUBSTEPS = 8;
const SNAP_K = 15 * 15; // spring that returns a released bubble (15 rad/s)
const SNAP_C = 2 * 0.2 * 15; // lightly damped, so it overshoots and rings
const SURGE_RISE = 0.24; // seconds a bumper takes to swell
const SURGE_FALL = 0.75; // seconds it takes to settle back
export const SURGE_SIZE = 0.34; // how much bigger it gets at full swell

function hash(ix: number, iy: number, seed: number, salt: number): number {
  let h = (ix * 374761393 + iy * 668265263 + seed * 2147483647 + salt * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

export class Sim {
  x = new Float64Array(N);
  y = new Float64Array(N);
  px = new Float64Array(N);
  py = new Float64Array(N);
  vx = new Float64Array(N);
  vy = new Float64Array(N);
  w = new Float64Array(N); // inverse mass
  air = new Float64Array(N); // per-part air drag multiplier
  /** Bubbles only exist below this height; it follows her down, never back up. */
  ceiling = -Infinity;
  private deepest = -Infinity;
  pops: Pop[] = [];
  /** How long she has been lying still on bubbles, and when the next pop is due. */
  caughtFor = 0;
  private popAt = 0;
  private restX = 0;
  private restY = 0;
  private load = new Map<Bubble, number>();
  private lastLoad = new Map<Bubble, number>();
  private airTime = 0;
  private shiverGap = 0;
  private laneX = 0;
  private pulled = new Set<Bubble>();
  private subF = 1;
  /** Bubbles the player may still pop by tapping this round. */
  popsLeft = 0;
  private armPhase = 0;
  private legPhase = 0;
  private endPhase = 0;
  private stamp = 0;
  private bumps = new Map<Bubble, number>();
  private lastShiver: Bubble | null = null;
  /** How long she has stayed inside one small area, lying still or not. */
  stuckFor = 0;
  private areaX = 0;
  private areaY = 0;
  links: Link[] = [];
  private mins: MinDist[] = [];
  joints: Joint[] = [];
  private contacts: Contact[] = [];
  private cells = new Map<string, Bubble[]>();
  near: Bubble[] = [];
  time = 0;
  grabbed = -1;
  private grabX = 0;
  private grabY = 0;
  private grabPrevX = 0;
  private grabPrevY = 0;
  tuning: Tuning;
  seed: number;

  constructor(seed = 1, tuning: Tuning = defaultTuning) {
    this.seed = seed;
    this.tuning = { ...tuning };
    this.build();
  }

  private build() {
    const mass: Record<number, number> = {
      [P.head]: 1.5, [P.neck]: 1.2, [P.chest]: 3, [P.pelvis]: 3,
      // Left and right are deliberately a little different (weight, air drag,
      // joint looseness) so the two arms and two legs never move in unison.
      [P.elbowL]: 0.68, [P.handL]: 0.47, [P.elbowR]: 0.54, [P.handR]: 0.34,
      [P.kneeL]: 0.9, [P.footL]: 0.52, [P.kneeR]: 1.1, [P.footR]: 0.68,
      [P.hair1]: 0.05, [P.hair2]: 0.05, [P.hair3]: 0.05,
    };
    for (let i = 0; i < N; i++) this.w[i] = 1 / mass[i];
    this.air.fill(1);
    this.popsLeft = this.tuning.tapPops;
    this.armPhase = hash(3, 5, this.seed, 21) * Math.PI * 2;
    this.legPhase = hash(3, 5, this.seed, 22) * Math.PI * 2;
    this.endPhase = hash(3, 5, this.seed, 23) * Math.PI * 2;
    this.air[P.elbowL] = 1.3; this.air[P.handL] = 1.5;
    this.air[P.elbowR] = 0.8; this.air[P.handR] = 0.75;
    this.air[P.kneeL] = 0.8; this.air[P.footL] = 0.7;
    this.air[P.kneeR] = 1.2; this.air[P.footR] = 1.4;

    // Start pose: upright, limbs slightly spread, just above the origin.
    const pose: [number, number, number][] = [
      [P.head, 0, -80], [P.neck, 0, -64], [P.chest, 0, -46], [P.pelvis, 0, -6],
      [P.elbowL, -26, -46], [P.handL, -44, -20], [P.elbowR, 26, -46], [P.handR, 56, -34],
      [P.kneeL, -14, 36], [P.footL, -32, 76], [P.kneeR, 14, 36], [P.footR, 18, 80],
      [P.hair1, -10, -88], [P.hair2, -18, -80], [P.hair3, -24, -70],
    ];
    for (const [i, x, y] of pose) {
      this.x[i] = this.px[i] = x;
      this.y[i] = this.py[i] = y - 120;
    }

    // a gentle tumble so she doesn't drop in bolt upright
    const spin = (hash(7, 7, this.seed, 9) - 0.5) * 5;
    const drift = (hash(7, 7, this.seed, 10) - 0.5) * 160;
    for (let i = 0; i < N; i++) {
      this.vx[i] = drift - spin * (this.y[i] + 130);
      this.vy[i] = spin * this.x[i];
    }

    const s = this.tuning.linkStretch;
    const lim = this.tuning.stretchLimit, dmp = this.tuning.linkDamping;
    const link = (a: number, b: number, len: number, radius: number, compliance = s, breathes = false, limit = lim, damp = dmp) =>
      this.links.push({ a, b, len, rest: len, compliance, radius, breathes, limit, damp });

    link(P.head, P.neck, 16, 0, s * 0.5);
    link(P.neck, P.chest, 18, 11, s, true);
    link(P.chest, P.pelvis, 40, 12, s, true);
    link(P.neck, P.elbowL, 32, 6.5, s, false, lim, dmp * 1.5);
    link(P.elbowL, P.handL, 32, 5.5, s, false, lim, dmp * 1.5);
    link(P.neck, P.elbowR, 32, 6.5, s, false, lim, dmp * 0.6);
    link(P.elbowR, P.handR, 32, 5.5, s, false, lim, dmp * 0.6);
    link(P.pelvis, P.kneeL, 44, 9, s, false, lim, dmp * 0.7);
    link(P.kneeL, P.footL, 44, 7, s, false, lim, dmp * 0.7);
    link(P.pelvis, P.kneeR, 44, 9, s, false, lim, dmp * 1.4);
    link(P.kneeR, P.footR, 44, 7, s, false, lim, dmp * 1.4);
    // one slightly stiff elbow and one slightly stiff knee, on opposite sides
    link(P.neck, P.handL, 60, 0, 2.5e-2, false, 0, 6);
    link(P.pelvis, P.footR, 84, 0, 2.5e-2, false, 0, 6);
    // Very soft straighteners so the torso sags and drapes but doesn't fold flat.
    // Soft, well-damped straighteners: the neck and spine sag and drape but
    // don't whip around when she's yanked.
    link(P.head, P.chest, 34, 0, 3e-4, false, 0, 40);
    link(P.neck, P.pelvis, 58, 0, 5e-4, false, 0, 30);
    link(P.head, P.pelvis, 74, 0, 1.2e-3, false, 0, 30);
    // Ponytail (no collision, purely for flop)
    // The hair has no stretch or spring at all: fixed-length links that just
    // swing and trail.
    link(P.head, P.hair1, 13, 0, 0, false, 0.001, 0);
    link(P.hair1, P.hair2, 11, 0, 0, false, 0.001, 0);
    link(P.hair2, P.hair3, 11, 0, 0, false, 0.001, 0);

    this.mins = [
      { a: P.head, b: P.chest, min: 27 }, { a: P.neck, b: P.pelvis, min: 44 },
    ];

    // Joints bend like a real body's: knees and elbows fold one way only and
    // stop at straight, hips have a forward and a backward range, the neck nods and the spine arches within limits. Left and right
    // differ slightly so the limbs never mirror each other.
    const J = (name: string, a: number, b: number, c: number, d: number, lo: number, hi: number) =>
      this.joints.push({ name, a, b, c, d, lo, hi });
    J("kneeL", P.pelvis, P.kneeL, P.kneeL, P.footL, 0.04, 2.55);
    J("kneeR", P.pelvis, P.kneeR, P.kneeR, P.footR, 0.04, 2.3);
    J("elbowL", P.neck, P.elbowL, P.elbowL, P.handL, -2.3, -0.04);
    J("elbowR", P.neck, P.elbowR, P.elbowR, P.handR, -2.6, -0.04);
    J("hipL", P.chest, P.pelvis, P.pelvis, P.kneeL, -2.1, 0.5);
    J("hipR", P.chest, P.pelvis, P.pelvis, P.kneeR, -2.25, 0.4);
    // Shoulders swing freely all the way round: a real shoulder can always
    // rotate so the arm hangs, and in a flat view that needs the full circle.
    J("neck", P.chest, P.neck, P.neck, P.head, -0.5, 0.85);
    J("spine", P.pelvis, P.chest, P.chest, P.neck, -0.35, 0.7);

  }

  // ---- bubbles: an endless field, generated per grid cell from a hash ----

  private make(key: string, x: number, y: number, r: number, hue: number, bumperRoll: number): Bubble | null {
    // keep the spawn area clear so she starts in free fall
    if (Math.hypot(x, y + 120) <= r + 150) return null;
    const bumper = r > 30 && r < 95 && bumperRoll < this.tuning.bumperChance;
    return { key, x, y, r, hue, wob: 0, wobV: 0, nx: 0, ny: 1, bumper, flash: 0, cool: 0, surge: -1, swell: 0, mark: -1, popped: false,
      ox: 0, oy: 0, shT: -1, shA: 0, shDx: 1, shDy: 0, shNext: 2 + Math.random() * 12,
      pullX: 0, pullY: 0, pullVX: 0, pullVY: 0, fromX: 0, fromY: 0, held: false, aimX: 0, aimY: 0 };
  }

  /** The bubbles that belong to one grid cell: none, one, or one with a
   *  companion sitting close beside it. */
  private bubblesAt(ix: number, iy: number): Bubble[] {
    const key = ix + "," + iy;
    const hit = this.cells.get(key);
    if (hit !== undefined) return hit;
    const out: Bubble[] = [];
    const T = this.tuning, h = (salt: number) => hash(ix, iy, this.seed, salt);
    if (h(1) < this.chanceAt(iy * CELL, (ix + 0.5) * CELL)) {
      const band = this.bandAt(iy * CELL);
      // bands hold more of the big ones
      const r = T.bubbleMin + 128 * Math.pow(h(4), 2.4 - 0.6 * band);
      const x = (ix + h(2)) * CELL, y = (iy + h(3)) * CELL;
      const b = this.make(key, x, y, r, h(5), h(6));
      if (b) {
        out.push(b);
        // Companions: bubbles tend to come in pairs, most of all out in the
        // open clearings, so even a long fall keeps meeting little clusters.
        // The gap between the two runs from just touching to about her width.
        if (h(40) < T.companionChance * (1 - 0.6 * band)) {
          const r2 = T.bubbleMin + 110 * Math.pow(h(41), 2.2);
          const ang = h(42) * Math.PI * 2;
          const d = r + r2 + (-8 + 70 * h(43));
          const c = this.make(key + ",c", x + Math.cos(ang) * d, y + Math.sin(ang) * d * 0.8, r2, h(44), h(45));
          if (c) out.push(c);
        }
      }
    }
    this.cells.set(key, out);
    return out;
  }

  /** 0..1: how deep inside an obstruction band this depth is. Bands and the
   *  clearings between them come at irregular intervals; the first stretch
   *  below the start is always clear. */
  bandAt(y: number): number {
    const L = this.tuning.bandLength;
    if (y <= 0) return 0;
    const u = y / L, i0 = Math.floor(u), f = u - i0;
    const a = hash(i0, 77, this.seed, 31), b = hash(i0 + 1, 77, this.seed, 31);
    const n = a + (b - a) * f * f * (3 - 2 * f); // smooth noise along depth
    const sm = (lo: number, hi: number, v: number) => { const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo))); return t * t * (3 - 2 * t); };
    return sm(0.36, 0.88, n) * sm(1200, 4200, y);
  }

  /** Chance of a bubble at this depth: sparse in the clearings, thick in the
   *  bands, and the bands get heavier the deeper she goes, up to a cap that
   *  never forms a solid floor. */
  chanceAt(y: number, x?: number): number {
    const T = this.tuning;
    if (T.bubbleChance <= 0) return 0;
    // Bubbles favour the line she is falling along (the middle of the
    // screen) and thin out toward the sides, so more of them end up in her
    // way. Decided when a patch of the field first comes into being.
    let lane = 1;
    if (x !== undefined && T.centerBias > 0) {
      const d = (x - this.laneX) / T.centerWidth;
      lane = 1 - 0.5 * T.centerBias + 1.5 * T.centerBias * Math.exp(-d * d);
    }
    const deep = y <= 0 ? 0 : 1 - Math.exp(-y / T.densityDepth);
    const thick = T.bandChance + (T.bubbleChanceDeep - T.bandChance) * deep;
    return Math.min(0.52, (T.bubbleChance + (thick - T.bubbleChance) * this.bandAt(y)) * lane);
  }

  bubblesIn(x0: number, y0: number, x1: number, y1: number, out: Bubble[] = []): Bubble[] {
    out.length = 0;
    const m = 470; // furthest a cell's bubbles (with a companion) can reach from it
    const ix0 = Math.floor((x0 - m) / CELL), ix1 = Math.floor((x1 + m) / CELL);
    const iy0 = Math.floor((y0 - m) / CELL), iy1 = Math.floor((y1 + m) / CELL);
    for (let iy = iy0; iy <= iy1; iy++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        for (const b of this.bubblesAt(ix, iy)) {
          if (!b.popped && b.y - b.r > this.ceiling && b.x + b.r > x0 && b.x - b.r < x1 && b.y + b.r > y0 && b.y - b.r < y1) out.push(b);
        }
      }
    }
    return out;
  }

  private prune(cx: number, cy: number) {
    if (this.cells.size < 4000) return;
    for (const [key, list] of this.cells) {
      const [ix, iy] = key.split(",").map(Number);
      if (Math.abs(ix * CELL - cx) > 3000 || Math.abs(iy * CELL - cy) > 3000) {
        if (list.every((b) => !b.popped && Math.abs(b.wob) < 1e-3)) this.cells.delete(key);
      }
    }
  }

  // ---- body queries ----

  center(): { x: number; y: number } {
    let sx = 0, sy = 0, sm = 0;
    for (let i = 0; i < 12; i++) {
      const m = 1 / this.w[i];
      sx += this.x[i] * m; sy += this.y[i] * m; sm += m;
    }
    return { x: sx / sm, y: sy / sm };
  }

  speed(): number {
    let s = 0;
    for (let i = 0; i < 12; i++) s = Math.max(s, Math.hypot(this.vx[i], this.vy[i]));
    return s;
  }

  /** Nearest body point to a world position, or -1 if none is within reach. */
  pick(wx: number, wy: number, reach: number): number {
    let best = -1, bd = reach;
    for (let i = 0; i < 12; i++) {
      const d = Math.hypot(this.x[i] - wx, this.y[i] - wy) - (i === P.head ? HEAD_R : 0);
      if (d < bd) { bd = d; best = i; }
    }
    if (best >= 0) return best;
    // fall back to the closer end of any limb the pointer is touching
    for (const l of this.links) {
      if (l.radius <= 0) continue;
      const t = segT(this.x[l.a], this.y[l.a], this.x[l.b], this.y[l.b], wx, wy);
      const qx = this.x[l.a] + (this.x[l.b] - this.x[l.a]) * t;
      const qy = this.y[l.a] + (this.y[l.b] - this.y[l.a]) * t;
      const d = Math.hypot(qx - wx, qy - wy) - l.radius;
      if (d < bd) { bd = d; best = t < 0.5 ? l.a : l.b; }
    }
    return best;
  }

  grab(i: number, wx: number, wy: number) {
    this.grabbed = i;
    this.grabX = this.grabPrevX = wx;
    this.grabY = this.grabPrevY = wy;
  }

  moveGrab(wx: number, wy: number) {
    this.grabX = wx;
    this.grabY = wy;
  }

  release() {
    this.grabbed = -1;
  }

  // ---- stepping ----

  /** Advance by dt seconds. `grabFrom`/`grabTo` (0..1) say which slice of the
   *  pointer's move this step covers when a frame is split into several steps. */
  step(dt: number, grabFrom = 0, grabTo = 1) {
    const T = this.tuning;
    dt = Math.min(dt, 1 / 30);
    const h = dt / SUBSTEPS;
    const h2 = h * h;

    // Which side is "heavier" drifts slowly back and forth, arms and legs on
    // different clocks, so the limb that leads the fall keeps changing and
    // she turns over instead of settling into one attitude. Heavier here
    // means a little more mass and a good deal less air drag, and it is the
    // drag that decides which limb sinks first.
    const TAU = Math.PI * 2;
    const arm = Math.sin((this.time * TAU) / T.armSwapEvery + this.armPhase);
    const leg = Math.sin((this.time * TAU) / T.legSwapEvery + this.legPhase);
    const set = (i: number, mass: number, dm: number, air: number, da: number, k: number) => {
      this.w[i] = 1 / (mass + dm * k);
      this.air[i] = air - da * k;
    };
    set(P.elbowL, 0.61, 0.07, 1.05, 0.28, arm); set(P.handL, 0.405, 0.065, 1.12, 0.4, arm);
    set(P.elbowR, 0.61, 0.07, 1.05, 0.28, -arm); set(P.handR, 0.405, 0.065, 1.12, 0.4, -arm);
    // A third, slower clock shifts drag between her top half and her legs, so
    // over time she rolls from feet-first toward head-first and back.
    const end = Math.sin((this.time * TAU) / T.endSwapEvery + this.endPhase) * 0.34;
    set(P.kneeL, 1.0, 0.1, 1.0 + end, 0.22, leg); set(P.footL, 0.6, 0.08, 1.05 + end, 0.38, leg);
    set(P.kneeR, 1.0, 0.1, 1.0 + end, 0.22, -leg); set(P.footR, 0.6, 0.08, 1.05 + end, 0.38, -leg);
    this.air[P.head] = 1 - end; this.air[P.neck] = 1 - end; this.air[P.chest] = 1 - end * 0.6;

    // breathing: the torso links slowly lengthen and shorten
    const breath = 1 + T.breath * Math.sin((this.time * 2 * Math.PI) / 3.8);
    for (const l of this.links) if (l.breathes) l.len = l.rest * breath;

    // Bubbles are left behind as she sinks: everything more than a screen or
    // so above her deepest point is gone for good, so carrying her back up
    // leads into open, bubble-free sky.
    const cy = this.center().y;
    this.laneX = this.center().x;
    if (cy > this.deepest) this.deepest = cy;
    this.ceiling = this.deepest - T.skyGap;

    // bubbles near the body this frame
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < 12; i++) {
      x0 = Math.min(x0, this.x[i]); x1 = Math.max(x1, this.x[i]);
      y0 = Math.min(y0, this.y[i]); y1 = Math.max(y1, this.y[i]);
    }
    this.bubblesIn(x0 - 60, y0 - 60, x1 + 60, y1 + 60, this.near);

    // Rubber-band bubbles: a held one follows the finger on a stretchy
    // leash; a released one whips back past its home and rings to rest.
    for (const b of this.pulled) {
      b.fromX = b.pullX; b.fromY = b.pullY;
      if (b.held) {
        // ease toward the finger so a jerky drag still moves it smoothly
        const k = 1 - Math.exp(-30 * dt);
        const nx = b.pullX + (b.aimX - b.pullX) * k, ny = b.pullY + (b.aimY - b.pullY) * k;
        b.pullVX = (nx - b.pullX) / dt; b.pullVY = (ny - b.pullY) / dt;
        b.pullX = nx; b.pullY = ny;
      } else {
        b.pullVX += (-SNAP_K * b.pullX - SNAP_C * b.pullVX) * dt;
        b.pullVY += (-SNAP_K * b.pullY - SNAP_C * b.pullVY) * dt;
        b.pullX += b.pullVX * dt; b.pullY += b.pullVY * dt;
        if (Math.hypot(b.pullX, b.pullY) < 0.3 && Math.hypot(b.pullVX, b.pullVY) < 8) {
          b.pullX = b.pullY = b.pullVX = b.pullVY = b.fromX = b.fromY = 0;
          this.pulled.delete(b);
          continue;
        }
      }
      if (!b.popped && !this.near.includes(b)) this.near.push(b); // it may have been dragged over to her
    }

    const dragK = Math.exp(-T.drag * h);
    const hairK = Math.exp(-9 * h);
    const softC = T.bubbleSoftness / h2;
    const g = this.grabbed;
    this.load.clear();

    for (let s = 0; s < SUBSTEPS; s++) {
      this.stamp++;
      this.subF = (s + 1) / SUBSTEPS;
      // integrate
      for (let i = 0; i < N; i++) {
        this.vy[i] += T.gravity * h;
        const dk = this.air[i] === 1 ? dragK : Math.pow(dragK, this.air[i]);
        this.vx[i] *= dk; this.vy[i] *= dk;
        this.px[i] = this.x[i]; this.py[i] = this.y[i];
        this.x[i] += this.vx[i] * h; this.y[i] += this.vy[i] * h;
      }
      if (g >= 0) {
        const f = grabFrom + ((grabTo - grabFrom) * (s + 1)) / SUBSTEPS;
        this.x[g] = this.grabPrevX + (this.grabX - this.grabPrevX) * f;
        this.y[g] = this.grabPrevY + (this.grabY - this.grabPrevY) * f;
      }

      // stretchy links (two passes so the stretch limit holds under a hard yank)
      for (let pass = 0; pass < 3; pass++) {
      // joint angle limits, interleaved with the links so neither wins outright
      for (const j of this.joints) this.limit(j, g);
      if (pass === 2) break;
      for (const l of this.links) {
        const wa = l.a === g ? 0 : this.w[l.a], wb = l.b === g ? 0 : this.w[l.b];
        const dx = this.x[l.b] - this.x[l.a], dy = this.y[l.b] - this.y[l.a];
        const d = Math.hypot(dx, dy) || 1e-9;
        let k = (d - l.len) / (wa + wb + l.compliance / h2) / d;
        // she only stretches so far: beyond the limit the link goes firm
        const over = d - l.len * (1 + l.limit);
        if (over > 0 && l.limit > 0 && wa + wb > 0) k += (over / (wa + wb) / d) * 0.9;
        this.x[l.a] += dx * k * wa; this.y[l.a] += dy * k * wa;
        this.x[l.b] -= dx * k * wb; this.y[l.b] -= dy * k * wb;
      }
      }
      // keep the neck and spine from folding completely flat
      for (const c of this.mins) {
        const wa = c.a === g ? 0 : this.w[c.a], wb = c.b === g ? 0 : this.w[c.b];
        const dx = this.x[c.b] - this.x[c.a], dy = this.y[c.b] - this.y[c.a];
        const d = Math.hypot(dx, dy) || 1e-9;
        if (d >= c.min) continue;
        const k = ((d - c.min) / (wa + wb + 2e-4 / h2)) / d;
        this.x[c.a] += dx * k * wa; this.y[c.a] += dy * k * wa;
        this.x[c.b] -= dx * k * wb; this.y[c.b] -= dy * k * wb;
      }

      // soft contact with bubbles
      this.contacts.length = 0;
      for (const b of this.near) {
        this.collide(P.head, P.head, HEAD_R, b, softC, g);
        for (const l of this.links) if (l.radius > 0) this.collide(l.a, l.b, l.radius, b, softC, g);
      }

      // bubbles may not fold a joint the wrong way either
      if (this.contacts.length) for (let pass = 0; pass < 3; pass++) for (const j of this.joints) this.limit(j, g);

      // velocities from positions
      for (let i = 0; i < N; i++) {
        this.vx[i] = (this.x[i] - this.px[i]) / h;
        this.vy[i] = (this.y[i] - this.py[i]) / h;
      }

      // damp motion along each link so stretch and bend don't ring like springs
      for (const l of this.links) {
        const wa = l.a === g ? 0 : this.w[l.a], wb = l.b === g ? 0 : this.w[l.b];
        if (wa + wb <= 0) continue;
        const dx = this.x[l.b] - this.x[l.a], dy = this.y[l.b] - this.y[l.a];
        const d = Math.hypot(dx, dy) || 1e-9;
        const nx = dx / d, ny = dy / d;
        const rv = (this.vx[l.b] - this.vx[l.a]) * nx + (this.vy[l.b] - this.vy[l.a]) * ny;
        const j = (rv * Math.min(1, l.damp * h)) / (wa + wb);
        this.vx[l.a] += nx * j * wa; this.vy[l.a] += ny * j * wa;
        this.vx[l.b] -= nx * j * wb; this.vy[l.b] -= ny * j * wb;
      }
      // hair is light and draggy: it trails and settles instead of cracking
      for (let i = P.hair1; i <= P.hair3; i++) { this.vx[i] *= hairK; this.vy[i] *= hairK; }

      // contact friction and damping, applied to velocities
      for (const c of this.contacts) {
        const wa = c.a === g ? 0 : this.w[c.a], wb = c.b === g ? 0 : this.w[c.b];
        const ta = 1 - c.t, tb = c.a === c.b ? 0 : c.t;
        const W = wa * ta * ta + wb * tb * tb;
        if (W <= 0) continue;
        const qvx = this.vx[c.a] * ta + this.vx[c.b] * tb;
        const qvy = this.vy[c.a] * ta + this.vy[c.b] * tb;
        const vn = qvx * c.nx + qvy * c.ny;
        const tvx = qvx - vn * c.nx, tvy = qvy - vn * c.ny;
        const tv = Math.hypot(tvx, tvy);
        // Coulomb-style: tangential slowdown limited by how hard she presses
        const maxF = (T.friction * c.push * W) / h;
        const f = tv > 1e-9 ? Math.min(maxF, tv) / tv : 0;
        const dn = -vn * Math.min(1, T.contactDamping * h);
        const dvx = -tvx * f + dn * c.nx, dvy = -tvy * f + dn * c.ny;
        this.vx[c.a] += (dvx * wa * ta) / W; this.vy[c.a] += (dvy * wa * ta) / W;
        if (c.a !== c.b) { this.vx[c.b] += (dvx * wb * tb) / W; this.vy[c.b] += (dvy * wb * tb) / W; }
        this.load.set(c.bubble, (this.load.get(c.bubble) ?? 0) + c.push);
        // Bumper: instead of a sharp kick it surges. On touch it starts to
        // swell like a blob of jelly; the growing surface shoulders her away
        // through the same soft contact as any bubble, helped by a gentle
        // even push on her whole body so no single part gets snapped.
        if (c.bubble.bumper) {
          const bub = c.bubble;
          if (bub.surge < 0 && bub.cool <= 0) {
            bub.surge = 0;
            this.bumps.set(bub, (this.bumps.get(bub) ?? 0) + 1);
          }
          if (bub.surge >= 0 && bub.surge < SURGE_RISE && bub.mark !== this.stamp) {
            bub.mark = this.stamp; // once per bubble per substep, however many parts touch
            bub.nx = c.nx; bub.ny = c.ny;
            const dv = T.bumperPush * h;
            for (let i = 0; i < N; i++) if (i !== g) { this.vx[i] += c.nx * dv; this.vy[i] += c.ny * dv; }
          }
        }
        // kick the bubble's visual wobble
        if (vn < -20) {
          c.bubble.wobV += Math.min(-vn, 700) * 0.00035 / Math.sqrt(c.bubble.r / 40);
          c.bubble.nx = c.nx; c.bubble.ny = c.ny;
        }
      }

      // No part of her may move much faster than the body as a whole: this is
      // what stops the head and hair cracking like a whip on a hard yank.
      let mvx = 0, mvy = 0, mm = 0;
      for (let i = 0; i < 12; i++) { const m = 1 / this.w[i]; mvx += this.vx[i] * m; mvy += this.vy[i] * m; mm += m; }
      mvx /= mm; mvy /= mm;
      const bodySp = Math.hypot(mvx, mvy);
      if (bodySp > 4000) { mvx *= 4000 / bodySp; mvy *= 4000 / bodySp; }
      for (let i = 0; i < N; i++) {
        if (i === g) continue;
        const rx = this.vx[i] - mvx, ry = this.vy[i] - mvy;
        const rs = Math.hypot(rx, ry);
        const cap = T.whipLimit;
        const k = rs > cap ? cap / rs : 1;
        this.vx[i] = mvx + rx * k; this.vy[i] = mvy + ry * k;
      }
    }
    if (grabTo >= 1) {
      this.grabPrevX = this.grabX;
      this.grabPrevY = this.grabY;
    }

    // bubble wobble springs (visual only)
    for (const b of this.near) {
      b.wobV += (-(150 + 260 * b.hue) * b.wob - (6 + 6 * b.hue) * b.wobV) * dt;
      b.wob += b.wobV * dt;
      b.wob = Math.max(-0.2, Math.min(0.2, b.wob));
      this.tick(b, dt);
    }

    for (const p of this.pops) p.age += dt;
    if (this.pops.length && this.pops[0].age > 0.7) this.pops.shift();
    const cm = this.center();

    // Caught: lying nearly still on bubbles. (A moment out of contact, as when
    // a shiver bounces her, doesn't count as getting free.)
    this.airTime = this.load.size === 0 ? this.airTime + dt : 0;
    if (g >= 0 || this.airTime > 0.6 || Math.hypot(cm.x - this.restX, cm.y - this.restY) > 30) {
      this.restX = cm.x; this.restY = cm.y;
      this.caughtFor = 0;
    } else {
      this.caughtFor += dt;
    }

    // While she's caught, the bubbles holding her take turns shivering, a
    // little harder the longer it goes on, trying to shake her loose. Only one
    // shivers at a time, with a pause before the next, so they never jiggle in
    // unison.
    this.shiverGap -= dt;
    let busy = false;
    for (const b of this.load.keys()) {
      if (b.shT >= 0) busy = true;
      b.shNext = Math.max(b.shNext, 1.2); // their idle shivers wait their turn too
    }
    if (busy) this.shiverGap = Math.max(this.shiverGap, 0.7 + Math.random() * 0.9);
    if (this.caughtFor > 2.5 && !busy && this.shiverGap <= 0 && this.load.size > 0) {
      const holders = [...this.load.keys()].filter((b) => b !== this.lastShiver);
      const pick = holders.length ? holders[Math.floor(Math.random() * holders.length)] : this.lastShiver!;
      this.shiver(pick, T.shiverSize * (1 + Math.min(0.8, this.caughtFor / 20)));
      this.lastShiver = pick;
    }

    // Stuck: she hasn't left this small area for a long while, whether lying
    // still or being bounced around a pocket by a bumper. As a last resort the
    // bubble she has leaned on most bursts, bumpers included, and the fall
    // goes on.
    if (g >= 0 || Math.hypot(cm.x - this.areaX, cm.y - this.areaY) > 170) {
      this.areaX = cm.x; this.areaY = cm.y;
      this.stuckFor = 0;
      this.lastLoad.clear();
      this.bumps.clear();
      this.popAt = T.popAfterMin + Math.random() * (T.popAfterMax - T.popAfterMin);
    } else {
      this.stuckFor += dt;
      for (const [b, l] of this.load) this.lastLoad.set(b, (this.lastLoad.get(b) ?? 0) + l);
      // A bumper that keeps batting her around the same pocket gives up early:
      // after its sixth hit there (and a few seconds), it bursts.
      for (const [b, n] of this.bumps) {
        if (n >= 6 && this.stuckFor > 5 && !b.popped) { this.pop(b); this.bumps.clear(); this.lastLoad.clear(); this.stuckFor = 0; break; }
      }
      if (this.stuckFor >= this.popAt) {
        let best: Bubble | null = null, bl = -1;
        for (const [b, l] of this.lastLoad) if (!b.popped && l > bl) { bl = l; best = b; }
        this.lastLoad.clear();
        if (best) this.pop(best);
        // if that doesn't free her, the next one goes sooner
        this.stuckFor = 0;
        this.popAt = 4 + Math.random() * 3;
      }
    }

    this.time += dt;
    const c = this.center();
    this.prune(c.x, c.y);
  }

  /** The topmost bubble under a world point, or null. */
  bubbleUnder(wx: number, wy: number): Bubble | null {
    const list = this.bubblesIn(wx - 1, wy - 1, wx + 1, wy + 1);
    for (const b of this.pulled) if (!list.includes(b) && !b.popped) list.push(b);
    let best: Bubble | null = null;
    for (const b of list) {
      if (Math.hypot(wx - (b.x + b.ox + b.pullX), wy - (b.y + b.oy + b.pullY)) <= b.r) best = b;
    }
    return best;
  }

  /** Take hold of a bubble. Follow with pullBubble() each frame, then letGo(). */
  hold(b: Bubble) {
    b.held = true; b.aimX = b.pullX; b.aimY = b.pullY;
    this.pulled.add(b);
  }

  /** Stretch a held bubble by (dx, dy) from its home. It resists more the
   *  further it goes and can't be dragged right away. */
  pullBubble(b: Bubble, dx: number, dy: number) {
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) { b.aimX = 0; b.aimY = 0; return; }
    const max = Math.min(150, b.r * 1.1 + 40);
    const m = max * (1 - Math.exp(-d / max));
    b.aimX = (dx / d) * m; b.aimY = (dy / d) * m;
  }

  letGo(b: Bubble) {
    b.held = false;
  }

  /** A tap: pops the bubble if the player has pops left this round,
   *  otherwise it just gets a firm jiggle. Returns true if it popped. */
  tapPop(b: Bubble): boolean {
    if (this.popsLeft <= 0) { this.shiver(b, 4); return false; }
    this.popsLeft--;
    this.pop(b);
    return true;
  }

  /** Start a shiver: about half a second of quick, fading side-to-side jiggle. */
  shiver(b: Bubble, size: number) {
    const a = Math.random() * Math.PI * 2;
    b.shT = 0; b.shA = size; b.shDx = Math.cos(a); b.shDy = Math.sin(a) * 0.6;
    b.wobV += 0.25;
  }

  private tick(b: Bubble, dt: number) {
    b.cool = Math.max(0, b.cool - dt);
    if (b.surge >= 0) {
      b.surge += dt;
      const ease = (u: number) => u * u * (3 - 2 * u);
      if (b.surge < SURGE_RISE) b.swell = ease(b.surge / SURGE_RISE);
      else if (b.surge < SURGE_RISE + SURGE_FALL) b.swell = 1 - ease((b.surge - SURGE_RISE) / SURGE_FALL);
      else { b.surge = -1; b.swell = 0; b.cool = 0.9; }
      b.flash = b.swell;
    }
    if (b.shT >= 0) {
      b.shT += dt;
      const D = 0.55;
      if (b.shT >= D) { b.shT = -1; b.ox = 0; b.oy = 0; }
      else {
        const env = Math.sin((b.shT / D) * Math.PI); // swell in, fade out
        const o = Math.sin(b.shT * 2 * Math.PI * 6) * env * b.shA;
        b.ox = b.shDx * o; b.oy = b.shDy * o;
      }
    } else {
      b.shNext -= dt;
      if (b.shNext <= 0) {
        b.shNext = this.tuning.shiverEvery * (0.5 + Math.random());
        this.shiver(b, this.tuning.shiverSize * (0.6 + 0.4 * Math.random()));
      }
    }
  }

  pop(b: Bubble) {
    b.popped = true;
    b.held = false;
    this.pulled.delete(b);
    this.pops.push({ x: b.x + b.pullX, y: b.y + b.pullY, r: b.r, hue: b.hue, age: 0 });
    const i = this.near.indexOf(b);
    if (i >= 0) this.near.splice(i, 1);
    // a small puff of air nudges her as it goes
    for (let k = 0; k < 12; k++) {
      const dx = this.x[k] - b.x, dy = this.y[k] - b.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < b.r + 40) { this.vx[k] += (dx / d) * 90; this.vy[k] += (dy / d) * 90; }
    }
  }

  /** Call for bubbles on screen that aren't near the body, so wobbles settle. */
  relaxWobble(list: Bubble[], dt: number) {
    for (const b of list) {
      if (this.near.includes(b)) continue;
      this.tick(b, dt);
      if (b.wob === 0 && b.wobV === 0) continue;
      b.wobV += (-(150 + 260 * b.hue) * b.wob - (6 + 6 * b.hue) * b.wobV) * dt;
      b.wob += b.wobV * dt;
    }
  }

  /** Signed angle (clockwise on screen) from segment a->b to segment c->d. */
  jointAngle(j: Joint): number {
    const tx = this.x[j.b] - this.x[j.a], ty = this.y[j.b] - this.y[j.a];
    const sx = this.x[j.d] - this.x[j.c], sy = this.y[j.d] - this.y[j.c];
    return Math.atan2(tx * sy - ty * sx, tx * sx + ty * sy);
  }

  private limit(j: Joint, g: number) {
    const tx = this.x[j.b] - this.x[j.a], ty = this.y[j.b] - this.y[j.a];
    const sx = this.x[j.d] - this.x[j.c], sy = this.y[j.d] - this.y[j.c];
    const th = Math.atan2(tx * sy - ty * sx, tx * sx + ty * sy);
    // inside the allowed arc (allowing for wrap-around)?
    const TAU = Math.PI * 2;
    for (let k = -1; k <= 1; k++) { const a = th + k * TAU; if (a >= j.lo && a <= j.hi) return; }
    // nearest end of the arc
    const wrap = (a: number) => a - TAU * Math.round(a / TAU);
    const dLo = wrap(th - j.lo), dHi = wrap(th - j.hi);
    const C = Math.abs(dLo) < Math.abs(dHi) ? dLo : dHi;
    const t2 = tx * tx + ty * ty || 1e-9, s2 = sx * sx + sy * sy || 1e-9;
    // gradient of the angle with respect to each of the four points
    const gax = -ty / t2, gay = tx / t2; // on a; b gets the negative
    const gdx = -sy / s2, gdy = sx / s2; // on d; c gets the negative
    const idx = [j.a, j.b, j.c, j.d];
    const gx = [gax, -gax, -gdx, gdx], gy = [gay, -gay, -gdy, gdy];
    // merge shared points (e.g. the knee is both b and c)
    for (let m = 0; m < 4; m++) for (let n = m + 1; n < 4; n++) if (idx[m] === idx[n] && idx[m] >= 0) {
      gx[m] += gx[n]; gy[m] += gy[n]; idx[n] = -1;
    }
    let W = 0;
    for (let m = 0; m < 4; m++) if (idx[m] >= 0 && idx[m] !== g) W += this.w[idx[m]] * (gx[m] * gx[m] + gy[m] * gy[m]);
    if (W <= 0) return;
    const lam = (-C / W) * 0.85; // slightly soft stop, so limits feel fleshy rather than clacky
    for (let m = 0; m < 4; m++) {
      const i = idx[m];
      if (i < 0 || i === g) continue;
      this.x[i] += lam * this.w[i] * gx[m]; this.y[i] += lam * this.w[i] * gy[m];
    }
  }

  private collide(a: number, b: number, radius: number, bub: Bubble, softC: number, g: number) {
    const ax = this.x[a], ay = this.y[a];
    const bx = bub.x + bub.ox + bub.fromX + (bub.pullX - bub.fromX) * this.subF;
    const by = bub.y + bub.oy + bub.fromY + (bub.pullY - bub.fromY) * this.subF;
    const t = a === b ? 0 : segT(ax, ay, this.x[b], this.y[b], bx, by);
    const qx = ax + (this.x[b] - ax) * t, qy = ay + (this.y[b] - ay) * t;
    let dx = qx - bx, dy = qy - by;
    const d = Math.hypot(dx, dy) || 1e-9;
    const R = bub.swell > 0 ? bub.r * (1 + SURGE_SIZE * bub.swell) : bub.r;
    const pen = R + radius - d;
    if (pen <= 0) return;
    dx /= d; dy /= d;
    const wa = a === g ? 0 : this.w[a], wb = b === g ? 0 : this.w[b];
    const ta = 1 - t, tb = a === b ? 0 : t;
    const W = wa * ta * ta + wb * tb * tb;
    if (W <= 0) return;
    // springy up to a point, then firm so nothing sinks through the middle
    const firm = Math.min(bub.r * 0.45, 22);
    let push = pen / (W + softC);
    if (pen > firm) push += (pen - firm) / W * 0.6;
    this.x[a] += dx * push * wa * ta; this.y[a] += dy * push * wa * ta;
    if (a !== b) { this.x[b] += dx * push * wb * tb; this.y[b] += dy * push * wb * tb; }
    this.contacts.push({ a, b, t, nx: dx, ny: dy, push, bubble: bub });
  }
}

function segT(ax: number, ay: number, bx: number, by: number, px: number, py: number): number {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-12) return 0;
  const t = ((px - ax) * dx + (py - ay) * dy) / l2;
  return t < 0 ? 0 : t > 1 ? 1 : t;
}
