#!/usr/bin/env node
/**
 * Refreshes the vendored copy of @ojapredict/sdk in lib/sdk/.
 *
 *   pnpm vendor:sdk /path/to/monorepo/packages/sdk
 *   SDK_DIR=/path/to/monorepo/packages/sdk pnpm vendor:sdk
 *
 * Files are copied as they are, with one mechanical change: relative import
 * specifiers lose their ".js" suffix ("./math.js" becomes "./math") so the
 * Next.js bundler resolves the TypeScript sources directly.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const sdkDir = process.argv[2] || process.env.SDK_DIR;
if (!sdkDir) {
  console.error("Usage: pnpm vendor:sdk <path to packages/sdk>");
  process.exit(1);
}

const srcDir = path.resolve(sdkDir, "src");
const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "lib", "sdk");

const pkg = JSON.parse(await readFile(path.resolve(sdkDir, "package.json"), "utf8"));
const files = (await readdir(srcDir)).filter((f) => f.endsWith(".ts")).sort();
if (!files.includes("index.ts")) {
  console.error(`No index.ts in ${srcDir}. Is this the SDK package?`);
  process.exit(1);
}

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

const manifest = { package: pkg.name, version: pkg.version, files: {} };
for (const file of files) {
  const original = await readFile(path.join(srcDir, file), "utf8");
  const rewritten = original.replace(/(from\s+["'])(\.{1,2}\/[^"']+)\.js(["'])/g, "$1$2$3");
  await writeFile(path.join(outDir, file), rewritten);
  manifest.files[file] = createHash("sha256").update(original).digest("hex").slice(0, 16);
}
await writeFile(path.join(outDir, "vendored.json"), JSON.stringify(manifest, null, 2) + "\n");

console.log(`Vendored ${files.length} files from ${pkg.name}@${pkg.version} into lib/sdk/`);
