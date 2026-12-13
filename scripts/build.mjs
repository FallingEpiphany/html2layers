import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";

const output = resolve("dist");
const info = JSON.parse(await readFile("package.json", "utf8"));
const assets = { ".py": "text", ".md": "text", ".txt": "text" };
const constants = { __HTML2LAYERS_VERSION__: JSON.stringify(info.version) };
if (dirname(output) !== process.cwd())
  throw new Error("Build output must be the repository's dist directory.");
await rm(output, { recursive: true, force: true });
await mkdir("dist", { recursive: true });
await build({
  entryPoints: ["src/browser.ts"],
  outfile: "dist/browser.global.js",
  bundle: true,
  loader: assets,
  define: constants,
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
  loader: assets,
  define: constants,
  format: "esm",
  target: "es2022",
  platform: "browser",
});
await build({
  entryPoints: ["src/browser.ts"],
  outfile: "dist/browser.cjs",
  bundle: true,
  loader: assets,
  define: constants,
  format: "cjs",
  target: "es2022",
  platform: "browser",
});
await build({
  entryPoints: ["src/node.ts", "src/blender.ts"],
  outdir: "dist",
  bundle: true,
  loader: assets,
  define: constants,
  packages: "external",
  format: "esm",
  target: "node22",
  platform: "node",
});
await build({
  entryPoints: ["src/node.ts", "src/blender.ts"],
  outdir: "dist",
  outExtension: { ".js": ".cjs" },
  bundle: true,
  loader: assets,
  packages: "external",
  format: "cjs",
  target: "node22",
  platform: "node",
  define: { ...constants, "import.meta.url": "__html2layersModuleURL" },
  banner: {
    js: 'const __html2layersModuleURL = require("node:url").pathToFileURL(__filename).href;',
  },
});
execFileSync(process.execPath, ["node_modules/typescript/bin/tsc", "--emitDeclarationOnly"], {
  stdio: "inherit",
});
for (const name of await readdir(output)) {
  if (!name.endsWith(".d.ts")) continue;
  const source = await readFile(resolve(output, name), "utf8");
  await writeFile(
    resolve(output, name.replace(/\.d\.ts$/, ".d.cts")),
    source.replaceAll(/(from\s+"\.\/[^"\n]+)\.js"/g, '$1.cjs"'),
  );
}
