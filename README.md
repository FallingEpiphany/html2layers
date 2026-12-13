# html2layers

[中文](README.zh-CN.md) · [Agent Skill](skills/html2layers/SKILL.md) · [API](skills/html2layers/references/api.md) · [Data format](docs/data-format.md)

Capture a live web component as **native PNG layers + structured DOM/CSS data**. The library borrows the original DOM, obtains HTML-in-Canvas snapshots, and restores its capture-owned changes. A ZIP contains `layers.json` and `layers/*.png`.

![Exported UI layers arranged in an orthographic isometric view in Blender](docs/assets/isometric.webp)

Exported UI layers, arranged and rendered in Blender as an orthographic isometric view.

## Browser-first delivery

Run this directly in the target browser document through the Agent's CDP evaluation tool or browser console. Replace `#card` with the component selected from the live page:

```js
const h =
  await import("https://cdn.jsdelivr.net/gh/FallingEpiphany/html2layers@browser-v0.4.1/browser.js");
await h.captureAndDownload("#card", { blender: true });
```

This downloads native PNGs and JSON with a portable Blender importer. The returned receipt contains version, layer count, byte size and restoration/download-request status; it does not send base64 textures back through the Agent. The module is self-contained and cached in the document, so later captures can reuse `h.captureAndDownload()`.

This path needs neither local source nor a Node-to-browser code transfer. The fixed browser build is distributed from a GitHub tag through jsDelivr; publishing to npm registry is not a prerequisite. The target document must permit the URL through its network/CORS/CSP policy and expose the native APIs. The library does not change site security policy.

