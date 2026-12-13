import { spawnSync } from "node:child_process";
const check = process.argv.includes("--check");
for (const [command, args] of [
  [
    process.execPath,
    [
      "node_modules/prettier/bin/prettier.cjs",
      check ? "--check" : "--write",
      "**/*.{ts,mjs,json,md,html,yml,yaml}",
    ],
  ],
  ["python", ["-m", "black", ...(check ? ["--check"] : []), "legacy"]],
]) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
