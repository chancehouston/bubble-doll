// Bumpers and pops: does a bumper actually throw her, and does being caught end in a pop?
import { Sim, defaultTuning } from "../src/sim.ts";
const dt = 1 / 60;
let peakHead = 0, longestArea = 0, sync = 0, shaken = 0, fires = 0, kickSum = 0, pops = 0, popTimes: number[] = [], longestStill = 0, bad = false;
for (let seed = 1; seed <= 10; seed++) {
  const sim = new Sim(seed, defaultTuning);
  let ax = 0, ay = 0, areaSince = 0, surgeStart = -99, v0x = 0, v0y = 0, hvx = 0, hvy = 0, headJolt = 0;
  let prevFlash = new Map<string, number>(), stillSince = 0, lx = 0, ly = 0, seenPops = 0;
  for (let f = 0; f < 60 * 150; f++) {
    const before = sim.center();
    const vyBefore = sim.vy[3], vxBefore = sim.vx[3];
    sim.step(dt);
    if (!Number.isFinite(sim.speed())) { bad = true; break; }
    for (const b of sim.near) if (b.bumper) {
      if (b.surge >= 0 && (prevFlash.get(b.key) ?? -1) < 0) { fires++; surgeStart = f; v0x = vxBefore; v0y = vyBefore; }
      prevFlash.set(b.key, b.surge);
    }
    if (f === surgeStart + 18) { kickSum += Math.hypot(sim.vx[3] - v0x, sim.vy[3] - v0y); peakHead = Math.max(peakHead, headJolt); headJolt = 0; }
    if (f >= surgeStart && f < surgeStart + 18) headJolt = Math.max(headJolt, Math.hypot(sim.vx[0] - hvx, sim.vy[0] - hvy));
    hvx = sim.vx[0]; hvy = sim.vy[0];
    if (sim.pops.length && sim.pops[sim.pops.length - 1].age <= dt * 1.5) { pops++; popTimes.push(Math.round(sim.time - stillSince)); }
    const c = sim.center();
    if (Math.hypot(c.x - ax, c.y - ay) > 170) { ax = c.x; ay = c.y; areaSince = sim.time; }
    longestArea = Math.max(longestArea, sim.time - areaSince);
    if (sim.caughtFor > 1 && sim.near.filter((b) => b.shT >= 0 && Math.hypot(b.x - c.x, b.y - c.y) < b.r + 110).length > 1) sync++;
    if (Math.hypot(c.x - lx, c.y - ly) > 30) { if (sim.time - stillSince > 4 && !(sim.pops.length && sim.pops[sim.pops.length - 1].age < 1)) shaken++; lx = c.x; ly = c.y; stillSince = sim.time; }
    longestStill = Math.max(longestStill, sim.time - stillSince);
  }
}
console.log(`finite: ${!bad}`);
console.log(`bumper fires: ${fires} over 10 runs of 150 s; average change in hip velocity 0.3 s after a surge starts ${(kickSum / Math.max(1, fires)).toFixed(0)} u/s; biggest single-frame jolt to the head during any surge ${peakHead.toFixed(0)} u/s`);
console.log(`pops: ${pops}; seconds still before each pop: ${popTimes.join(" ")}`);
console.log(`catches (still 4 s or more) that ended WITHOUT a pop, i.e. shaken loose: ${shaken}`);
console.log(`longest she ever stayed inside one 170-unit area (still or bouncing): ${longestArea.toFixed(0)} s`);
console.log(`frames with two bubbles near her shivering at once while caught: ${sync}`);
console.log(`longest she ever lay still: ${longestStill.toFixed(0)} s`);
