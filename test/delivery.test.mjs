import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { chromium } from "playwright";
import { unzipSync } from "fflate";
import { saveBlenderBundle } from "../dist/blender.js";

const source = await readFile(new URL("../dist/browser.global.js", import.meta.url), "utf8");
const esm = await readFile(new URL("../dist/browser.js", import.meta.url));
const info = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));

test("one browser call downloads a portable Blender ZIP and returns only a small receipt", async () => {
  const browser = await chromium.launch({
    channel: process.env.HTML2LAYERS_BROWSER ?? "msedge",
    headless: true,
    args: ["--enable-blink-features=CanvasDrawElement"],
  });
  let moduleRequests = 0;
  const server = createServer((request, response) => {
    if (request.url === "/browser.js") {
      moduleRequests++;
      response.writeHead(200, { "Content-Type": "text/javascript" });
      response.end(esm);
    } else {
      response.writeHead(200, { "Content-Type": "text/html" });
      response.end('<div id="card" style="width:100px;height:60px;background:red"></div>');
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    await page.goto(origin);
    const completed = page.waitForEvent("download");
    const receipt = await page.evaluate(async (url) => {
      const h = await import(url);
      return h.captureAndDownload("#card", {
        blender: true,
        name: "ui-blender.zip",
        scale: 1,
        padding: 0,
      });
    }, origin + "/browser.js");
    const download = await completed;
    assert.equal(download.suggestedFilename(), "ui-blender.zip");
    const files = unzipSync(await readFile(await download.path()));
    assert.deepEqual(Object.keys(files).sort(), [
      "BLENDER.md",
      "LICENSE.html2layers",
      "import_blender.py",
      "layers.json",
      "layers/layer-000.png",
    ]);
    assert.equal(receipt.version, info.version);
    assert.equal(receipt.layerCount, 1);
    assert.equal(receipt.blender, true);
    assert.equal(receipt.restored, true);
    assert.equal(receipt.downloadRequested, true);
    assert.equal("assets" in receipt, false);
    assert.equal("manifest" in receipt, false);
    assert.equal(await page.locator("#card").evaluate((e) => e.parentElement.localName), "body");
    assert.equal(await page.locator("[data-html2layers-surface]").count(), 0);
    const again = {
      manifest: JSON.parse(new TextDecoder().decode(files["layers.json"])),
      assets: Object.fromEntries(
        Object.entries(files)
          .filter(([name]) => name.endsWith(".png"))
          .map(([name, bytes]) => [
            name,
            "data:image/png;base64," + Buffer.from(bytes).toString("base64"),
          ]),
      ),
    };
    const directory = await mkdtemp(join(tmpdir(), "html2layers-delivery-"));
    await saveBlenderBundle(again, directory);
    const saved = unzipSync(await readFile(join(directory, "blender.zip")));
    for (const name of Object.keys(files))
      assert.equal(Buffer.from(saved[name]).equals(Buffer.from(files[name])), true, name);
    assert.equal(moduleRequests, 1);
    const pure = unzipSync(await readFile(join(directory, "capture.zip")));
    assert.deepEqual(Object.keys(pure).sort(), ["layers.json", "layers/layer-000.png"]);
  } finally {
    await browser.close();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("CommonJS entries load without a DOM and resolve installed support files", async () => {
  const require = createRequire(import.meta.url);
  const browser = require("@fallingepiphany/html2layers");
  const node = require("@fallingepiphany/html2layers/node");
  const blender = require("@fallingepiphany/html2layers/blender");
  assert.equal(browser.version, info.version);
  assert.deepEqual(browser.capabilities(), { native: false, statePreservingMove: false });
  assert.equal(await node.browserSource(), source);
  assert.match(await readFile(blender.blenderScriptPath(), "utf8"), /def import_capture\(/);
});
