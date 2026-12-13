# html2layers

[中文](README.zh-CN.md) · [Agent Skill](skills/html2layers/SKILL.md) · [API](skills/html2layers/references/api.md) · [Data format](docs/data-format.md)

Capture a live web component as **native PNG layers + structured DOM/CSS data**. The library borrows the original DOM, obtains HTML-in-Canvas snapshots, and restores its capture-owned changes. A ZIP contains `layers.json` and `layers/*.png`.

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
npm install ./fallingepiphany-html2layers-0.2.1.tgz
```

Or build a checkout with `npm ci`, `npm run build`, and `npm pack`. GitHub releases and npm registry publication are separate; a release attachment does not imply registry publication.

## Use in a page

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

## Injection and file output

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
src/                     Capture, boundary planning/types, optional Node output
skills/html2layers/      Portable Agent Skill and focused references
docs/                    Architecture, data format and distribution layout
examples/                Current browser example
test/                    Native-browser regression tests
scripts/                 Build and unified formatting
legacy/blender-schema-1/ Historical consumer; excluded from npm
dist/                    Generated bundles/declarations; ignored by Git
```

The repository, npm tarball, capture ZIP and session workspace are distinct artifacts. Their contents and exclusions are documented in [project-layout.md](docs/project-layout.md). Captured page assets and `.blend` files belong outside the source/npm package.

Run `npm run format` before committing and `npm run check` for formatting, types, build and native-browser tests. See [CONTRIBUTING.md](CONTRIBUTING.md). Current writers accept schema 2 only; historical schema-1 consumers remain in the [source repository's `legacy/` directory](https://github.com/FallingEpiphany/html2layers/tree/main/legacy/blender-schema-1).

## License

[Creator credit](skills/html2layers/ATTRIBUTION.md) is welcome in video descriptions or end credits and adds no condition to MIT.

Project code, documentation and the Skill are [MIT licensed](LICENSE), SPDX identifier [`MIT`](https://spdx.org/licenses/MIT.html). Bundled `fflate` notices are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Captured page text, images, video frames and other third-party content retain their own rights; this license does not relicense them.
