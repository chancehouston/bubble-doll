// Yank her hard by the hips (or a knee) and measure how much the head and hair whip.
import { Sim, defaultTuning, P } from "../src/sim.ts";
const dt = 1 / 60;
for (const [name, part] of [["hips", P.pelvis], ["knee", P.kneeL]] as const) {
  const sim = new Sim(5, { ...defaultTuning, bubbleChance: 0 });
  sim.grab(part, sim.x[part], sim.y[part]);
  for (let f = 0; f < 180; f++) sim.step(dt); // hang until settled
  const gx = sim.x[part], gy = sim.y[part];
  let hairLen = 0, after = 0, headPeak = 0, hairPeak = 0, spineMax = 0, neckMax = 0, settle = 0;
  for (let f = 0; f < 240; f++) {
    const k = Math.min(1, (f + 1) / 6); // 320 units in 0.1 s = 3200 u/s
    sim.moveGrab(gx + 320 * k, gy - 120 * k);
    sim.step(dt);
    headPeak = Math.max(headPeak, Math.hypot(sim.vx[P.head], sim.vy[P.head]));
    hairPeak = Math.max(hairPeak, Math.hypot(sim.vx[P.hair3], sim.vy[P.hair3]));
    spineMax = Math.max(spineMax, Math.hypot(sim.x[P.head] - sim.x[P.pelvis], sim.y[P.head] - sim.y[P.pelvis]) / 74);
    neckMax = Math.max(neckMax, Math.hypot(sim.x[P.head] - sim.x[P.neck], sim.y[P.head] - sim.y[P.neck]) / 16);
    hairLen = Math.max(hairLen, Math.abs((Math.hypot(sim.x[P.hair1]-sim.x[P.head],sim.y[P.hair1]-sim.y[P.head]) + Math.hypot(sim.x[P.hair2]-sim.x[P.hair1],sim.y[P.hair2]-sim.y[P.hair1]) + Math.hypot(sim.x[P.hair3]-sim.x[P.hair2],sim.y[P.hair3]-sim.y[P.hair2])) / 35 - 1));
    if (f >= 6) after = Math.max(after, Math.hypot(sim.vx[P.head], sim.vy[P.head]));
    if (sim.speed() > 40) settle = (f + 1) / 60;
  }
  console.log(`${name}: head peak ${headPeak.toFixed(0)} u/s (hand moved at 3200)  hair tip peak ${hairPeak.toFixed(0)}  spine stretched to ${(spineMax * 100).toFixed(0)}%  neck to ${(neckMax * 100).toFixed(0)}%  hair length change ${(hairLen*100).toFixed(1)}%  head peak after hand stops ${after.toFixed(0)}  still swinging until ${settle.toFixed(1)}s`);
}
