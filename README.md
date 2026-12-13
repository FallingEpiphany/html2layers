# html2layers

[中文](README.zh-CN.md)

Native HTML-in-Canvas capture of **original DOM nodes**, returning PNG layers and structured geometry/CSS data.

The core exports a data package. It does not clone a page, freeze all computed styles, introduce a ShadowRoot, fit coordinates to an image, reconstruct a composite, compute pixel error, or invoke Blender. Browser automation is an injection/test transport only; no screenshot backend is shipped.

## Use

```js
import { capture, download } from "@fallingepiphany/html2layers";

const result = await capture(document.querySelector("#card"), {
  scale: devicePixelRatio,
  padding: 8,
  layers: [
    { selector: ".avatar", name: "Avatar component, including its clip" },
    { selector: ".title", name: "Title" },
    { selector: ".media", name: "Media component" },
  ],
});
download(result, "layers.zip");
```

The ZIP contains only `layers.json` and `layers/layer-*.png`. `capture()` returns their in-memory data; compression/download is a separate call. No reference image or compositor must succeed before capture returns.

For script injection, load `dist/browser.global.js` and call `HTML2Layers.capture()` / `HTML2Layers.download()`. The optional `./node` entry provides `browserSource()` and `saveCapture(result, directory)` for transport and file output; it controls no browser.

From a checkout: `npm ci`, `npm run build`, `npm pack`. Install the resulting `fallingepiphany-html2layers-0.2.0.tgz` locally. GitHub releases and npm registry publication are separate operations.

## What is captured

| Field                                            | Meaning                                                                                                                                         |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `parentId`, `order`, `domPath`             | Selected-node hierarchy and document preorder; preorder is not claimed to be CSS paint order                                                    |
| `geometry.viewportRect`                          | Original `getBoundingClientRect()`: transformed, axis-aligned, viewport CSS pixels, read before intervention                                    |
| `geometry.relativeRect`                          | Subtract only the capture root's original viewport origin                                                                                       |
| `geometry.nativeBorderBox`                       | Native snapshot's local border-box size, before the selected element's own CSS transform                                                        |
| `texture.width/height`                           | Actual PNG pixel dimensions                                                                                                                     |
| `texture.origin`, `texture.localRect`, `padding` | Local CSS coordinates; never an image-fitted viewport position                                                                                  |
| `effects`                                        | Original opacity, blending, filters, clipping, overflow, transform/origin, individual transform properties, backgrounds and stacking attributes |
| `effectTreatment`                                | Which own effects are baked and which remain metadata                                                                                           |
| `ancestors`                                      | Original ancestor rectangles, scroll offsets, raw effects and selected-layer references; no cumulative matrix is computed                       |

Own opacity/filter/clipping are native-baked. Own transforms, external blend/backdrop dependencies and ancestor effects are recorded separately. Effects of unselected descendants inside one component remain in its native image. A consumer must respect these distinctions instead of applying every recorded property again.

`mode: "independent"` selects individual components; automatic selection stops at natural clipping boundaries such as a circular avatar container. Explicitly selecting an inner `<img>` instead records ancestor clipping separately and emits a warning. Select the clipping component to retain its native clipped appearance.

`mode: "composite"` only changes **boundary selection**: it retains the outermost native effect subtree and stops there. Nested effect groups are not re-added by another scan. It does not run a compositor.

## Minimal original-DOM transaction

1. Read original geometry and properties.
2. Insert one native Canvas at the component's slot and use state-preserving `moveBefore()` to borrow the original node. Document SVG definitions and shadow trees remain in their original document; no resource-definition copying is needed.
3. If wrapping changes a used root dimension, temporarily pin that measured dimension. Checked CSS-context changes, neighbouring layout changes and incompatible containing-block changes reject explicitly.
4. A loaded image that fails an origin-clean probe is temporarily loaded in anonymous CORS mode **at the same URL**. `src`/`srcset` are not rewritten. The server must permit CORS. Unreadable media and unsupported cross-origin CSS images reject without another renderer.
5. Mark selected boundaries, obtain native `ElementImage` snapshots, restore the original tree/attributes/styles, and transfer that same Canvas to OffscreenCanvas for PNG encoding. A snapshot cannot be drawn in a different Canvas.

The tested engine's native source probe included a selected node's own rotation in its raster. Selected own `transform`, `translate`, `rotate` and `scale` are therefore temporarily cleared during sampling and restored before encoding. Original transforms and transformed DOM bounds remain untouched in metadata. No ancestor matrices or texture-placement corrections are applied.

The transaction uses the browser's native paint isolation/containing blocks. A targeted style/layout guard catches tested context changes; it is not a complete CSS validator or a claim of pixel equivalence. Moves remain observable to application code and MutationObservers. Dynamic applications can update during capture. Capturing is serialized; aborts and failures restore owned mutations and report restoration conflicts instead of overwriting another writer.

## Compatibility and scope

Version 0.2 deliberately uses `html2layers/2` and `layers.json`. It removes `alignToReference`, registration, `reconstruct`, `measure`, preview/composite/reference assets, crop-as-a-scene policy and the renderer-copy pipeline. The writer rejects v1 data; old PNGs must not be relabelled as a new capture.

The v0.1.0 release and its Blender example remain historical consumers of schema 1. Blender is outside the 0.2 capture contract and is not included in its npm package. Scene replay and full-frame fidelity comparison belong to separate consumers/validation, not to capture completion.

Native HTML-in-Canvas, OffscreenCanvas and state-preserving DOM moves are required. No browser/renderer downgrade is implemented. A component below `body`, outside an existing canvas, is the supported root shape.

## Development

```sh
python -m pip install -r requirements-dev.txt
npm ci
npm run format
npm run check
```

The unified formatter covers Web files and retained Python examples. Tests use a real native browser to cover original-node identity/restoration, circular clipping, same-document SVG, shadow DOM, CORS, focus/selection, context rejection, abort/concurrent ownership, transformed AABB versus local image sizes, foreground-occlusion geometry, nested effect-group pixels, and data-only ZIP output.

Local tests default to Edge. Set `HTML2LAYERS_BROWSER=chromium` for an installed Chromium channel. Browser automation is a development dependency only.

MIT. Captured page content retains its own rights.
