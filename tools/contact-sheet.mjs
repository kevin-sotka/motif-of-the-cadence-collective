// Lay out sprites at 4x on one sheet for review.
//   node tools/contact-sheet.mjs art/zorath-contact-sheet.png                (Zorath's set)
//   node tools/contact-sheet.mjs art/cast-contact-sheet.png liora-walk-up ... (any sprites, by name)
import sharp from 'sharp';
const S = 4;
const [out, ...picked] = process.argv.slice(2);
const names = picked.length ? picked : ['zorath-sheet', 'zorath-side', 'zorath-walk-down', 'zorath-walk-up', 'zorath-walk-left', 'zorath-attack-down'];
const rows = [];
for (const n of names) {
  const p = `public/assets/sprites/${n}.png`; const m = await sharp(p).metadata();
  rows.push({ buf: await sharp(p).resize(m.width * S, m.height * S, { kernel: 'nearest' }).png().toBuffer(), w: m.width * S, h: m.height * S });
}
const pad = 8, W = Math.max(...rows.map((r) => r.w)) + pad * 2, H = rows.reduce((a, r) => a + r.h + pad, pad);
let y = pad; const comp = rows.map((r) => { const c = { input: r.buf, left: pad, top: y }; y += r.h + pad; return c; });
await sharp({ create: { width: W, height: H, channels: 4, background: '#3a3f46' } }).composite(comp).png().toFile(out);
