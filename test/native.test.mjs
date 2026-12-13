import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { chromium } from "playwright";
import { PNG } from "pngjs";
import { unzipSync } from "fflate";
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
  await page.setContent(`<style>body{margin:0}</style>${html}`);
  await page.evaluate(source);
  assert.equal(await page.evaluate(() => HTML2Layers.capabilities().native), true);
}
function pixel(url, x, y) {
  const p = PNG.sync.read(Buffer.from(url.split(",")[1], "base64"));
  return Array.from(p.data.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 4));
}
function layerNamed(r, name) {
  return r.manifest.layers.find((l) => l.name === name);
}

test("original clipping component retains its circle and its actual image node", async () => {
  await fixture(
    `<style>#card{width:180px;height:100px}.avatar{width:60px;height:60px;overflow:hidden;border-radius:50%}.avatar img{width:60px;height:60px}</style><div id="card"><div class="avatar" data-layer="avatar"><img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='60'%3E%3Cpath fill='red' d='M0 0h60v60H0z'/%3E%3C/svg%3E"></div></div>`,
  );
  await page.locator("img").evaluate((e) => e.decode());
  const r = await page.evaluate(async () => {
    const root = document.querySelector("#card"),
      img = root.querySelector("img"),
      before = root.outerHTML,
      parent = root.parentNode;
    const result = await HTML2Layers.capture(root, { scale: 1, padding: 0 });
    return {
      result,
      restored: root.outerHTML === before && root.parentNode === parent,
      sameImage: root.querySelector("img") === img,
      surfaces: document.querySelectorAll("[data-html2layers-surface]").length,
    };
  });
  const layer = layerNamed(r.result, "avatar");
  assert.ok(layer);
  assert.equal(pixel(r.result.assets[layer.texture.file], 0, 0)[3], 0);
  assert.deepEqual(pixel(r.result.assets[layer.texture.file], 30, 30), [255, 0, 0, 255]);
  assert.equal(
    r.result.manifest.layers.some((l) => l.tag === "img"),
    false,
  );
  assert.equal(r.restored, true);
  assert.equal(r.sameImage, true);
  assert.equal(r.surfaces, 0);
});

test("SVG uses the original document sprite; neither use nor definition is copied", async () => {
  await fixture(
    `<svg style="display:none"><symbol id="icon" viewBox="0 0 20 20"><path fill="lime" d="M0 0h20v20H0z"/></symbol></svg><div id="card" style="width:80px;height:80px"><div style="display:contents"><svg data-layer="icon" width="20" height="20" viewBox="0 0 20 20"><use href="#icon"/></svg></div></div>`,
  );
  const r = await page.evaluate(async () => {
    const use = document.querySelector("use"),
      definition = document.querySelector("#icon");
    const result = await HTML2Layers.capture("#card", { scale: 1, padding: 0 });
    return {
      result,
      sameUse: use === document.querySelector("use"),
      sameDefinition: definition === document.querySelector("#icon"),
      href: use.getAttribute("href"),
    };
  });
  const layer = layerNamed(r.result, "icon");
  assert.deepEqual(pixel(r.result.assets[layer.texture.file], 10, 10), [0, 255, 0, 255]);
  assert.equal(r.sameUse, true);
  assert.equal(r.sameDefinition, true);
  assert.equal(r.href, "#icon");
});

test("nested effect groups stay atomic in composite selection and native pixels", async () => {
  for (const innerOpacity of [1, 0.5]) {
    await fixture(
      `<div id="card" style="width:100px;height:80px"><div data-layer="outer" style="opacity:.5;background:red;width:60px;height:60px"><div data-layer="inner" style="opacity:${innerOpacity};background:blue;width:40px;height:40px"></div></div></div>`,
    );
    const r = await page.evaluate(() =>
      HTML2Layers.capture("#card", { mode: "composite", scale: 1, padding: 0 }),
    );
    assert.deepEqual(
      r.manifest.layers.map((l) => l.name),
      ["div", "outer"],
    );
    const outer = layerNamed(r, "outer"),
      p = pixel(r.assets[outer.texture.file], 20, 20);
    assert.ok(p[3] >= 126 && p[3] <= 129);
    if (innerOpacity === 1) assert.deepEqual(p.slice(0, 3), [0, 0, 255]);
    else {
      assert.ok(p[0] >= 125 && p[0] <= 130);
      assert.ok(p[2] >= 125 && p[2] <= 130);
    }
    assert.equal(outer.effectTreatment.opacity, "baked");
  }
});

