// Dream sky: a dusk gradient, a soft moon, twinkling stars and three planes of
// clouds behind her, plus a sparse plane of out-of-focus glints in front.
// Every plane scrolls at its own fraction of the camera's motion, so falling
// and throwing give a deep multi-plane parallax. Nothing here touches physics.

import type { View } from "./render.ts";

type Ctx = CanvasRenderingContext2D;

function hash(ix: number, iy: number, salt: number): number {
  let h = (ix * 73856093) ^ (iy * 19349663) ^ (salt * 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return [c, c.getContext("2d")!];
}

// ---- sprites, painted once ----

/** A puffy cloud: overlapping soft blobs, lit from above, shaded underneath. */
function makeCloud(seed: number, light: string, shade: string): HTMLCanvasElement {
  const W = 640, H = 320;
  const [c, g] = canvas(W, H);
  const blob = (x: number, y: number, r: number, col: string, a: number) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, col);
    gr.addColorStop(0.55, col);
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.globalAlpha = a;
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  };
  const n = 9 + Math.floor(hash(seed, 1, 7) * 5);
  const puffs: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const arch = Math.sin(t * Math.PI); // taller in the middle
    const r = 46 + 62 * arch * (0.6 + 0.4 * hash(seed, i, 2));
    const x = 90 + t * (W - 180) + (hash(seed, i, 3) - 0.5) * 40;
    const y = H * 0.62 - r * 0.45 - arch * 30 * hash(seed, i, 4);
    puffs.push([x, y, r]);
  }
  // shaded underside first, then the lit tops on top of it
  for (const [x, y, r] of puffs) blob(x, y + r * 0.28, r * 1.02, shade, 0.5);
  for (const [x, y, r] of puffs) blob(x, y, r, light, 0.62);
  for (const [x, y, r] of puffs) blob(x - r * 0.15, y - r * 0.3, r * 0.55, "#ffffff", 0.35);
  return c;
}

function makeGlow(inner: string, size = 128): HTMLCanvasElement {
  const [c, g] = canvas(size, size);
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, inner);
  gr.addColorStop(0.25, inner.replace(/[\d.]+\)$/, "0.35)"));
  gr.addColorStop(1, inner.replace(/[\d.]+\)$/, "0)"));
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  return c;
}

interface Plane {
  par: number; // fraction of camera motion this plane follows
  drift: number; // sideways drift, world units / s
  cellW: number;
  cellH: number;
  size: number; // cloud width in world units
  alpha: number;
  chance: number;
  sprites: HTMLCanvasElement[];
}

let planes: Plane[] | null = null;
let starGlow: HTMLCanvasElement;
let moteGlow: HTMLCanvasElement;
let moon: HTMLCanvasElement;
let pearl: HTMLCanvasElement[];
let glint: HTMLCanvasElement;

