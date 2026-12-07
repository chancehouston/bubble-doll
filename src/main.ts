import { Sim } from "./sim.ts";
import { draw, type View } from "./render.ts";

const canvas = document.getElementById("stage") as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;

let sim = new Sim((Math.random() * 1e6) | 0);
const view: View = { cx: 0, cy: 0, scale: 1, w: 0, h: 0 };

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  canvas.width = Math.round(view.w * dpr);
  canvas.height = Math.round(view.h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // she stands about a third of the shorter screen side
  view.scale = Math.min(view.w, view.h) / 540;
}
window.addEventListener("resize", resize);
resize();

function camTarget() {
  const c = sim.center();
  // keep her a little above the middle so you can see what she's falling toward
  return { x: c.x, y: c.y + (view.h * 0.08) / view.scale };
}
function snapCamera() {
  const t = camTarget();
  view.cx = t.x;
  view.cy = t.y;
}
snapCamera();

// ---- grabbing: mouse or one finger ----

let pointerId = -1;
let pointerSX = 0, pointerSY = 0;

function toWorld(sx: number, sy: number) {
  return { x: (sx - view.w / 2) / view.scale + view.cx, y: (sy - view.h / 2) / view.scale + view.cy };
}

canvas.addEventListener("pointerdown", (e) => {
  if (pointerId !== -1) return;
  const p = toWorld(e.clientX, e.clientY);
  const reach = e.pointerType === "touch" ? 46 : 26;
  const i = sim.pick(p.x, p.y, reach);
  if (i < 0) return;
  pointerId = e.pointerId;
  pointerSX = e.clientX;
  pointerSY = e.clientY;
  sim.grab(i, p.x, p.y);
  canvas.classList.add("grabbing");
  try { canvas.setPointerCapture(e.pointerId); } catch { /* not capturable; moves still arrive */ }
  e.preventDefault();
});
canvas.addEventListener("pointermove", (e) => {
  if (e.pointerId !== pointerId) return;
  pointerSX = e.clientX;
  pointerSY = e.clientY;
});
function drop(e: PointerEvent) {
  if (e.pointerId !== pointerId) return;
  pointerId = -1;
  canvas.classList.remove("grabbing");
  sim.release();
}
canvas.addEventListener("pointerup", drop);
canvas.addEventListener("pointercancel", drop);
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

document.getElementById("again")!.addEventListener("click", () => {
  sim = new Sim((Math.random() * 1e6) | 0);
  snapCamera();
  (window as any).__sim = sim;
});

// ---- main loop ----

let last = performance.now();
function frame(now: number) {
  const dt = Math.min((now - last) / 1000, 1 / 10);
  last = now;

  // While held, the camera stays put so you can swing her around the screen;
  // once released it drifts back to follow her.
  if (sim.grabbed >= 0) {
    const p = toWorld(pointerSX, pointerSY);
    sim.moveGrab(p.x, p.y);
  } else {
    const t = camTarget();
    const k = 1 - Math.exp(-5 * dt);
    view.cx += (t.x - view.cx) * k;
    view.cy += (t.y - view.cy) * k;
  }

  // On a slow frame, take several physics steps so she never goes slow-motion.
  const steps = Math.max(1, Math.ceil(dt * 60 - 0.01));
  for (let i = 0; i < steps; i++) sim.step(dt / steps, i / steps, (i + 1) / steps);
  draw(ctx, sim, view, dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

(window as any).__sim = sim;
(window as any).__view = view;

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register(import.meta.env.BASE_URL + "sw.js").catch(() => {});
}
