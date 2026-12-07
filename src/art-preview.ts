// Static pose sheet for checking the doll art. Open /art-preview.html
// Query: ?z=<scale> (default 2.5), ?p=<pose index> to show one pose only.
import { Sim, P } from "./sim.ts";
import { drawDoll } from "./render.ts";

type Pose = { name: string; pts?: Partial<Record<keyof typeof P, [number, number]>>; bubble?: [number, number, number] };

const poses: Pose[] = [
  { name: "a  start pose" },
  {
    name: "b  hanging by one knee",
    pts: {
      kneeL: [0, 0], pelvis: [6, 43], footL: [-20, 39], chest: [8, 83], neck: [9, 101], head: [10, 117],
      elbowL: [5, 133], handL: [2, 165], elbowR: [14, 132], handR: [18, 163],
      kneeR: [42, 68], footR: [60, 108], hair1: [10, 130], hair2: [11, 141], hair3: [11, 152],
    },
  },
  {
    name: "c  draped face-down",
    bubble: [0, 58, 45],
    pts: {
      pelvis: [0, 0], chest: [28, 28], neck: [38, 43], head: [42, 58.5],
      kneeL: [-30, 32], footL: [-40, 75], kneeR: [-26, 36], footR: [-33, 79.5],
      elbowL: [40, 75], handL: [41, 107], elbowR: [46, 74], handR: [52, 105],
      hair1: [44, 71], hair2: [45, 82], hair3: [45, 93],
    },
  },
  {
    name: "d  hanging by a hand",
    pts: {
      handL: [0, 0], elbowL: [2, 32], neck: [4, 64], head: [10, 49], chest: [4, 82], pelvis: [3, 122],
      kneeL: [0, 166], footL: [-3, 210], kneeR: [8, 165.5], footR: [10, 209.5],
      elbowR: [8, 96], handR: [10, 128], hair1: [1, 58], hair2: [-1, 69], hair3: [-2, 80],
    },
  },
  {
    name: "e  curled up",
    pts: {
      pelvis: [0, 0], chest: [22, -33], neck: [36, -44], head: [50, -37],
      kneeL: [43, -8], footL: [8, 18], kneeR: [41, -14], footR: [5, 12],
      elbowL: [24, -16], handL: [52, -2], elbowR: [30, -13], handR: [58, -28],
      hair1: [57, -26], hair2: [58, -15], hair3: [58, -4],
    },
  },
  {
    name: "f  leg stretched 12%",
    pts: {
      footR: [0, 0], kneeR: [0, 49.3], pelvis: [0, 98.6], kneeL: [30, 66], footL: [52, 104],
      chest: [0, 138.6], neck: [0, 156.6], head: [0, 172.6],
      elbowL: [-8, 187.5], handL: [-10, 219.5], elbowR: [9, 187.3], handR: [12, 219],
      hair1: [2, 185.5], hair2: [3, 196.5], hair3: [3, 207.5],
    },
  },
];

const q = new URLSearchParams(location.search);
const z = Number(q.get("z")) || 2.5;
const only = q.get("p");
const list = only === null ? poses : [poses[Number(only)]];
const single = list.length === 1;
const CW = single ? 150 : 230, CH = single ? 250 : 270, cols = single ? 1 : innerWidth < innerHeight ? 2 : 3, rows = Math.ceil(list.length / cols);

const canvas = document.getElementById("c") as HTMLCanvasElement;
const dpr = window.devicePixelRatio || 1;
canvas.width = cols * CW * z * dpr;
canvas.height = rows * CH * z * dpr;
canvas.style.width = "100vw";
const ctx = canvas.getContext("2d")!;
ctx.scale(dpr * z, dpr * z);
ctx.fillStyle = "#d6dcf3";
ctx.fillRect(0, 0, cols * CW, rows * CH);

list.forEach((pose, i) => {
  const sim = new Sim(1);
  if (pose.pts) for (const [k, v] of Object.entries(pose.pts)) { sim.x[P[k as keyof typeof P]] = v![0]; sim.y[P[k as keyof typeof P]] = v![1]; }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let j = 0; j < 15; j++) { x0 = Math.min(x0, sim.x[j]); x1 = Math.max(x1, sim.x[j]); y0 = Math.min(y0, sim.y[j]); y1 = Math.max(y1, sim.y[j]); }
  const ox = (i % cols) * CW + CW / 2 - (x0 + x1) / 2, oy = Math.floor(i / cols) * CH + CH / 2 + 6 - (y0 + y1) / 2;
  ctx.save();
  ctx.translate(ox, oy);
  if (pose.bubble) {
    ctx.fillStyle = "rgba(190,230,225,0.9)";
    ctx.beginPath(); ctx.arc(pose.bubble[0], pose.bubble[1], pose.bubble[2], 0, Math.PI * 2); ctx.fill();
  }
  drawDoll(ctx, sim);
  ctx.restore();
  ctx.fillStyle = "#556";
  ctx.font = "7px sans-serif";
  ctx.fillText(pose.name, (i % cols) * CW + 6, Math.floor(i / cols) * CH + 12);
});
