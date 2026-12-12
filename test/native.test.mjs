import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { PNG } from "pngjs";
import { saveCapture } from "../dist/node.js";

let browser, page;
const source = await readFile(new URL("../dist/browser.global.js", import.meta.url), "utf8");
before(async () => {
  browser = await chromium.launch({
    channel: process.env.HTML2LAYERS_BROWSER ?? "msedge",
    headless: true,
    args: ["--enable-blink-features=CanvasDrawElement"],
  });
  page = await browser.newPage({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 1 });
});
after(async () => {
  await browser?.close();
});
async function fixture(html) {
  await page.setContent(html);
  await page.evaluate(source);
  assert.equal(await page.evaluate(() => HTML2Layers.capabilities().native), true);
}
function pixel(url, x, y) {
  const p = PNG.sync.read(Buffer.from(url.split(",")[1], "base64"));
  return Array.from(p.data.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 4));
}

test("detached image keeps its ancestor's circular clipping, source DOM is unchanged", async () => {
  await fixture(
    `<style>body{margin:0;background:#123}#card{width:180px;height:100px;background:#123}.avatar{position:absolute;left:12px;top:12px;width:60px;height:60px;overflow:hidden;border-radius:50%;background:white}.avatar img{width:60px;height:60px}</style><div id="card"><div class="avatar"><img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='60'%3E%3Cpath fill='red' d='M0 0h60v60H0z'/%3E%3C/svg%3E"></div></div>`,
  );
  const before = await page.locator("#card").evaluate((e) => e.outerHTML);
  const result = await page.evaluate(() => HTML2Layers.capture("#card", { scale: 1, padding: 0 }));
  assert.equal(await page.locator("#card").evaluate((e) => e.outerHTML), before);
  const layer = result.manifest.layers.find((l) => l.tag === "img");
  assert.ok(layer.clips.length > 0);
  assert.equal(pixel(result.assets[layer.texture.file], 0, 0)[3], 0);
  assert.deepEqual(pixel(result.assets[layer.texture.file], 30, 30), [255, 0, 0, 255]);
  assert.ok(result.manifest.verification.changedPixelRatio < 0.02);
});

test("document-level SVG use is resolved and display:contents does not stop traversal", async () => {
  await fixture(
    `<svg style="display:none"><symbol id="icon" viewBox="0 0 20 20"><path fill="#00ff00" d="M0 0h20v20H0z"/></symbol></svg><div id="card" style="width:80px;height:80px"><div style="display:contents"><svg width="20" height="20" viewBox="0 0 20 20"><use href="#icon"/></svg></div></div>`,
  );
  const result = await page.evaluate(() => HTML2Layers.capture("#card", { scale: 1, padding: 0 }));
  const layer = result.manifest.layers.find((l) => l.tag === "svg");
  assert.ok(layer);
  assert.deepEqual(pixel(result.assets[layer.texture.file], 10, 10), [0, 255, 0, 255]);
});

test("group opacity is recorded without baking it into independent child pixels", async () => {
  await fixture(
    `<div id="card" style="width:120px;height:80px;background:white"><div id="group" style="opacity:.5;width:60px;height:60px"><button style="width:60px;height:60px;border:0;background:red"></button></div></div>`,
  );
  const result = await page.evaluate(() => HTML2Layers.capture("#card", { scale: 1, padding: 0 }));
  const group = result.manifest.layers.find((l) => l.effects.opacity === 0.5);
  const button = result.manifest.layers.find((l) => l.tag === "button");
  assert.ok(group);
  assert.equal(button.parentId, group.id);
  assert.deepEqual(pixel(result.assets[button.texture.file], 30, 30), [255, 0, 0, 255]);
  assert.ok(result.manifest.verification.changedPixelRatio < 0.02);
  const composite = await page.evaluate(() =>
    HTML2Layers.capture("#card", { mode: "composite", scale: 1, padding: 0 }),
  );
  assert.equal(
    composite.manifest.layers.some((l) => l.tag === "button"),
    false,
  );
  assert.equal(
    composite.manifest.layers.find((l) => l.effects.opacity === 0.5).effectTreatment,
    "baked",
  );
});

