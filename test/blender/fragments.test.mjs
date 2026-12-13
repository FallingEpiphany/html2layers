import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { saveBlenderBundle, exportBlender } from "../../dist/blender.js";

test("saved fragment objects retain parent IDs, packed native crops, SVG sources and constant typewriter actions", async () => {
  const folder = await mkdtemp(join(tmpdir(), "html2layers-fragment-blender-"));
  const browser = await chromium.launch({
    channel: process.env.HTML2LAYERS_BROWSER ?? "msedge",
    headless: true,
    args: ["--enable-blink-features=CanvasDrawElement"],
  });
  let result;
  try {
    const page = await browser.newPage();
    await page.setContent(
      '<div id="card" style="width:160px;font:20px Arial"><p style="margin:0">中A é</p><svg width="20" height="20" viewBox="0 0 20 20"><path fill="red" d="M0 0h20v20H0Z"/></svg></div>',
    );
    await page.evaluate(
      await readFile(new URL("../../dist/browser.global.js", import.meta.url), "utf8"),
    );
    result = await page.evaluate(() =>
      HTML2Layers.capture("#card", { fragments: { raster: true }, scale: 1 }),
    );
    await saveBlenderBundle(result, folder);
  } finally {
    await browser.close();
  }
  const output = join(folder, "typewriter.blend");
  const exported = await exportBlender(join(folder, "capture.zip"), {
    blenderPath: process.env.HTML2LAYERS_BLENDER ?? "blender",
    output,
    representation: "fragments",
    typewriter: { startFrame: 5, framesPerFragment: 3 },
    idColors: true,
  });
  const visible = result.manifest.fragments.items.filter((f) => f.rendered);
  assert.equal(exported.layerCount, result.manifest.layers.length);
  assert.equal(exported.fragmentCount, visible.length);
  const code = `import bpy,json
s=bpy.context.scene
items=[]
for obj in s.objects:
 if 'html2layers_fragment_json' not in obj: continue
 f=json.loads(obj['html2layers_fragment_json'])
 frame=obj['html2layers_reveal_frame']
 s.frame_set(frame-1); before=obj.hide_render
 s.frame_set(frame); after=obj.hide_render
 action=obj.animation_data.action
 curve=action.fcurve_ensure_for_datablock(obj,'hide_render')
 image=next(n.image for n in obj.data.materials[0].node_tree.nodes if n.type=='TEX_IMAGE')
 emission=next(n for n in obj.data.materials[0].node_tree.nodes if n.type=='EMISSION')
 tint=next(n for n in obj.data.materials[0].node_tree.nodes if n.type=='MIX_RGB')
 nativeColor=tint.inputs[1].links[0].from_node.type=='TEX_IMAGE'
 tintOutput=emission.inputs['Color'].links[0].from_node==tint
 items.append({'id':f['id'],'parent':obj.parent.get('html2layers_id'),'parentHidden':obj.parent.hide_render,'packed':bool(image.packed_file),'svg':'<svg' in obj['html2layers_svg_source'],'frame':frame,'before':before,'after':after,'paths':[curve.data_path],'interpolation':[k.interpolation for k in curve.keyframe_points],'tint':list(tint.inputs[2].default_value),'strength':tint.inputs[0].default_value,'nativeColor':nativeColor,'tintOutput':tintOutput})
print('FRAGMENT_REPORT '+json.dumps(items))`;
  const { stdout } = await promisify(execFile)(
    process.env.HTML2LAYERS_BLENDER ?? "blender",
    ["--background", output, "--python-exit-code", "1", "--python-expr", code],
    { windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
  );
  const line = stdout.split(/\r?\n/).find((l) => l.startsWith("FRAGMENT_REPORT "));
  assert.ok(line, stdout);
  const report = JSON.parse(line.slice("FRAGMENT_REPORT ".length));
  assert.equal(report.length, visible.length);
  for (const fragment of visible) {
    const obj = report.find((o) => o.id === fragment.id);
    assert.equal(obj.parent, fragment.parentId);
    assert.equal(obj.parentHidden, true);
    assert.equal(obj.packed, true);
    assert.equal(obj.svg, true);
    assert.equal(obj.frame, 5 + fragment.order * 3);
    assert.equal(obj.before, true);
    assert.equal(obj.after, false);
    assert.deepEqual(obj.paths, [fragment.animation.blender.visibilityPath]);
    assert.deepEqual(obj.interpolation, ["CONSTANT", "CONSTANT"]);
    assert.ok(Math.abs(obj.strength - 0.12) < 1e-6);
    assert.equal(obj.nativeColor, true);
    assert.equal(obj.tintOutput, true);
  }
  assert.equal(new Set(report.map((o) => JSON.stringify(o.tint))).size, visible.length);
});
