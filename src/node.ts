import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, join, dirname } from "node:path";
import type { CaptureResult } from "./types.js";
import { previewHTML, archive } from "./browser.js";
export type * from "./types.js";

/** Source text for injection by any browser automation tool. Performs no browser control. */
export async function browserSource(): Promise<string> {
  return readFile(new URL("./browser.global.js", import.meta.url), "utf8");
}

/** Save a result already captured inside the browser. No browser dependency. */
export async function saveCapture(result: CaptureResult, directory: string): Promise<string> {
  const output = resolve(directory);
  for (const [name, url] of Object.entries(result.assets)) {
    if (!/^(?:layers\/layer-\d+\.png|reference\.png|reconstructed\.png|composite\.png)$/.test(name))
      throw new Error(`Unexpected asset path: ${name}`);
    if (!url.startsWith("data:image/png;base64,"))
      throw new Error(`Asset is not a PNG data URL: ${name}`);
  }
  await mkdir(output, { recursive: true });
  for (const [name, url] of Object.entries(result.assets)) {
    const file = join(output, name);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
  }
  await writeFile(join(output, "scene.json"), JSON.stringify(result.manifest, null, 2) + "\n");
  await writeFile(join(output, "preview.html"), previewHTML(result));
  await writeFile(join(output, "capture.zip"), archive(result));
  return output;
}
