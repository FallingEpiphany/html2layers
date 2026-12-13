import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

const git = (args, input) => execFileSync("git", args, { input, encoding: "utf8" }).trim();
const info = JSON.parse(await readFile("package.json", "utf8"));
if (git(["status", "--porcelain"]))
  throw new Error(
    "Commit and validate the release source before creating its immutable browser tag.",
  );
const sourceCommit = git(["rev-parse", "HEAD"]);
const repository = new URL(info.repository.url).pathname.slice(1).replace(/\.git$/, "");
const tag = `browser-v${info.version}`;
git(["check-ref-format", `refs/tags/${tag}`]);
const url = `https://cdn.jsdelivr.net/gh/${repository}@${tag}/browser.js`;
const files = {
  "browser.js": await readFile("dist/browser.js"),
  "browser.global.js": await readFile("dist/browser.global.js"),
  LICENSE: await readFile("LICENSE"),
  "THIRD_PARTY_NOTICES.md": await readFile("THIRD_PARTY_NOTICES.md"),
};
const hashes = Object.fromEntries(
  Object.entries(files).map(([name, bytes]) => [
    name,
    createHash("sha256").update(bytes).digest("hex"),
  ]),
);
files["manifest.json"] = Buffer.from(
  JSON.stringify({ version: info.version, sourceCommit, files: hashes }, null, 2) + "\n",
);
files["README.md"] = Buffer.from(
  `# html2layers browser distribution ${info.version}\n\n` +
    `Source: https://github.com/${repository}/tree/${sourceCommit}\n\n` +
    `Browser module: ${url}\n\n` +
    "This tag contains generated browser bundles and license notices. It does not change the main source tree.\n",
);
const entries = Object.entries(files)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([name, bytes]) => `100644 blob ${git(["hash-object", "-w", "--stdin"], bytes)}\t${name}\n`)
  .join("");
const tree = git(["mktree"], entries);
let commit;
try {
  commit = git(["rev-parse", `refs/tags/${tag}`]);
  if (git(["rev-parse", `${commit}^{tree}`]) !== tree)
    throw new Error(`Immutable tag ${tag} already contains a different build; bump the version.`);
} catch (error) {
  if (error.status !== 128) throw error;
  commit = git([
    "commit-tree",
    tree,
    "-p",
    sourceCommit,
    "-m",
    `build: browser distribution ${info.version}`,
  ]);
  git(["tag", tag, commit]);
}
const push = process.argv.includes("--push");
if (push) git(["push", "origin", `refs/tags/${tag}`]);
console.log(JSON.stringify({ tag, commit, sourceCommit, pushed: push, url, hashes }, null, 2));