test("foreground occlusion never fits or changes the target's DOM geometry", async () => {
  const observed = [];
  for (const occlusion of [false, true]) {
    await fixture(
      `<div id="card" style="position:relative;width:100px;height:80px"><div id="target" style="position:absolute;left:10px;top:12px;width:30px;height:20px;background:red"></div>${occlusion ? '<div style="position:absolute;left:12px;top:12px;width:30px;height:20px;background:blue"></div>' : ""}</div>`,
    );
    const r = await page.evaluate(async () => {
      const before = document.querySelector("#target").getBoundingClientRect().toJSON();
      const result = await HTML2Layers.capture("#card", {
        scale: 1,
        padding: 0,
        layers: [{ selector: "#target", name: "target" }],
      });
      return { before, result };
    });
    const target = layerNamed(r.result, "target");
    assert.equal(target.geometry.viewportRect.x, r.before.x);
    assert.equal(target.geometry.relativeRect.x, 10);
    assert.equal(target.geometry.relativeRect.y, 12);
    assert.equal("registration" in target, false);
    assert.deepEqual(pixel(r.result.assets[target.texture.file], 5, 5), [255, 0, 0, 255]);
    observed.push(target.geometry.viewportRect);
  }
  assert.deepEqual(observed[0], observed[1]);
});

test("transformed DOM AABB, native local size and raw transform remain distinct", async () => {
  await fixture(
    `<div style="transform:scale(1.2);transform-origin:top left"><div id="card" style="width:80px;height:40px;background:red;transform:rotate(30deg);transform-origin:top left"></div></div>`,
  );
  const r = await page.evaluate(async () => {
    const root = document.querySelector("#card"),
      before = root.getBoundingClientRect().toJSON(),
      html = root.outerHTML;
    const result = await HTML2Layers.capture(root, { scale: 1, padding: 0 });
    return {
      before,
      result,
      after: root.getBoundingClientRect().toJSON(),
      htmlSame: root.outerHTML === html,
    };
  });
  const l = r.result.manifest.layers[0];
  assert.equal(l.geometry.viewportRect.width, r.before.width);
  assert.ok(Math.abs(l.geometry.nativeBorderBox.width - 80) < 0.01);
  assert.ok(Math.abs(l.geometry.nativeBorderBox.height - 40) < 0.01);
  assert.equal(l.texture.width, 80);
  assert.equal(l.texture.height, 40);
  assert.notEqual(l.effects.transform, "none");
  assert.equal(l.effectTreatment.transform, "recorded");
  assert.ok(l.ancestors.some((a) => a.effects.transform !== "none"));
  assert.deepEqual(pixel(r.result.assets[l.texture.file], 40, 20), [255, 0, 0, 255]);
  assert.deepEqual(r.after, r.before);
  assert.equal(r.htmlSame, true);
});

test("percentage size adaptation restores exact attributes, focus, selection and sibling layout", async () => {
  await fixture(
    `<div style="width:400px"><div id="card" style="width:50%;height:80px"><input value="keep state"></div></div><div id="after">After</div>`,
  );
  const r = await page.evaluate(async () => {
    const root = document.querySelector("#card"),
      input = root.querySelector("input"),
      html = root.outerHTML,
      after = document.querySelector("#after").getBoundingClientRect().toJSON();
    input.focus();
    input.setSelectionRange(1, 4);
    const result = await HTML2Layers.capture(root, { scale: 1 });
    return {
      result,
      htmlSame: root.outerHTML === html,
      sameInput: root.querySelector("input") === input,
      focused: document.activeElement === input,
      selection: [input.selectionStart, input.selectionEnd],
      afterSame:
        JSON.stringify(document.querySelector("#after").getBoundingClientRect().toJSON()) ===
        JSON.stringify(after),
    };
  });
  assert.equal(r.htmlSame, true);
  assert.equal(r.sameInput, true);
  assert.equal(r.focused, true);
  assert.deepEqual(r.selection, [1, 4]);
  assert.equal(r.afterSame, true);
  assert.ok(r.result.manifest.intervention.adaptations.some((a) => a.kind === "width-pin"));
  assert.equal(r.result.manifest.intervention.restored, true);
});

