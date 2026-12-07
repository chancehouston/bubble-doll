// Long free fall with no bubbles: which hand and foot lead (hang lowest), and how her attitude changes.
import { Sim, defaultTuning, P } from "../src/sim.ts";
const sim = new Sim(4, { ...defaultTuning, bubbleChance: 0 });
const rows: string[] = [];
let handSwaps = 0, footSwaps = 0, lastHand = "", lastFoot = "", turned = 0, lastAng = 0;
for (let f = 0; f < 60 * 120; f++) {
  sim.step(1 / 60);
  if (f % 60 !== 59) continue;
  const hand = sim.y[P.handL] > sim.y[P.handR] ? "L" : "R";
  const foot = sim.y[P.footL] > sim.y[P.footR] ? "L" : "R";
  if (lastHand && hand !== lastHand) handSwaps++;
  if (lastFoot && foot !== lastFoot) footSwaps++;
  lastHand = hand; lastFoot = foot;
  const ang = Math.atan2(sim.x[P.head] - sim.x[P.pelvis], -(sim.y[P.head] - sim.y[P.pelvis])) * 180 / Math.PI; // 0 = head up
  let d = ang - lastAng; d -= 360 * Math.round(d / 360); turned += Math.abs(d); lastAng = ang;
  if (f % 300 === 299) rows.push(`${String((f + 1) / 60).padStart(3)}s  leading hand ${hand}  leading foot ${foot}  body tilt ${ang.toFixed(0).padStart(4)} deg`);
}
console.log(rows.join("\n"));
console.log(`in 120 s of free fall: leading hand swapped ${handSwaps} times, leading foot ${footSwaps} times, body turned through ${turned.toFixed(0)} degrees in total; finite ${Number.isFinite(sim.speed())}`);
