import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { PNG } from "pngjs";
import { unzipSync } from "fflate";
import { saveCapture } from "../dist/node.js";

const source = await readFile(new URL("../dist/browser.global.js", import.meta.url), "utf8");
let browser, page;
before(async () => {
  browser = await chromium.launch({
    channel: process.env.HTML2LAYERS_BROWSER ?? "msedge",
    headless: true,
    args: ["--enable-blink-features=CanvasDrawElement"],
  });
  page = await browser.newPage({ deviceScaleFactor: 1 });
});
after(async () => browser?.close());
async function fixture(html) {
  await page.setContent(
    `<style>body{margin:0;font:20px Arial}#card{width:180px}svg{width:20px;height:20px}</style>${html}`,
  );
  await page.evaluate(source);
}

test("parallel vector flow keeps Unicode graphemes, inline icons and external SVG definitions in logical order", async () => {
  await fixture(
    `<svg style="position:absolute;width:0;height:0"><defs><path id="badge-shape" d="M0 0H20V20H0Z" fill="currentColor"/></defs></svg><div id="card"><span id="copy">A👩‍💻é 中</span><svg id="badge" viewBox="0 0 20 20" style="color:rgb(30,90,200)"><use href="#badge-shape"/></svg><span>后</span><span style="display:none">隐藏</span></div>`,
  );
  const report = await page.evaluate(async () => {
    const root = document.querySelector("#card"),
      before = root.outerHTML,
      parent = root.parentNode;
    const plain = await HTML2Layers.capture(root, { scale: 1 });
    const result = await HTML2Layers.capture(root, { scale: 1, fragments: true });
    const svgFragment = result.manifest.fragments.items.find((f) => f.kind === "svg");
    const xml = new DOMParser().parseFromString(
      decodeURIComponent(result.assets[svgFragment.vector.file].split(",").slice(1).join(",")),
      "image/svg+xml",
    );
    return {
      result,
      wholeAssetsUnchanged: plain.manifest.layers.every(
        (l) => plain.assets[l.texture.file] === result.assets[l.texture.file],
      ),
      restored: root.outerHTML === before && root.parentNode === parent,
      definition: !!xml.getElementById(xml.querySelector("use").getAttribute("href").slice(1)),
      reference: xml.querySelector("use").getAttribute("href"),
      invalidXml: !!xml.querySelector("parsererror"),
      zip: Array.from(HTML2Layers.archive(result)),
    };
  });
  const { manifest, assets } = report.result;
  assert.equal(report.wholeAssetsUnchanged, true);
  assert.equal(report.restored, true);
  assert.equal(report.definition, true);
  assert.match(report.reference, /^#fragment-\d+-\d+$/);
  assert.equal(report.invalidXml, false);
  assert.deepEqual(
    manifest.fragments.items.map((f) => (f.kind === "svg" ? "[icon]" : f.text)),
    ["A", "👩‍💻", "é", " ", "中", "[icon]", "后"],
  );
  for (const [i, f] of manifest.fragments.items.entries()) {
    assert.equal(f.order, i);
    assert.equal(f.animation.sequence, i);
    assert.equal(f.animation.blender.objectId, f.id);
    assert.ok(manifest.layers.some((l) => l.id === f.parentId));
    assert.equal(f.raster, null);
  }
  assert.equal(
    manifest.fragments.items[1].source.end - manifest.fragments.items[1].source.start,
    "👩‍💻".length,
  );
  assert.equal(manifest.fragments.items[3].rendered, false);
  assert.equal(
    Object.keys(assets).filter((n) => n.startsWith("fragments/") && n.endsWith(".png")).length,
    0,
  );
  const files = unzipSync(Uint8Array.from(report.zip));
  assert.equal(Object.keys(files).filter((n) => n.endsWith(".svg")).length, 6);
  const folder = await mkdtemp(join(tmpdir(), "html2layers-vectors-"));
  await saveCapture(report.result, folder);
  assert.match(
    await readFile(join(folder, manifest.fragments.items[0].vector.file), "utf8"),
    /<text/,
  );
});

test("optional fragment rasters crop native snapshots without changing whole layers", async () => {
  await fixture(
    `<div id="card"><p id="copy" style="margin:0;color:rgb(230,40,60)">字AB</p><svg viewBox="0 0 20 20"><path fill="#16a05a" d="M0 0H20V20H0Z"/></svg></div>`,
  );
  const r = await page.evaluate(async () => {
    document.body.style.transform = "matrix(1, 0, 0, 1, 11, 7)";
    const result = await HTML2Layers.capture("#card", {
      scale: 2,
      padding: 0,
      fragments: { raster: true },
    });
    const zip = HTML2Layers.archive(result, { blender: true });
    const missing = structuredClone(result);
    delete missing.assets[missing.manifest.fragments.items[0].vector.file];
    let rejected;
    try {
      HTML2Layers.archive(missing);
    } catch (error) {
      rejected = error.code;
    }
    return { result, zip: Array.from(zip), rejected };
  });
  assert.equal(r.rejected, "MISSING_ASSET");
  const files = unzipSync(Uint8Array.from(r.zip));
  assert.ok(files["import_blender.py"]);
  for (const f of r.result.manifest.fragments.items) {
    const png = PNG.sync.read(Buffer.from(files[f.raster.file]));
    assert.equal(png.width, f.raster.width);
    assert.equal(png.height, f.raster.height);
    assert.ok(
      png.data.some((v, i) => i % 4 === 3 && v > 0),
      f.id,
    );
    const owner = r.result.manifest.layers.find((l) => l.id === f.parentId);
    assert.equal(
      f.geometry.ownerLocalRect.x,
      f.geometry.viewportRect.x - owner.geometry.viewportRect.x,
    );
  }
});

test("wrapped lines and RTL keep logical order; unsupported fragment contexts fail explicitly and restore", async () => {
  await fixture(
    `<div id="card"><p style="width:45px;margin:0">AB CD EF</p><p dir="rtl">אבג</p></div>`,
  );
  const result = await page.evaluate(() => HTML2Layers.capture("#card", { fragments: true }));
  const text = result.manifest.fragments.items.filter((f) => f.kind === "text");
  assert.equal(text.map((f) => f.text).join(""), "AB CD EFאבג");
  assert.ok(new Set(text.slice(0, 8).map((f) => f.geometry.viewportRect.y)).size > 1);
  const errors = await page.evaluate(async () => {
    const card = document.querySelector("#card");
    const codes = [];
    for (const [property, value] of [
      ["writingMode", "vertical-rl"],
      ["transform", "rotate(10deg)"],
    ]) {
      card.style[property] = value;
      const before = card.outerHTML;
      try {
        await HTML2Layers.capture(card, { fragments: { raster: true } });
      } catch (e) {
        codes.push(e.code);
      }
      if (card.outerHTML !== before || card.parentElement !== document.body)
        throw Error("not restored");
      card.style[property] = "";
    }
    return codes;
  });
  assert.deepEqual(errors, ["FRAGMENT_WRITING_MODE_UNSUPPORTED", "FRAGMENT_TRANSFORM_UNSUPPORTED"]);
});

test("SVG image sources retain vectors and intrinsic sizing; foreignObject is rejected without a fallback", async () => {
  const svg =
    "data:image/svg+xml," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><circle cx="6" cy="6" r="6" fill="red"/></svg>',
    );
  await fixture(`<div id="card"><img src="${svg}" width="24" height="24"></div>`);
  await page.locator("img").evaluate((e) => e.decode());
  const report = await page.evaluate(async () => {
    const r = await HTML2Layers.capture("#card", { fragments: true });
    const fragment = r.manifest.fragments.items[0];
    const xml = new DOMParser().parseFromString(
      decodeURIComponent(r.assets[fragment.vector.file].split(",").slice(1).join(",")),
      "image/svg+xml",
    );
    return {
      kind: fragment.kind,
      width: xml.documentElement.getAttribute("width"),
      viewBox: xml.documentElement.getAttribute("viewBox"),
      circle: !!xml.querySelector("circle"),
      image: !!xml.querySelector("image"),
    };
  });
  assert.deepEqual(report, {
    kind: "svg",
    width: "24",
    viewBox: "0 0 12 12",
    circle: true,
    image: false,
  });
  await fixture(
    '<div id="card"><svg width="24" height="24"><foreignObject width="24" height="24"><div xmlns="http://www.w3.org/1999/xhtml">HTML</div></foreignObject></svg></div>',
  );
  const failure = await page.evaluate(async () => {
    const root = document.querySelector("#card"),
      before = root.outerHTML;
    try {
      await HTML2Layers.capture(root, { fragments: true });
    } catch (e) {
      return {
        code: e.code,
        restored: root.outerHTML === before,
        parent: root.parentElement.tagName,
      };
    }
  });
  assert.deepEqual(failure, {
    code: "SVG_FOREIGN_OBJECT_UNSUPPORTED",
    restored: true,
    parent: "BODY",
  });
});
