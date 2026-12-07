// Density vs depth: how far and how fast she gets, with pops and shivers on.
import { Sim, defaultTuning } from "../src/sim.ts";
const marks = [2000, 5000, 10000, 20000, 40000];
const times: number[][] = marks.map(() => []);
let longestArea = 0;
const runs = 8, secs = 600;
for (let seed = 1; seed <= runs; seed++) {
  const sim = new Sim(seed, defaultTuning);
  let next = 0, ax = 0, ay = 0, since = 0;
  for (let f = 0; f < 60 * secs; f++) {
    sim.step(1 / 60);
    const c = sim.center();
    while (next < marks.length && c.y >= marks[next]) { times[next].push(sim.time); next++; }
    if (Math.hypot(c.x - ax, c.y - ay) > 170) { ax = c.x; ay = c.y; since = sim.time; }
    longestArea = Math.max(longestArea, sim.time - since);
  }
}
const sim = new Sim(1, defaultTuning);
console.log("depth (body lengths) | chance per cell | runs reaching it in 10 min | median time | avg speed over the stretch before it (units/s)");
let prevT = 0, prevD = 0;
marks.forEach((m, i) => {
  const t = times[i].sort((a, b) => a - b);
  const med = t.length ? t[Math.floor(t.length / 2)] : NaN;
  console.log(`${String(Math.round(m / 175)).padStart(4)} | ${sim.chanceAt(m).toFixed(2)} | ${t.length}/${runs} | ${med.toFixed(0)} s | ${((m - prevD) / (med - prevT)).toFixed(0)}`);
  prevT = med; prevD = m;
});
console.log(`longest stay in one 170-unit area: ${longestArea.toFixed(0)} s (free-fall speed is about 220 units/s)`);