test("open shadow content is rendered by the native browser", async () => {
  await fixture(
    `<div id="card" style="width:100px;height:100px"><div id="host" style="width:40px;height:40px"></div></div>`,
  );
  await page.evaluate(() => {
    document.querySelector("#host").attachShadow({ mode: "open" }).innerHTML =
      '<div style="width:40px;height:40px;background:rgb(0,0,255)"></div>';
  });
  const result = await page.evaluate(() => HTML2Layers.capture("#card", { scale: 1, padding: 0 }));
  assert.deepEqual(pixel(result.assets["reference.png"], 20, 20), [0, 0, 255, 255]);
});

test("unsupported transforms fail without an engine switch and leave no temporary DOM", async () => {
  await fixture(
    `<div id="card" style="width:100px;height:100px;transform:perspective(100px) rotateY(20deg)"><button>Test</button></div>`,
  );
  const error = await page.evaluate(async () => {
    try {
      await HTML2Layers.capture("#card");
      return null;
    } catch (e) {
      return { code: e.code, hosts: document.querySelectorAll("[data-html2layers-host]").length };
    }
  });
  assert.equal(error.code, "UNSUPPORTED_TRANSFORM");
  assert.equal(error.hosts, 0);
});

test("cropping a tall DOM uses CSS source units rather than canvas grid units", async () => {
  await fixture(
    `<style>body{margin:0}#card{width:300px;height:6000px;background:white}button{position:absolute;left:30px;top:200px;width:120px;height:100px;background:rgb(255,0,0);border:0}</style><div id="card"><button></button></div>`,
  );
  const result = await page.evaluate(() =>
    HTML2Layers.capture("#card", {
      scale: 1,
      padding: 8,
      crop: { x: 0, y: 0, width: 300, height: 400 },
    }),
  );
  assert.deepEqual(pixel(result.assets["reference.png"], 80, 250), [255, 0, 0, 255]);
  assert.deepEqual(pixel(result.assets["reconstructed.png"], 80, 250), [255, 0, 0, 255]);
  const button = result.manifest.layers.find((l) => l.tag === "button");
  assert.deepEqual(pixel(result.assets[button.texture.file], 50, 50), [255, 0, 0, 255]);
});

test("native source outsets retain a selected component's shadow", async () => {
  await fixture(
    `<style>body{margin:0}#card{width:120px;height:80px;background:white}button{position:absolute;left:20px;top:20px;width:20px;height:20px;border:0;background:black;box-shadow:12px 0 0 rgb(0,255,0)}</style><div id="card"><button></button></div>`,
  );
  const result = await page.evaluate(() => HTML2Layers.capture("#card", { scale: 1, padding: 16 }));
  const layer = result.manifest.layers.find((l) => l.tag === "button");
  assert.deepEqual(pixel(result.assets[layer.texture.file], 42, 26), [0, 255, 0, 255]);
});

test("concurrent captures cannot create overlapping rendering copies", async () => {
  await fixture(`<div id="card" style="width:100px;height:100px;background:red"></div>`);
  const result = await page.evaluate(async () => {
    const r = await Promise.allSettled([
      HTML2Layers.capture("#card"),
      HTML2Layers.capture("#card"),
    ]);
    return {
      states: r.map((x) => x.status),
      code: r.find((x) => x.status === "rejected").reason.code,
      hosts: document.querySelectorAll("[data-html2layers-host]").length,
    };
  });
  assert.deepEqual(result.states, ["fulfilled", "rejected"]);
  assert.equal(result.code, "CAPTURE_IN_PROGRESS");
  assert.equal(result.hosts, 0);
});

test("save rejects page-controlled traversal paths before writing", async () => {
  const directory = await mkdtemp(join(tmpdir(), "html2layers-"));
  await assert.rejects(
    saveCapture(
      { manifest: {}, assets: { "../escape.png": "data:image/png;base64,AA==" } },
      directory,
    ),
    /Unexpected asset path/,
  );
});
