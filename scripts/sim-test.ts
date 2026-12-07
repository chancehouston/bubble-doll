// Headless tuning run: drop her through several bubble fields and report
// how she falls, bounces, and whether/when she gets caught.
import { Sim, defaultTuning, P } from "../src/sim.ts";

const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const dt = 1 / 60;
const rows: string[] = [];
let caughtCount = 0;

for (const seed of seeds) {
  const sim = new Sim(seed, defaultTuning);
  let lastX = 0, lastY = 0;
  let still = 0, caughtAt = -1, maxSpeed = 0, maxStretch = 0, bad = false;
  let firstHitSpeed = 0, reboundUp = 0, hit = false;
  for (let f = 0; f < 60 * 180; f++) {
    sim.step(dt);
    const sp = sim.speed();
    if (!Number.isFinite(sp)) { bad = true; break; }
    maxSpeed = Math.max(maxSpeed, sp);
    const cv = sim.vy[P.pelvis];
    if (!hit && f > 5 && cv < sim.vy[P.pelvis] - 1) hit = true;
    if (!hit) firstHitSpeed = Math.max(firstHitSpeed, cv);
    reboundUp = Math.min(reboundUp, cv);
    for (const l of sim.links) {
      if (l.radius <= 0) continue;
      const d = Math.hypot(sim.x[l.b] - sim.x[l.a], sim.y[l.b] - sim.y[l.a]);
      maxStretch = Math.max(maxStretch, d / l.len - 1);
    }
    if (f % 60 === 0) { const c = sim.center(); const moved = Math.hypot(c.x - lastX, c.y - lastY); lastX = c.x; lastY = c.y; still = moved < 1.5 ? still + 1 : 0; }
    if (still > 4) { caughtAt = sim.time - 4; break; }
  }
  if (caughtAt >= 0) caughtCount++;
  const c = sim.center();
  rows.push(
    `seed ${String(seed).padStart(2)}: ${bad ? "NaN!" : caughtAt >= 0 ? `caught at ${caughtAt.toFixed(0)}s` : "never caught (180s)"}` +
    `  depth ${(c.y / 175).toFixed(0)} body-lengths  maxSpeed ${maxSpeed.toFixed(0)}  upward rebound ${(-reboundUp).toFixed(0)}  maxStretch ${(maxStretch * 100).toFixed(0)}%`,
  );
}
console.log(rows.join("\n"));
console.log(`caught in ${caughtCount}/${seeds.length} runs`);

// Hang test: hold her by one hand and see how far the gel stretches at rest.
{
  const sim = new Sim(99, { ...defaultTuning, bubbleChance: 0 });
  sim.grab(P.handL, sim.x[P.handL], sim.y[P.handL]);
  for (let f = 0; f < 60 * 8; f++) sim.step(dt);
  const arm = Math.hypot(sim.x[P.elbowL] - sim.x[P.handL], sim.y[P.elbowL] - sim.y[P.handL]) / 32 - 1;
  const span = sim.y[P.footL] - sim.y[P.handL];
  console.log(`hang by hand: forearm stretch ${(arm * 100).toFixed(1)}%  hand-to-foot drop ${span.toFixed(0)} units  residual speed ${sim.speed().toFixed(1)}`);
  // yank sideways fast
  let peak = 0;
  for (let f = 0; f < 30; f++) {
    sim.moveGrab(sim.x[P.handL] + 40, sim.y[P.handL]);
    sim.step(dt);
    peak = Math.max(peak, Math.hypot(sim.x[P.elbowL] - sim.x[P.handL], sim.y[P.elbowL] - sim.y[P.handL]) / 32 - 1);
  }
  console.log(`yank at 2400 u/s: peak forearm stretch ${(peak * 100).toFixed(0)}%  finite ${Number.isFinite(sim.speed())}`);
}