function init() {
  const mk = (light: string, shade: string, salt: number) => [0, 1, 2, 3].map((i) => makeCloud(i * 17 + salt, light, shade));
  planes = [
    // far: big, dim, slow, tinted toward the sky
    { par: 0.06, drift: 2, cellW: 900, cellH: 430, size: 760, alpha: 0.62, chance: 0.85, sprites: mk("#b9a6e0", "#6f62b0", 1) },
    // middle
    { par: 0.16, drift: 5, cellW: 760, cellH: 420, size: 560, alpha: 0.75, chance: 0.72, sprites: mk("#e7c6ea", "#9a83c9", 2) },
    // near: smaller, brightest, fastest
    { par: 0.34, drift: 9, cellW: 700, cellH: 460, size: 430, alpha: 0.88, chance: 0.6, sprites: mk("#fff1f4", "#d3a9d6", 3) },
  ];
  starGlow = makeGlow("rgba(255,250,235,1)", 32);
  moteGlow = makeGlow("rgba(255,244,250,1)", 64);
  // pearls: soft-edged bubbles for the non-solid depth planes
  pearl = [185, 265, 325].map((hue) => {
    const [c, g] = canvas(160, 160);
    const gr = g.createRadialGradient(54, 50, 4, 80, 80, 78);
    gr.addColorStop(0, `hsla(${hue}, 90%, 98%, 0.95)`);
    gr.addColorStop(0.45, `hsla(${hue}, 70%, 90%, 0.7)`);
    gr.addColorStop(0.85, `hsla(${hue + 20}, 65%, 84%, 0.7)`);
    gr.addColorStop(0.93, `hsla(${hue + 40}, 85%, 94%, 0.8)`);
    gr.addColorStop(1, `hsla(${hue + 40}, 85%, 94%, 0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 160, 160);
    return c;
  });
  // glitter: a tiny four-point sparkle
  {
    const [c, g] = canvas(48, 48);
    g.translate(24, 24);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 24);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.2, "rgba(255,246,225,0.55)");
    gr.addColorStop(1, "rgba(255,246,225,0)");
    g.fillStyle = gr;
    g.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, rr = i % 2 ? 4 : 24; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    g.closePath(); g.fill();
    glint = c;
  }
  // moon: a soft disc with a wide halo
  const [m, g] = canvas(512, 512);
  let gr = g.createRadialGradient(256, 256, 40, 256, 256, 256);
  gr.addColorStop(0, "rgba(255,240,225,0.5)");
  gr.addColorStop(0.3, "rgba(250,215,235,0.16)");
  gr.addColorStop(1, "rgba(250,215,235,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  gr = g.createRadialGradient(240, 240, 4, 256, 256, 66);
  gr.addColorStop(0, "#fffaf0");
  gr.addColorStop(0.85, "#ffe9d6");
  gr.addColorStop(1, "rgba(255,233,214,0)");
  g.fillStyle = gr; g.beginPath(); g.arc(256, 256, 66, 0, Math.PI * 2); g.fill();
  moon = m;
}

/** A plane of non-solid bubbles at its own depth, slowly rising. */
function pearlPlane(ctx: Ctx, v: View, time: number, par: number, rise: number, cell: number, rMin: number, rMax: number, alpha: number, chance: number, salt: number) {
  const x0 = v.cx * par - v.w / 2 / v.scale, y0 = v.cy * par + time * rise - v.h / 2 / v.scale;
  for (let iy = Math.floor((y0 - rMax) / cell); iy <= Math.floor((y0 + v.h / v.scale + rMax) / cell); iy++) {
    for (let ix = Math.floor((x0 - rMax) / cell); ix <= Math.floor((x0 + v.w / v.scale + rMax) / cell); ix++) {
      if (hash(ix, iy, salt) > chance) continue;
      const r = (rMin + (rMax - rMin) * Math.pow(hash(ix, iy, salt + 1), 2)) * v.scale;
      const x = ((ix + hash(ix, iy, salt + 2)) * cell - x0 + Math.sin(time * 0.3 + hash(ix, iy, salt + 3) * 6.28) * 10) * v.scale;
      const y = ((iy + hash(ix, iy, salt + 4)) * cell - y0) * v.scale;
      ctx.globalAlpha = alpha * (0.7 + 0.3 * hash(ix, iy, salt + 5));
      ctx.drawImage(pearl[Math.floor(hash(ix, iy, salt + 6) * 3)], x - r, y - r, r * 2, r * 2);
    }
  }
  ctx.globalAlpha = 1;
}

/** Everything behind the bubbles and the doll. Draws in screen space. */
export function drawSky(ctx: Ctx, v: View, time: number) {
  if (!planes) init();

  // dusk gradient: indigo overhead, through violet and rose, to warm peach below
  const bg = ctx.createLinearGradient(0, 0, 0, v.h);
  bg.addColorStop(0, "#2d2b70");
  bg.addColorStop(0.32, "#6b5fb4");
  bg.addColorStop(0.62, "#c592c9");
  bg.addColorStop(0.85, "#f3b7c2");
  bg.addColorStop(1, "#ffdcc0");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, v.w, v.h);

  // stars: almost fixed (deepest plane), twinkling, fading out toward the warm horizon
  const sPar = 0.02, sCell = 70;
  const sx0 = v.cx * sPar - v.w / 2 / v.scale, sy0 = v.cy * sPar - v.h / 2 / v.scale;
  for (let iy = Math.floor(sy0 / sCell); iy <= Math.floor((sy0 + v.h / v.scale) / sCell); iy++) {
    for (let ix = Math.floor(sx0 / sCell); ix <= Math.floor((sx0 + v.w / v.scale) / sCell); ix++) {
      if (hash(ix, iy, 11) > 0.55) continue;
      const x = ((ix + hash(ix, iy, 12)) * sCell - sx0) * v.scale;
      const y = ((iy + hash(ix, iy, 13)) * sCell - sy0) * v.scale;
      const high = 1 - y / v.h;
      if (high < 0.25) continue;
      const tw = 0.55 + 0.45 * Math.sin(time * (0.6 + 1.6 * hash(ix, iy, 14)) + hash(ix, iy, 15) * 6.28);
      const s = (2.5 + 5 * hash(ix, iy, 16)) * v.scale * 1.6;
      ctx.globalAlpha = Math.min(1, (high - 0.25) * 1.6) * tw * 0.9;
      ctx.drawImage(starGlow, x - s / 2, y - s / 2, s, s);
    }
  }

  // moon: sways a few pixels with the camera so it feels infinitely far away
  ctx.globalAlpha = 1;
  const mSize = Math.min(v.w, v.h) * 0.62;
  const mx = v.w * 0.24 - ((v.cx * 0.01) % 40) * v.scale, my = v.h * 0.17 + Math.sin(time * 0.11) * 4;
  ctx.drawImage(moon, mx - mSize / 2, my - mSize / 2, mSize, mSize);

  // cloud planes, far to near
  for (let p = 0; p < planes!.length; p++) {
    const pl = planes![p];
    const lx = v.cx * pl.par + time * pl.drift - v.w / 2 / v.scale;
    const ly = v.cy * pl.par - v.h / 2 / v.scale;
    const reach = pl.size; // clouds overhang their cell
    for (let iy = Math.floor((ly - reach) / pl.cellH); iy <= Math.floor((ly + v.h / v.scale + reach) / pl.cellH); iy++) {
      for (let ix = Math.floor((lx - reach) / pl.cellW); ix <= Math.floor((lx + v.w / v.scale + reach) / pl.cellW); ix++) {
        if (hash(ix, iy, 20 + p) > pl.chance) continue;
        const k = 0.7 + 0.6 * hash(ix, iy, 30 + p);
        const w = pl.size * k * v.scale, h = w * 0.5;
        const x = ((ix + hash(ix, iy, 40 + p)) * pl.cellW - lx) * v.scale;
        // a slow bob, each cloud on its own phase
        const y = ((iy + hash(ix, iy, 50 + p)) * pl.cellH - ly) * v.scale + Math.sin(time * 0.17 + hash(ix, iy, 60 + p) * 6.28) * 5;
        ctx.globalAlpha = pl.alpha * (0.75 + 0.25 * hash(ix, iy, 70 + p));
        ctx.drawImage(pl.sprites[Math.floor(hash(ix, iy, 80 + p) * 4)], x - w / 2, y - h / 2, w, h);
      }
    }
  }

  // two planes of distant bubbles, hazier and smaller the further back, drifting upward
  pearlPlane(ctx, v, time, 0.45, 10, 260, 14, 46, 0.3, 0.6, 200);
  pearlPlane(ctx, v, time, 0.72, 18, 330, 22, 80, 0.45, 0.5, 210);

  // drifting motes just behind her (the fastest background plane)
  const par = 0.6, cell = 110;
  const mx0 = v.cx * par - v.w / 2 / v.scale, my0 = v.cy * par - time * 6 - v.h / 2 / v.scale;
  for (let iy = Math.floor(my0 / cell); iy <= Math.floor((my0 + v.h / v.scale) / cell); iy++) {
    for (let ix = Math.floor(mx0 / cell); ix <= Math.floor((mx0 + v.w / v.scale) / cell); ix++) {
      const x = ((ix + hash(ix, iy, 1)) * cell - mx0 + Math.sin(time * 0.4 + hash(ix, iy, 5) * 6.28) * 8) * v.scale;
      const y = ((iy + hash(ix, iy, 2)) * cell - my0) * v.scale;
      const s = (5 + 9 * hash(ix, iy, 3)) * v.scale;
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(time * 0.9 + hash(ix, iy, 4) * 6.28);
      ctx.drawImage(moteGlow, x - s / 2, y - s / 2, s, s);
    }
  }
  ctx.globalAlpha = 1;
}

/** A sparse plane of soft, out-of-focus glints in front of everything. */
export function drawForeground(ctx: Ctx, v: View, time: number) {
  if (!planes) init();
  const par = 1.5, cell = 420;
  const x0 = v.cx * par - v.w / 2 / v.scale, y0 = v.cy * par - time * 14 - v.h / 2 / v.scale;
  for (let iy = Math.floor((y0 - 80) / cell); iy <= Math.floor((y0 + v.h / v.scale + 80) / cell); iy++) {
    for (let ix = Math.floor((x0 - 80) / cell); ix <= Math.floor((x0 + v.w / v.scale + 80) / cell); ix++) {
      if (hash(ix, iy, 91) > 0.6) continue;
      const x = ((ix + hash(ix, iy, 92)) * cell - x0) * v.scale;
      const y = ((iy + hash(ix, iy, 93)) * cell - y0) * v.scale;
      const s = (50 + 90 * hash(ix, iy, 94)) * v.scale;
      ctx.globalAlpha = 0.1 + 0.08 * Math.sin(time * 0.5 + hash(ix, iy, 95) * 6.28);
      ctx.drawImage(moteGlow, x - s / 2, y - s / 2, s, s);
    }
  }
  // a few big, ghostly bubbles sweeping past close to the camera
  pearlPlane(ctx, v, time, 1.7, 46, 900, 110, 240, 0.13, 0.4, 220);

  // fine glitter nearest the camera: small, quick, twinkling
  const gp = 2.3, gc = 150;
  const gx0 = v.cx * gp - v.w / 2 / v.scale, gy0 = v.cy * gp - time * 30 - v.h / 2 / v.scale;
  for (let iy = Math.floor(gy0 / gc); iy <= Math.floor((gy0 + v.h / v.scale) / gc); iy++) {
    for (let ix = Math.floor(gx0 / gc); ix <= Math.floor((gx0 + v.w / v.scale) / gc); ix++) {
      const tw = Math.sin(time * (2 + 3 * hash(ix, iy, 104)) + hash(ix, iy, 105) * 6.28);
      if (tw < 0) continue;
      const x = ((ix + hash(ix, iy, 101)) * gc - gx0 + Math.sin(time * 0.7 + hash(ix, iy, 106) * 6.28) * 12) * v.scale;
      const y = ((iy + hash(ix, iy, 102)) * gc - gy0) * v.scale;
      const s = (7 + 12 * hash(ix, iy, 103)) * v.scale * (0.5 + 0.5 * tw);
      ctx.globalAlpha = 0.85 * tw;
      ctx.drawImage(glint, x - s / 2, y - s / 2, s, s);
    }
  }
  // gentle vignette to hold the eye in the middle
  ctx.globalAlpha = 1;
  const vg = ctx.createRadialGradient(v.w / 2, v.h / 2, Math.min(v.w, v.h) * 0.45, v.w / 2, v.h / 2, Math.hypot(v.w, v.h) * 0.62);
  vg.addColorStop(0, "rgba(40,30,90,0)");
  vg.addColorStop(1, "rgba(40,30,90,0.28)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, v.w, v.h);
}
