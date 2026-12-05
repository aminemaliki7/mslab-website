/**
 * MSLAB Creators photos: src/assets/creators/*.webp, built from the owner's AI-generated set
 * (design/creators-photos/originals, about 300 × 330 px each, supplied 2026-12-05).
 *
 *   node scripts/build-creator-photos.mjs                 # crop + enlarge from the originals
 *   node scripts/build-creator-photos.mjs --crops <dir>   # also write the face-free crops as PNG
 *
 * Owner request 2026-12-05: no faces in the shop, and sharper pictures. Each photo of a person is
 * cut from just below the chin to the bottom, in the 4:5 shape of the product tiles, centred on the
 * print. The originals are tiny, so the result is enlarged:
 *  - if design/creators-photos/upscaled/<name>.png exists (the crop enlarged 4× with an AI
 *    upscaler), that file is used. The current files come from Real-ESRGAN (model
 *    realesrgan-x4plus, run locally on 2026-12-05 with the owner's OK):
 *      realesrgan-ncnn-vulkan -i <crops dir> -o design/creators-photos/upscaled -n realesrgan-x4plus -s 4 -f png
 *    where <crops dir> is what `--crops` writes;
 *  - otherwise the crop is cleaned and enlarged with ffmpeg (see `enlarge`): much better than the
 *    browser stretching a 174-px image, but it cannot invent detail the original does not have.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ORIGINALS = resolve(ROOT, "design/creators-photos/originals");
const UPSCALED = resolve(ROOT, "design/creators-photos/upscaled");
const OUT = resolve(ROOT, "src/assets/creators");

/** Output width of every picture: sharp on a phone tile and on the product page column. */
const WIDTH = 1000;

/** People: [file, y just below the chin, x of the print's centre] in original pixels. */
const PEOPLE = [
  ["mens-graphic-tee-01", 116, 155],
  ["mens-graphic-tee-02", 112, 135],
  ["mens-graphic-tee-04", 116, 150],
  ["mens-hoodie-03", 118, 150],
  ["mens-sweatshirt-05", 128, 150],
  ["womens-graphic-tee-01", 118, 150],
  ["womens-graphic-tee-02", 108, 135],
  ["womens-graphic-tee-04", 112, 150],
  ["womens-hoodie-03", 118, 145],
  ["womens-sweatshirt-05", 146, 200],
];
/** Objects: kept whole. */
const OBJECTS = ["folded-printed-apparel-05", "printed-cushion-03", "printed-mug-02", "printed-tote-bag-01", "printed-cap-04"];

const cropsArg = process.argv.indexOf("--crops");
const cropsDir = cropsArg > 0 ? resolve(process.argv[cropsArg + 1]) : null;
if (cropsDir) mkdirSync(cropsDir, { recursive: true });

async function crop(name, chinY, centreX) {
  const src = resolve(ORIGINALS, `${name}.webp`);
  const { width = 0, height = 0 } = await sharp(src).metadata();
  if (chinY === undefined) return sharp(src).png().toBuffer();
  const h = height - chinY;
  const w = Math.min(width, Math.round(h * 0.8));
  const left = Math.max(0, Math.min(width - w, Math.round(centreX - w / 2)));
  return sharp(src).extract({ left, top: chinY, width: w, height: h }).png().toBuffer();
}

/**
 * Enlarges a crop without AI: ffmpeg removes the WebP compression blocks (non-local means), then
 * enlarges in two Lanczos steps with contrast-adaptive sharpening after each, so print edges stay
 * crisp without halos. Falls back to a single sharp Lanczos + unsharp when ffmpeg is missing.
 */
function enlarge(png, width) {
  const dir = mkdtempSync(join(tmpdir(), "mslab-photo-"));
  try {
    const input = join(dir, "in.png");
    const output = join(dir, "out.png");
    writeFileSync(input, png);
    const vf = `nlmeans=s=2:p=5:r=11,scale=iw*2:ih*2:flags=lanczos,cas=strength=0.6,scale=${width}:-2:flags=lanczos,cas=strength=0.75`;
    const run = spawnSync("ffmpeg", ["-loglevel", "error", "-y", "-i", input, "-vf", vf, output]);
    if (run.status !== 0) return null;
    return readFileSync(output);
  } catch {
    return null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function build(name, chinY, centreX) {
  const cropped = await crop(name, chinY, centreX);
  if (cropsDir) await sharp(cropped).toFile(resolve(cropsDir, `${name}.png`));
  const ai = resolve(UPSCALED, `${name}.png`);
  let img;
  let method;
  if (existsSync(ai)) {
    img = sharp(ai).resize({ width: WIDTH, kernel: "lanczos3" });
    method = "AI upscale";
  } else {
    const enlarged = enlarge(cropped, WIDTH);
    img = enlarged
      ? sharp(enlarged)
      : sharp(cropped).resize({ width: WIDTH, kernel: "lanczos3" }).sharpen({ sigma: 1.1, m1: 0.6, m2: 2.4 });
    method = enlarged ? "ffmpeg" : "Lanczos";
  }
  const info = await img.webp({ quality: 88, effort: 6 }).toFile(resolve(OUT, `${name}.webp`));
  console.log(`${name}.webp ${info.width}×${info.height} (${method})`);
}

for (const [name, chinY, centreX] of PEOPLE) await build(name, chinY, centreX);
for (const name of OBJECTS) await build(name);