test("context-dependent selectors fail explicitly and restore the borrowed DOM", async () => {
  await fixture(
    `<style>#card{width:100px;height:80px;background:red}.outer > #card{background:blue}</style><div class="outer"><div id="card"></div></div>`,
  );
  const r = await page.evaluate(async () => {
    const root = document.querySelector("#card"),
      html = root.outerHTML,
      parent = root.parentNode;
    try {
      await HTML2Layers.capture(root);
      return { unexpected: true };
    } catch (e) {
      return {
        code: e.code,
        property: e.details?.property,
        htmlSame: root.outerHTML === html,
        parentSame: root.parentNode === parent,
        surfaces: document.querySelectorAll("[data-html2layers-surface]").length,
      };
    }
  });
  assert.equal(r.code, "DOM_CONTEXT_CHANGED");
  assert.equal(r.property, "background-color");
  assert.equal(r.htmlSame, true);
  assert.equal(r.parentSame, true);
  assert.equal(r.surfaces, 0);
});

test("open shadow DOM is captured as the existing tree", async () => {
  await fixture(
    `<div id="card" style="width:100px;height:100px"><div data-layer="host" style="width:40px;height:40px"></div></div>`,
  );
  const r = await page.evaluate(async () => {
    const host = document.querySelector("[data-layer]"),
      shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = '<div style="width:40px;height:40px;background:blue"></div>';
    const child = shadow.firstElementChild;
    const result = await HTML2Layers.capture("#card", { scale: 1, padding: 0 });
    return {
      result,
      sameShadow: host.shadowRoot === shadow,
      sameChild: shadow.firstElementChild === child,
    };
  });
  const l = layerNamed(r.result, "host");
  assert.deepEqual(pixel(r.result.assets[l.texture.file], 20, 20), [0, 0, 255, 255]);
  assert.equal(r.sameShadow, true);
  assert.equal(r.sameChild, true);
});

