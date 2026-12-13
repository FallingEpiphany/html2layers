import { execFile } from "node:child_process";
import { mkdir, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { zipSync } from "fflate";
import { packageFiles } from "./browser.js";
import { saveCapture } from "./node.js";
import type { CaptureResult } from "./types.js";

export interface BlenderExportOptions {
  /** Installed executable or PATH command; no browser or Blender installation is performed. */
  blenderPath?: string;
  output?: string;
  view?: "front" | "isometric";
  pixelsPerUnit?: number;
  /** Presentation depth per DOM order, in Blender units. */
  layerGap?: number;
  /** Optional PNG preview path. */
  render?: string;
  transparent?: boolean;
  /** Choose whole layers or their optional native fragment crops. */
  representation?: "layers" | "fragments";
  typewriter?: boolean | { startFrame?: number; framesPerFragment?: number };
  idColors?: boolean;
  /** Mix ID tint over native RGB in [0,1], default 0.12. Alpha is unchanged. */
  idColorStrength?: number;
  overwrite?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
}
export interface BlenderExportResult {
  sceneFile: string;
  renderFile: string | null;
  layerCount: number;
  fragmentCount: number;
  rootObject: string;
  parents: Record<string, string | null>;
}

export function blenderScriptPath(): string {
  return fileURLToPath(new URL("../blender/import_layers.py", import.meta.url));
}

/** Optional delivery bundle. Capture itself remains independent of Blender. */
export async function saveBlenderBundle(result: CaptureResult, directory: string): Promise<string> {
  const output = await saveCapture(result, directory);
  const files = packageFiles(result, { blender: true });
  for (const name of ["import_blender.py", "BLENDER.md", "LICENSE.html2layers"])
    await writeFile(join(output, name), files[name]);
  await writeFile(join(output, "blender.zip"), zipSync(files, { level: 1 }));
  return output;
}

/** Explicit consumer operation: start installed Blender and export a self-contained scene. */
export async function exportBlender(
  input: string,
  options: BlenderExportOptions = {},
): Promise<BlenderExportResult> {
  const source = resolve(input);
  const directory = (await stat(source)).isDirectory() ? source : dirname(source);
  const output = resolve(options.output ?? join(directory, "scene.blend"));
  const args = [
    "--background",
    "--factory-startup",
    "--python-exit-code",
    "1",
    "--python",
    blenderScriptPath(),
    "--",
    source,
    "--output",
    output,
    "--view",
    options.view ?? "front",
    "--pixels-per-unit",
    String(options.pixelsPerUnit ?? 100),
    "--layer-gap",
    String(options.layerGap ?? 0.001),
  ];
  if (options.render) args.push("--render", resolve(options.render));
  if (options.transparent) args.push("--transparent");
  if (options.overwrite) args.push("--overwrite");
  if (options.representation) args.push("--representation", options.representation);
  if (options.idColors) args.push("--id-colors");
  if (options.idColorStrength !== undefined)
    args.push("--id-color-strength", String(options.idColorStrength));
  if (options.typewriter) {
    const timing = options.typewriter === true ? {} : options.typewriter;
    args.push(
      "--typewriter",
      "--start-frame",
      String(timing.startFrame ?? 1),
      "--frames-per-fragment",
      String(timing.framesPerFragment ?? 2),
    );
  }
  await mkdir(dirname(output), { recursive: true });
  try {
    const { stdout } = await promisify(execFile)(options.blenderPath ?? "blender", args, {
      encoding: "utf8",
      windowsHide: true,
      timeout: options.timeoutMs ?? 120000,
      signal: options.signal,
      maxBuffer: 8 * 1024 * 1024,
    });
    const line = stdout
      .split(/\r?\n/)
      .reverse()
      .find((value) => value.startsWith("HTML2LAYERS_RESULT "));
    if (!line) throw new Error("Blender did not return an export result.");
    return JSON.parse(line.slice("HTML2LAYERS_RESULT ".length)) as BlenderExportResult;
  } catch (error) {
    const failure = error as Error & { stderr?: string; stdout?: string };
    throw new Error(
      `Blender export failed: ${(failure.stderr || failure.stdout || failure.message).slice(-8192)}`,
      { cause: error },
    );
  }
}
