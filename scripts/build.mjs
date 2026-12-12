import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { resolve, dirname } from "node:path";

const output = resolve("dist");
if (dirname(output) !== process.cwd())
  throw new Error("Build output must be the repository's dist directory.");
await rm(output, { recursive: true, force: true });
await mkdir("dist", { recursive: true });
await build({
  entryPoints: ["src/browser.ts"],
  outfile: "dist/browser.global.js",
  bundle: true,
  format: "iife",
  globalName: "HTML2Layers",
  footer: { js: "globalThis.HTML2Layers = HTML2Layers;" },
  target: "es2022",
  platform: "browser",
});
await build({
  entryPoints: ["src/browser.ts"],
  outfile: "dist/browser.js",
  bundle: true,
  format: "esm",
  target: "es2022",
  platform: "browser",
});
await build({
  entryPoints: ["src/node.ts"],
  outdir: "dist",
  bundle: true,
  packages: "external",
  format: "esm",
  target: "node22",
  platform: "node",
});
execFileSync(process.execPath, ["node_modules/typescript/bin/tsc", "--emitDeclarationOnly"], {
  stdio: "inherit",
});
