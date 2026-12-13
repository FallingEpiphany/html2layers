import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { zipSync } from "fflate";
import { packageFiles } from "./browser.js";
import type { CaptureResult } from "./types.js";
export type * from "./types.js";

/** A script transport may inject this bundle; this module controls no browser. */
export async function browserSource(): Promise<string> {
  return readFile(new URL("./browser.global.js", import.meta.url), "utf8");
}
/** Persist an already captured data package. No renderer or compositor is invoked. */
export async function saveCapture(result: CaptureResult, directory: string): Promise<string> {
  const files = packageFiles(result),
    output = resolve(directory);
  for (const [name, bytes] of Object.entries(files)) {
    const file = join(output, name);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, bytes);
  }
  await writeFile(join(output, "capture.zip"), zipSync(files, { level: 1 }));
  return output;
}