npm is an additional distribution channel. Publishing a package name does not make browsers resolve `@scope/name` or provide `require`; browser imports still need a module URL or import map. See [MDN module resolution](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/import#module_specifier_resolution).

## Responsibility boundary

| Owner                            | Responsibilities                                                                                                                                                        |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Agent through CDP**            | Inspect the current tab, choose components, hide/remove UI, translate/replace content, wait for the resulting layout, and decide whether to retain or undo those edits. |
| **Injected html2layers library** | Read that edited DOM's geometry/CSS, obtain native snapshots, restore capture-owned interventions, and return/export PNG layers and JSON.                               |
| **Consumer**                     | Compose layers, import into Blender, arrange an isometric view, animate, or perform independent fidelity checks.                                                        |

For “hide a button, translate the text, and remove replies,” the Agent makes those local changes through its existing CDP tools **before** calling `capture()`. The package has no site selectors, translation service, page-edit recipes, CDP connection manager, or browser automation backend. Playwright is only a development-test dependency.

Capture restores the **edited page state present at invocation**, not the page before the Agent's edits. Local browser edits and publishing changes to a remote service are separate operations. Read the [architecture](docs/architecture.md) and [complete Agent workflow](skills/html2layers/references/workflow.md).

## Requirements and installation

- A browser exposing native HTML-in-Canvas snapshots, OffscreenCanvas drawing, and state-preserving `Element.moveBefore()`.
- A connected component below `body`, outside an existing canvas, with a parent that supports state-preserving moves.
- Images/media readable by page JavaScript. Unsupported resources and detected context changes report explicit errors.
- Node.js 22+ for the optional file-output entry and repository tools; Node is not the renderer.

The browser APIs are experimental. Local tests launch Edge with `--enable-blink-features=CanvasDrawElement`. Check `capabilities()` in the actual target tab. There is no screenshot, cloned-DOM, SVG-foreignObject, or alternative-renderer fallback.

Download the `.tgz` from [GitHub Releases](https://github.com/FallingEpiphany/html2layers/releases) and install it locally:

```sh
npm install ./fallingepiphany-html2layers-0.4.1.tgz
```

Or build a checkout with `npm ci`, `npm run build`, and `npm pack`. GitHub releases and npm registry publication are separate; a release attachment does not imply registry publication.

## Advanced browser capture

This advanced ESM example assumes an npm-aware bundler or import-map integration. Plain browser consoles should use the absolute URL example above.

After any Agent-owned edits have settled, execute in the selected document using your browser/module integration:

```js
import { capabilities, capture, download } from "@fallingepiphany/html2layers";

const support = capabilities();
if (!support.native || !support.statePreservingMove) {
  throw new Error("This tab does not expose the required native APIs");
}

const result = await capture(document.querySelector("#card"), {
  mode: "independent",
  scale: devicePixelRatio,
  padding: 8,
  layers: [
    { selector: ".avatar", name: "Avatar including its clip" },
    { selector: ".title", name: "Title" },
    { selector: ".media", name: "Media component" },
  ],
});

download(result, "layers.zip");
```

Example selectors belong to the caller's document. The library does not know which site's button or comment section they represent. Omit `layers` for automatic selection. Select an avatar's clipping container to bake its circular outline, rather than only its inner image.

`capture()` returns `{ manifest, assets }` in memory. `archive()` and `download()` are separate calls; no compositor, reference image, pixel analysis or Blender process must finish first. `mode: "composite"` keeps outer effect groups atomic during selection; it does not perform compositing.

## Optional grapheme and SVG export

Keep whole native layers and add a parallel ordered fragment collection for typewriter animation:

```js
await h.captureAndDownload("#card", {
  fragments: { text: "grapheme", svg: true, raster: true },
  blender: true,
});
```

`fragments: true` exports SVGs with no fragment PNGs; `raster: true` additionally crops PNGs from native snapshots for the Blender consumer. `manifest.fragments.items[]` follows logical DOM text flow, with unique IDs, selected-layer parents, DOM Range geometry and animation targets for each Unicode grapheme and SVG icon. Whole `layers[]` remain alongside it. Text SVGs reference fonts and preserve shaped line context through clipping; they are not outlined fonts. See [fragment data and limitations](docs/fragments.md).

![Original native layers with blue rectangular bounds around each grapheme and SVG icon](docs/assets/isometric-id.webp)

The reference staging displays the original whole native PNG layers. Blue rectangles mark 254 visible text graphemes and 8 SVG icons, using the same material as the component bounds at 0.75 render pixels. The complete flow has 292 entries, including whitespace. The preview is lossless WebP; the fragment typewriter objects are retained in a separate Blender view layer.

For the optional Blender consumer, use `representation: "fragments"` and `typewriter: { startFrame: 1, framesPerFragment: 2 }`. It creates actual child objects and constant visibility keyframes, using native colors by default. Rectangular guides belong to consumer presentation. Optional ID-tint controls are described in the [fragment guide](docs/fragments.md); they stay separate from browser capture.

## Optional local installation, ESM and require

Use Node when local file output, offline transport or starting an installed Blender is desired. Both ESM and CommonJS entries are provided:

```js
const { browserSource, saveCapture } = require("@fallingepiphany/html2layers/node");
const { saveBlenderBundle, exportBlender } = require("@fallingepiphany/html2layers/blender");
```

The browser-first URL above avoids a local source-transfer step. The following bundle transport is an optional local/offline integration:

The global bundle exposes `globalThis.HTML2Layers`. The Agent transports its source through an existing CDP evaluation tool, then calls `HTML2Layers.capabilities()`, `inspect()` and `capture()` in that same document. The library opens no tabs and makes no CDP connection.

The Node entry provides the source text and saves an already captured result:

```js
import { browserSource, saveCapture } from "@fallingepiphany/html2layers/node";

const source = await browserSource();
// The Agent injects `source` through its CDP tool, then retrieves `result`
// from HTML2Layers.capture(...) in the selected document.
```

```js
await saveCapture(result, "./capture-output");
```

Use a fresh output directory for each capture: `saveCapture()` writes files, not a directory-cleaning policy. See the [workflow](skills/html2layers/references/workflow.md) for page edits, readiness, transport, restoration checks and handoff.

## JSON hierarchy and Blender shortcut

PNG files are flat assets. The JSON uses a normalized `layers[]` array with `id`/`parentId` tree links, not nested `children` objects. It contains selected layers, not every DOM node. A root, selected container and its selected child can be represented as:

```json
[
  { "id": "layer-000", "parentId": null },
  { "id": "layer-001", "parentId": "layer-000" },
  { "id": "layer-002", "parentId": "layer-001" }
]
```

`blender: true` adds `import_blender.py`, `BLENDER.md` and `LICENSE.html2layers` to the browser delivery ZIP. Extract it and run the importer in Blender's Text Editor; it reads the adjacent `layers.json`. No Blender installation is needed to create this ZIP in the browser.

The current schema-2 importer creates real object parenting in Blender's Outliner and packs the PNGs into a self-contained `.blend`. It retains selected hierarchy, raw metadata and native alpha. Select existing containers as intermediate layers when deeper groups are wanted.

An optional Node consumer can create the `.blend` directly:

```js
// Inside an async Node/Agent execution context:
const { exportBlender } = require("@fallingepiphany/html2layers/blender");
await exportBlender("./capture-output", {
  blenderPath: "blender", // or an installed executable path
  output: "./capture-output/scene.blend",
  view: "isometric",
});
```

Input can be a directory, `layers.json` or ZIP. Existing output files require `overwrite: true`. Blender execution and previews stay separate from capture completion. See [Blender quick import](blender/README.md).

## Read the data correctly

| Data                                      | Meaning                                                                                                         |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `geometry.viewportRect`                   | Current page's original `getBoundingClientRect()`: transformed viewport AABB, read before capture intervention. |
| `geometry.relativeRect`                   | Subtract only the capture root's original viewport origin.                                                      |
| `geometry.nativeBorderBox`                | Native local dimensions before the selected node's own CSS transform.                                           |
| `texture`                                 | PNG dimensions, scale, local origin/rectangle and padding.                                                      |
| `effects`, `effectTreatment`, `ancestors` | Original CSS, and whether effects are baked into pixels or recorded for a consumer.                             |
| `id`, `parentId`, `order`, `domPath`      | Selected hierarchy and DOM preorder; not guaranteed CSS paint order.                                            |

Own opacity/filter/clipping are native-baked. Own transforms, external blend/backdrop dependencies and ancestor effects remain metadata. Do not apply a baked opacity again or treat a transformed DOM AABB as local texture size. Capture performs no image registration, coordinate fitting, cumulative ancestor matrix calculation or manual reconstruction.

See [data-format.md](docs/data-format.md) and the [API reference](skills/html2layers/references/api.md).

## Agent Skill

[`skills/html2layers/`](skills/html2layers/) is a portable Skill with the boundary, workflow, API reference, host UI metadata and MIT license. It is included in the npm tarball.

Copy that whole folder into your Agent host's supported skills directory. A typical Codex user location is `~/.codex/skills/html2layers/`. From an installed package, copy `node_modules/@fallingepiphany/html2layers/skills/html2layers/`.

```text
Use $html2layers to inspect the current component, apply my requested page edits through CDP,
and export native PNG layers plus JSON. Keep page-control rules outside the capture package.
```

The Skill guides the Agent; installing it does not add browser control to the runtime.

## Project and development

```text
src/                     Capture, planning/types and optional Node consumers
blender/                 Current schema-2 importer and portable helper
skills/html2layers/      Portable Agent Skill and focused references
docs/                    Architecture, data format and distribution layout
examples/                Current browser example
test/                    Native-browser regression tests
scripts/                 Build and unified formatting
legacy/blender-schema-1/ Historical schema-1 consumer; excluded from npm
dist/                    Generated bundles/declarations; ignored by Git
```

The repository, npm tarball, capture ZIP and session workspace are distinct artifacts. Their contents and exclusions are documented in [project-layout.md](docs/project-layout.md). Captured page assets and `.blend` files belong outside the source/npm package.

Run `npm run format` before committing and `npm run check` for formatting, types, build and native-browser tests. See [CONTRIBUTING.md](CONTRIBUTING.md). Current writers accept schema 2 only; historical schema-1 consumers remain in the [source repository's `legacy/` directory](https://github.com/FallingEpiphany/html2layers/tree/main/legacy/blender-schema-1).

## License

[Creator credit](skills/html2layers/ATTRIBUTION.md) is welcome in video descriptions or end credits and adds no condition to MIT.

Project code, documentation and the Skill are [MIT licensed](LICENSE), SPDX identifier [`MIT`](https://spdx.org/licenses/MIT.html). Bundled `fflate` notices are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Captured page text, images, video frames and other third-party content retain their own rights; this license does not relicense them.