test("CORS adaptation keeps the same image URL/node and restores crossorigin/srcset", async () => {
  const png = new PNG({ width: 40, height: 40 });
  for (let i = 0; i < png.data.length; i += 4) png.data.set([0, 255, 0, 255], i);
  const server = createServer((_, response) => {
    response.writeHead(200, { "Content-Type": "image/png", "Access-Control-Allow-Origin": "*" });
    response.end(PNG.sync.write(png));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const url = `http://127.0.0.1:${server.address().port}/image.png`;
    await fixture(
      `<div id="card" style="width:100px;height:80px"><div data-layer="avatar" style="width:40px;height:40px;border-radius:50%;overflow:hidden"><img src="${url}" srcset="${url} 1x" width="40" height="40"></div></div>`,
    );
    await page.locator("img").evaluate((e) => e.decode());
    const r = await page.evaluate(async () => {
      const img = document.querySelector("img"),
        src = img.getAttribute("src"),
        srcset = img.getAttribute("srcset"),
        cross = img.getAttribute("crossorigin");
      const result = await HTML2Layers.capture("#card", { scale: 1, padding: 0 });
      return {
        result,
        sameImage: img === document.querySelector("img"),
        srcSame: img.getAttribute("src") === src,
        srcsetSame: img.getAttribute("srcset") === srcset,
        crossSame: img.getAttribute("crossorigin") === cross,
      };
    });
    const l = layerNamed(r.result, "avatar");
    assert.deepEqual(pixel(r.result.assets[l.texture.file], 20, 20), [0, 255, 0, 255]);
    assert.equal(pixel(r.result.assets[l.texture.file], 0, 0)[3], 0);
    assert.equal(r.sameImage, true);
    assert.equal(r.srcSame, true);
    assert.equal(r.srcsetSame, true);
    assert.equal(r.crossSame, true);
    assert.ok(r.result.manifest.intervention.adaptations.some((a) => a.kind === "cors-image"));
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  }
});

test("abort in paint or encoding restores DOM and releases the capture owner", async () => {
  for (const phase of ["paint", "encode"]) {
    await fixture(
      `<div style="width:400px"><div id="card" style="width:50%;height:80px;background:red"><input value="state"></div></div>`,
    );
    const r = await page.evaluate(async (phase) => {
      const root = document.querySelector("#card"),
        before = root.outerHTML,
        parent = root.parentNode,
        input = root.querySelector("input");
      input.focus();
      const controller = new AbortController();
      let error;
      try {
        await HTML2Layers.capture(root, {
          signal: controller.signal,
          onProgress: (e) => {
            if (e.phase === phase) controller.abort(new DOMException("cancelled", "AbortError"));
          },
        });
      } catch (e) {
        error = e.name;
      }
      const clean =
        root.outerHTML === before &&
        root.parentNode === parent &&
        document.activeElement === input &&
        document.querySelectorAll("[data-html2layers-surface]").length === 0;
      const next = await HTML2Layers.capture(root, { scale: 1 });
      return { error, clean, next: next.manifest.intervention.restored };
    }, phase);
    assert.equal(r.error, "AbortError");
    assert.equal(r.clean, true);
    assert.equal(r.next, true);
  }
});

test("concurrent captures cannot borrow the original DOM twice", async () => {
  await fixture(`<div id="card" style="width:100px;height:60px;background:red"></div>`);
  const r = await page.evaluate(async () => {
    const root = document.querySelector("#card"),
      parent = root.parentNode;
    const results = await Promise.allSettled([
      HTML2Layers.capture(root),
      HTML2Layers.capture(root),
    ]);
    return {
      statuses: results.map((r) => r.status),
      code: results.find((r) => r.status === "rejected").reason.code,
      parentSame: root.parentNode === parent,
      surfaces: document.querySelectorAll("[data-html2layers-surface]").length,
    };
  });
  assert.deepEqual(r.statuses, ["fulfilled", "rejected"]);
  assert.equal(r.code, "CAPTURE_IN_PROGRESS");
  assert.equal(r.parentSame, true);
  assert.equal(r.surfaces, 0);
});

test("the data package returns without a compositor or image analysis step", async () => {
  await fixture(`<div id="card" style="width:100px;height:60px;background:red"></div>`);
  const r = await page.evaluate(async () => {
    const a = CanvasRenderingContext2D.prototype.getImageData,
      b = OffscreenCanvasRenderingContext2D.prototype.getImageData;
    CanvasRenderingContext2D.prototype.getImageData =
      OffscreenCanvasRenderingContext2D.prototype.getImageData = () => {
        throw Error("pixel analysis is unavailable");
      };
    try {
      const result = await HTML2Layers.capture("#card", { scale: 1, padding: 0 });
      return { result, exports: Object.keys(HTML2Layers) };
    } finally {
      CanvasRenderingContext2D.prototype.getImageData = a;
      OffscreenCanvasRenderingContext2D.prototype.getImageData = b;
    }
  });
  assert.deepEqual(Object.keys(r.result.assets), ["layers/layer-000.png"]);
  assert.equal("verification" in r.result.manifest, false);
  assert.equal("composite" in r.result.manifest, false);
  assert.equal(r.exports.includes("reconstruct"), false);
  assert.equal(r.exports.includes("measure"), false);
  const directory = await mkdtemp(join(tmpdir(), "html2layers-v2-"));
  await saveCapture(r.result, directory);
  const zip = unzipSync(await readFile(join(directory, "capture.zip")));
  assert.deepEqual(Object.keys(zip).sort(), ["layers.json", "layers/layer-000.png"]);
  assert.equal(JSON.parse(new TextDecoder().decode(zip["layers.json"])).schema, "html2layers/2");
  await assert.rejects(
    saveCapture(
      {
        ...r.result,
        assets: { ...r.result.assets, "../escape.png": "data:image/png;base64,AA==" },
      },
      directory,
    ),
    /Unexpected asset path/,
  );
  await assert.rejects(
    saveCapture({ manifest: { schema: "html2layers/1" }, assets: {} }, directory),
    /schema-2/,
  );
});
