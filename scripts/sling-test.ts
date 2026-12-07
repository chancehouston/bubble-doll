// Rubber-band bubbles: catch her, pull the bubble under her down and away, let go, see how she is flung.
import { Sim, defaultTuning } from "../src/sim.ts";
const dt = 1 / 60;
let tried = 0;
for (let seed = 1; seed <= 30 && tried < 6; seed++) {
  const sim = new Sim(seed, { ...defaultTuning, bubbleChance: 0.3, bandChance: 0.4, popAfterMin: 999, popAfterMax: 999 });
  let f = 0;
  for (; f < 60 * 60 && sim.caughtFor < 3; f++) sim.step(dt);
  if (sim.caughtFor < 3) continue;
  const c = sim.center();
  // the bubble most directly beneath her
  const b = sim.near.filter((q) => q.y > c.y).sort((p, q) => Math.hypot(p.x - c.x, p.y - c.y) - p.r - (Math.hypot(q.x - c.x, q.y - c.y) - q.r))[0];
  if (!b) continue;
  tried++;
  sim.hold(b);
  for (let k = 0; k < 40; k++) { sim.pullBubble(b, 0, 400 * Math.min(1, k / 20)); sim.step(dt); }
  const pulledTo = b.pullY;
  sim.letGo(b);
  let peakUp = 0, peakPart = 0, peakBubble = 0, rise = 0; const y0 = sim.center().y; let bad = false;
  for (let k = 0; k < 120; k++) {
    sim.step(dt);
    if (!Number.isFinite(sim.speed())) { bad = true; break; }
    let vy = 0, m = 0; for (let i = 0; i < 12; i++) { vy += sim.vy[i] / sim.w[i]; m += 1 / sim.w[i]; }
    peakUp = Math.max(peakUp, -vy / m); peakPart = Math.max(peakPart, sim.speed());
    peakBubble = Math.max(peakBubble, Math.hypot(b.pullVX, b.pullVY)); rise = Math.max(rise, y0 - sim.center().y);
  }
  console.log(`r=${b.r.toFixed(0)}: pulled ${pulledTo.toFixed(0)} units; bubble snapped back at up to ${peakBubble.toFixed(0)} u/s; she left at up to ${peakUp.toFixed(0)} u/s upward (fastest part ${peakPart.toFixed(0)}), rose ${rise.toFixed(0)} units (${(rise / 175).toFixed(1)} body lengths)${bad ? "  NaN!" : ""}`);
}
// taps
const s2 = new Sim(2, defaultTuning);
for (let f = 0; f < 600; f++) s2.step(dt);
const list = s2.bubblesIn(-2000, s2.center().y - 200, 2000, s2.center().y + 3000);
const res = list.slice(0, 5).map((b) => s2.tapPop(b));
console.log(`five taps in one round popped: ${res.join(" ")}; pops left ${s2.popsLeft}`);
