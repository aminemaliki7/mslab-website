/**
 * Studio placeholder photo for the tote bag: public/mockups/photos/tote.webp (1200 × 900, white).
 *
 *   node scripts/build-studio-tote.mjs
 *
 * Until 2026-12-05 the "tote" placeholder was a paper shopping bag. This cuts the owner's blank
 * canvas tote (design/catalogue-mockups/bases/tote-bag-blank.webp, supplied 2026-11-23) out of its
 * wall with the same hand-traced silhouette as the catalogue mockup (scripts/build-catalogue-
 * mockups.mjs, "custom-tote-bags") and centres it on white like the other Studio photos. It prints
 * the front panel's print area in photo coordinates, for PLACEHOLDERS.tote in
 * src/features/print-on-demand/placeholder-views.ts.
 */
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { applyMask, silhouetteMask } from "./catalogue-mockups/cutout.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = resolve(ROOT, "design/catalogue-mockups/bases/tote-bag-blank.webp");
const OUT = resolve(ROOT, "public/mockups/photos/tote.webp");
const W = 1200;
const H = 900;

// Same silhouette as the catalogue mockup: bag body, fabric rising to the hook with the straps, hook.
const POLYGONS = [
  [[206, 486], [628, 489], [626, 928], [604, 932], [222, 930], [205, 922]],
  [[395, 212], [440, 212], [470, 300], [510, 390], [552, 466], [560, 490], [318, 490], [330, 440], [355, 350], [380, 262]],
  [[354, 184], [476, 184], [476, 218], [354, 218]],
];
// Front panel below the hem (source pixels), inset from the side seams and the bottom fold.
const PANEL = { x: 262, y: 560, w: 310, h: 300 };
// Product crop in the source (silhouette bounds + room for the drop shadow) and its height on the page.
const CROP = { left: 190, top: 176, width: 470, height: 780 };
const TARGET_H = 820;

const { data, info } = await sharp(BASE).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const rgbPng = await sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toBuffer();
const rgba = applyMask(data, await silhouetteMask(rgbPng, { polygons: POLYGONS }));
const k = TARGET_H / CROP.height;
const width = Math.round(CROP.width * k);
const left = Math.round((W - width) / 2);
const top = Math.round((H - TARGET_H) / 2);
const product = await sharp(rgba, { raw: { width: info.width, height: info.height, channels: 4 } })
  .extract(CROP)
  .resize(width, TARGET_H)
  .png()
  .toBuffer();

await sharp({ create: { width: W, height: H, channels: 3, background: "#ffffff" } })
  .composite([{ input: product, left, top }])
  .webp({ quality: 86, effort: 6 })
  .toFile(OUT);

const area = {
  x: Math.round(left + (PANEL.x - CROP.left) * k),
  y: Math.round(top + (PANEL.y - CROP.top) * k),
  w: Math.round(PANEL.w * k),
  h: Math.round(PANEL.h * k),
};
console.log(`tote → public/mockups/photos/tote.webp  print area ${JSON.stringify(area)}`);
