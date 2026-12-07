import { Sim, type Bubble } from "./sim.ts";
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
let heldBubble: Bubble | null = null;
let downAt = 0, downSX = 0, downSY = 0, moved = 0;

const popsEl = document.getElementById("pops")!;
function showPops() {
  popsEl.replaceChildren(...Array.from({ length: sim.tuning.tapPops }, (_, i) => {
    const d = document.createElement("i");
    if (i >= sim.popsLeft) d.className = "used";
    return d;
  }));
  popsEl.setAttribute("aria-label", `${sim.popsLeft} pops left`);
}

function toWorld(sx: number, sy: number) {
  return { x: (sx - view.w / 2) / view.scale + view.cx, y: (sy - view.h / 2) / view.scale + view.cy };
}

canvas.addEventListener("pointerdown", (e) => {
  if (pointerId !== -1) return;
  const p = toWorld(e.clientX, e.clientY);
  const reach = e.pointerType === "touch" ? 46 : 26;
  // She always wins: a finger on her grabs her, even with a bubble underneath.
  const i = sim.pick(p.x, p.y, reach);
  if (i < 0) {
    // otherwise, a bubble: hold and drag to stretch it, quick tap to pop it
    const b = sim.bubbleUnder(p.x, p.y);
    if (!b) return;
    heldBubble = b;
    downAt = performance.now();
    downSX = e.clientX; downSY = e.clientY;
    moved = 0;
    pointerId = e.pointerId;
    pointerSX = e.clientX; pointerSY = e.clientY;
    sim.hold(b);
    canvas.classList.add("grabbing");
    try { canvas.setPointerCapture(e.pointerId); } catch { /* fine */ }
    e.preventDefault();
    return;
  }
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
  if (heldBubble) moved = Math.max(moved, Math.hypot(pointerSX - downSX, pointerSY - downSY));
});
function drop(e: PointerEvent) {
  if (e.pointerId !== pointerId) return;
  pointerId = -1;
  canvas.classList.remove("grabbing");
  if (heldBubble) {
    const b = heldBubble;
    heldBubble = null;
    sim.letGo(b); // if it was stretched, it snaps back
    // a quick press and release without dragging is a tap
    if (e.type === "pointerup" && performance.now() - downAt < 280 && moved < 10 && !b.popped) {
      sim.tapPop(b);
      showPops();
    }
    return;
  }
  sim.release();
}
canvas.addEventListener("pointerup", drop);
canvas.addEventListener("pointercancel", drop);
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

document.getElementById("again")!.addEventListener("click", () => {
  heldBubble = null;
  pointerId = -1;
  sim = new Sim((Math.random() * 1e6) | 0);
  snapCamera();
  showPops();
  (window as any).__sim = sim;
});
showPops();

// ---- main loop ----

let last = performance.now();
function frame(now: number) {
  const dt = Math.min((now - last) / 1000, 1 / 10);
  last = now;

  // While held, the camera stays put so you can swing her around the screen;
  // once released it drifts back to follow her.
  if (heldBubble && !heldBubble.popped) {
    // stretch follows the finger's travel on screen, whatever the camera does
    sim.pullBubble(heldBubble, (pointerSX - downSX) / view.scale, (pointerSY - downSY) / view.scale);
  }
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
