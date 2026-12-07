// Checks joints stay inside their anatomical range (with a small soft-stop
// allowance) during falls through bubbles and hard yanks by different parts.
import { Sim, defaultTuning, P } from "../src/sim.ts";
const dt = 1 / 60, TAU = Math.PI * 2;
let worst = new Map<string, number>();
let bad = 0, total = 0;
const over = (sim: Sim) => {
  for (const j of sim.joints) {
    const th = sim.jointAngle(j);
    let d = Infinity;
    for (let k = -1; k <= 1; k++) { const a = th + k * TAU; d = Math.min(d, a < j.lo ? j.lo - a : a > j.hi ? a - j.hi : 0); }
    worst.set(j.name, Math.max(worst.get(j.name) ?? 0, d));
    total++; if (d > 0.17) bad++;
  }
};
let frames = 0;
for (let seed = 1; seed <= 8; seed++) {
  const sim = new Sim(seed, defaultTuning);
  for (let f = 0; f < 60 * 30; f++) { sim.step(dt); if (f > 20) over(sim); frames++; }
  if (seed === 8) { report('falling through bubbles'); }
}
for (let seed = 1; seed <= 8; seed++) {
  const sim = new Sim(seed, { ...defaultTuning });
  for (let f = 0; f < 120; f++) sim.step(dt);
  // shake her around by a different part each run
  const part = [P.pelvis, P.kneeL, P.handR, P.footR, P.head, P.elbowL, P.chest, P.handL][seed - 1];
  const gx = sim.x[part], gy = sim.y[part];
  sim.grab(part, gx, gy);
  for (let f = 0; f < 60 * 6; f++) {
    sim.moveGrab(gx + 220 * Math.sin(f * 0.16), gy + 160 * (Math.sin(f * 0.11 + 1) - Math.sin(1))); // up to ~2100 u/s
    sim.step(dt); over(sim); frames++;
  }
  sim.release();
  for (let f = 0; f < 120; f++) { sim.step(dt); over(sim); frames++; }
}
report('being shaken hard');
function report(what: string) {
  console.log(`${what}: ${(100 * bad / total).toFixed(2)}% of joint-frames more than 10 degrees past a limit. Worst overshoot (degrees):`);
  console.log('  ' + [...worst].map(([n, d]) => `${n} ${(d * 180 / Math.PI).toFixed(0)}`).join("  "));
  worst = new Map(); bad = 0; total = 0;
}
