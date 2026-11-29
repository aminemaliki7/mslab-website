/**
 * Copies the barcode decoder used by the sale scanner (ADR-030) from node_modules to
 * public/vendor/zxing/, named after its version, so the back office loads it from its own origin
 * (the library would otherwise fetch it from a CDN, which the CSP does not allow).
 * Runs before `next dev` and `next build` (predev / prebuild). The output is git-ignored.
 */
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

// zxing-wasm does not export its package.json, so it is read from the installed folder.
const pkgDir = join(process.cwd(), "node_modules", "zxing-wasm");
const { version } = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"));
const source = join(pkgDir, "dist", "reader", "zxing_reader.wasm");
const outDir = join(process.cwd(), "public", "vendor", "zxing");
const target = join(outDir, `zxing_reader-${version}.wasm`);

mkdirSync(outDir, { recursive: true });
for (const file of readdirSync(outDir)) {
  if (file.endsWith(".wasm") && join(outDir, file) !== target) rmSync(join(outDir, file));
}
copyFileSync(source, target);
console.log(`[scanner] decoder ready: public/vendor/zxing/zxing_reader-${version}.wasm`);
