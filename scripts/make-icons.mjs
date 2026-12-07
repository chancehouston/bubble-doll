// Draws the app icon (a doll-coloured dot resting on a bubble) straight to PNG, no dependencies.
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

function crc32(buf) {
  let c, crc = ~0;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return ~crc >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function icon(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const circles = [
    { x: 0.42, y: 0.64, r: 0.3, c: [201, 232, 226] },
    { x: 0.74, y: 0.36, r: 0.15, c: [214, 226, 244] },
    { x: 0.5, y: 0.25, r: 0.085, c: [31, 138, 143] },
    { x: 0.5, y: 0.25, r: 0.04, c: [242, 181, 58] },
  ];
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size, v = (y + 0.5) / size;
      let col = mix([201, 220, 244], [230, 220, 242], v);
      for (const k of circles) {
        const d = Math.hypot(u - k.x, v - k.y);
        const a = Math.min(1, Math.max(0, (k.r - d) * size));
        if (a <= 0) continue;
        const shade = 1 - 0.22 * Math.min(1, Math.hypot(u - (k.x - k.r * 0.35), v - (k.y - k.r * 0.4)) / (k.r * 1.4));
        const lit = k.c.map((c) => Math.min(255, c * shade + 255 * 0.12 * (1 - shade * shade)));
        col = mix(col, lit, a);
      }
      const o = row + 1 + x * 4;
      raw[o] = col[0]; raw[o + 1] = col[1]; raw[o + 2] = col[2]; raw[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]);
}
for (const s of [180, 192, 512]) writeFileSync(new URL(`../public/icon-${s}.png`, import.meta.url), icon(s));
