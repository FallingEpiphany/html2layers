import { test, before } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, writeFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { unzipSync } from "fflate";
import { exportBlender, saveBlenderBundle, blenderScriptPath } from "../../dist/blender.js";

const run = promisify(execFile);
const binary = process.env.HTML2LAYERS_BLENDER ?? "blender";
const folder = await mkdtemp(join(tmpdir(), "html2layers-hierarchy-"));
const inspect = fileURLToPath(new URL("./inspect_scene.py", import.meta.url));
let result, ids;
before(async () => {
  const browser = await chromium.launch({
    channel: process.env.HTML2LAYERS_BROWSER ?? "msedge",
    headless: true,
    args: ["--enable-blink-features=CanvasDrawElement"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 500, height: 400 },
      deviceScaleFactor: 1,
    });
    await page.setContent(
      '<style>body{margin:0}</style><div style="transform:scale(1.2);transform-origin:0 0"><div id="card" style="position:relative;width:200px;height:160px"><div id="group" style="position:absolute;left:20px;top:15px;width:80px;height:60px;transform:rotate(30deg) skewX(10deg);transform-origin:top left"><div id="leaf" style="position:absolute;left:10px;top:8px;width:24px;height:18px;background:lime;opacity:.5"></div></div></div></div>',
    );
    await page.evaluate(
      await readFile(new URL("../../dist/browser.global.js", import.meta.url), "utf8"),
    );
    result = await page.evaluate(() =>
      HTML2Layers.capture("#card", {
        scale: 1,
        padding: 4,
        layers: [
          { selector: ":scope", name: "card" },
          { selector: "#group", name: "group" },
          { selector: "#leaf", name: "leaf" },
        ],
      }),
    );
    ids = Object.fromEntries(result.manifest.layers.map((l) => [l.name, l.id]));
    result.manifest.layers.reverse(); // Input order must not determine parenting.
    await saveBlenderBundle(result, folder);
  } finally {
    await browser.close();
  }
});

async function inspectExport(scene, name) {
  const out = join(folder, name + "-inspect.json");
  await run(
    binary,
    [
      "--background",
      scene,
      "--python-exit-code",
      "1",
      "--python",
      inspect,
      "--",
      out,
      blenderScriptPath(),
      join(folder, "layers.json"),
    ],
    { windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
  );
  return JSON.parse(await readFile(out, "utf8"));
}

test("reopened scene preserves three-level parenting, affine placement and packed native alpha", async () => {
  const output = join(folder, "hierarchy.blend");
  const exported = await exportBlender(folder, { blenderPath: binary, output, view: "isometric" });
  assert.equal(exported.layerCount, 3);
  assert.deepEqual(exported.parents, {
    [ids.leaf]: ids.group,
    [ids.group]: ids.card,
    [ids.card]: null,
  });
  const report = await inspectExport(output, "hierarchy");
  assert.equal(report.scenes.length, 1);
  assert.equal(report.activeScene, report.scenes[0]);
  assert.equal(report.camera, "ORTHO");
  assert.equal(report.device, "CPU");
  assert.deepEqual(report.manifest, result.manifest);
  for (const l of result.manifest.layers) {
    const obj = report.objects[l.id];
    assert.equal(obj.parent, l.parentId);
    assert.equal(obj.packed, true);
    assert.equal(obj.alphaDirect, true);
    assert.deepEqual(obj.metadata, l);
  }
  const m = report.objects[ids.group].matrix;
  const cos = Math.cos(Math.PI / 6),
    sin = Math.sin(Math.PI / 6),
    skew = Math.tan(Math.PI / 18);
  assert.ok(Math.abs(m[0][0] - 1.2 * cos) < 1e-4);
  assert.ok(Math.abs(m[0][1] + 1.2 * (cos * skew - sin)) < 1e-4);
  assert.ok(Math.abs(m[1][0] + 1.2 * sin) < 1e-4);
  assert.ok(Math.abs(m[1][1] - 1.2 * (sin * skew + cos)) < 1e-4);
  const leaf = report.objects[ids.leaf].matrix;
  for (let r = 0; r < 2; r++)
    for (let c = 0; c < 2; c++) assert.ok(Math.abs(leaf[r][c] - m[r][c]) < 1e-4);
  assert.equal(report.rejectedInvalidInputs.length, 6);
  await assert.rejects(
    exportBlender(folder, { blenderPath: binary, output }),
    /Refusing to overwrite/,
  );
});

test("ZIP input stays self-contained after temporary extraction is removed", async () => {
  const output = join(folder, "from-zip.blend");
  await exportBlender(join(folder, "capture.zip"), { blenderPath: binary, output });
  const report = await inspectExport(output, "zip");
  assert.equal(Object.values(report.objects).filter((o) => o.packed).length, 3);
  const zip = unzipSync(await readFile(join(folder, "blender.zip")));
  assert.ok(zip["import_blender.py"]);
  assert.ok(zip["LICENSE.html2layers"]);
  assert.equal(Object.keys(zip).length, 7);
});

test("delivered importer defaults to its adjacent manifest", async () => {
  const output = join(folder, "from-delivered-script.blend");
  await run(
    binary,
    [
      "--background",
      "--factory-startup",
      "--python-exit-code",
      "1",
      "--python",
      join(folder, "import_blender.py"),
      "--",
      "--output",
      output,
    ],
    { windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
  );
  const report = await inspectExport(output, "delivered");
  assert.equal(report.objects[ids.leaf].parent, ids.group);
});
