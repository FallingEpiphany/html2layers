# html2layers API, version 0.3

## Entries

| Import                                           | Purpose                                                                 |
| ------------------------------------------------ | ----------------------------------------------------------------------- |
| `@fallingepiphany/html2layers`                   | Browser ESM functions and public types                                  |
| `@fallingepiphany/html2layers/browser`           | Alias of the browser ESM entry                                          |
| `@fallingepiphany/html2layers/browser.global.js` | Bundle exposing `globalThis.HTML2Layers`                                |
| `@fallingepiphany/html2layers/node`              | `browserSource()`, `saveCapture()` and public types; no browser control |

Browser exports: `version`, `CaptureError`, `capabilities`, `inspect`, `capture`, `captureAndDownload`, `packageFiles`, `archive`, `download`.

The browser and optional Node entries support ESM and CommonJS with corresponding `.d.ts` / `.d.cts` declarations. `require()` is a Node-host capability, not a browser API. `@fallingepiphany/html2layers/blender` is a separate optional Node consumer entry.

## Browser-first use

```js
const h =
  await import("https://cdn.jsdelivr.net/gh/FallingEpiphany/html2layers@browser-v0.3.0/browser.js");
await h.captureAndDownload("#card", { blender: true });
```

Use a selector chosen from the current document. The URL bundle is self-contained; no local install or source transfer is required. Native support and the document's network/CORS/CSP policy must permit it. Node installation or a source checkout is optional.

## Functions

### `captureAndDownload(target, options?)`

Accepts the capture options plus `name` and `blender` (default `false`). It captures natively, packages a ZIP and requests a browser download. Default names are `layers.zip` or `layers-blender.zip`. It returns a `DeliveryReceipt` with `version`, schema, name, layer count, byte count, source URL, restoration state, warnings and `downloadRequested: true`. This is a download request, not proof of a completed filesystem save; the Agent's browser tool observes that completion.

The small return value contains neither the full manifest nor base64 assets. Use `capture()` separately when in-memory access is wanted. `blender: true` embeds the portable Python importer, guide and software license in the ZIP; it does not launch Blender.

### `capabilities()`

Returns `{ native: boolean, statePreservingMove: boolean }`. Check both in the target document. This tests API presence, not every component/resource's compatibility.

### `inspect(target, options?)`

Accepts a document selector or connected `Element`, and returns a planned manifest without DOM mutation. It reads current geometry/CSS and selects boundaries. `nativeBorderBox`, PNG dimensions and local texture rectangle are still `null`; `intervention.restored` is not a capture-success indicator on this planned result.

### `capture(target, options?)`

Returns `Promise<CaptureResult>`:

```ts
interface CaptureResult {
  manifest: CaptureManifest;
  assets: Record<string, string>; // declared layer paths -> PNG data URLs
}
```

The root is always selected. Native snapshots and PNG encoding are the capture contract; reference images, compositing, image registration, pixel error calculation and Blender are not invoked.

| Option       | Default             | Meaning                                                                        |
| ------------ | ------------------- | ------------------------------------------------------------------------------ |
| `mode`       | `"independent"`     | Component selection; `"composite"` keeps outer effect groups atomic            |
| `layers`     | automatic selection | Array of `{ selector, name? }` relative to the root; `:scope` denotes the root |
| `scale`      | `devicePixelRatio`  | PNG pixels per CSS pixel, finite and in `(0, 8]`                               |
| `padding`    | `8`                 | Local CSS pixels around each texture, in `[0, 256]`                            |
| `maxLayers`  | `160`               | Maximum selected boundaries                                                    |
| `timeoutMs`  | `10000`             | Capture timeout in milliseconds                                                |
| `signal`     | absent              | External `AbortSignal`                                                         |
| `onProgress` | absent              | Callback receiving `{ phase, layerId? }`                                       |

Progress phases: `prepare`, `resources`, `attach`, `paint`, `snapshot`, `restore`, `encode`. Restoration happens before PNG encoding. Progress callbacks are observation/cancellation points, not page-editing hooks.

Calls are serialized per module instance. Aborts and failures run capture-owned cleanup. Successful results have `manifest.intervention.restored === true`. Restoration means the invocation baseline, including the Agent's earlier edits; it does not mean the page before those edits.

Current per-texture limits are 16,384 pixels on either axis and 64,000,000 pixels total. Select a smaller component or reduce scale if exceeded.

### `packageFiles(result, options?)`

Returns a map of file paths to `Uint8Array`, containing `layers.json` and all declared layer PNGs. It validates schema 2, allowed declared asset paths, PNG data-URL prefixes and missing assets. It does not run a renderer or semantic fidelity check. `{ blender: true }` additionally includes the three portable Blender support files.

### `archive(result, options?)` / `download(result, name?, options?)`

`archive()` returns ZIP bytes. `download()` initiates a browser download, defaulting to `html2layers.zip`. They operate on an already captured result and do not recapture the page. The optional `{ blender: true }` adds `import_blender.py`, `BLENDER.md` and `LICENSE.html2layers`; defaults remain the PNG/JSON-only data ZIP.

### Node: `browserSource()` / `saveCapture(result, directory)`

`browserSource()` returns the global bundle's source text. The Agent transports it through its own browser tool.

`saveCapture()` writes `layers.json`, declared PNGs and `capture.zip`, then returns the resolved output directory. Use a fresh directory; existing unrelated/stale files are not removed. It accepts only schema 2 and performs no capture, browser connection or composition.

## Optional Node Blender entry

```js
const {
  saveBlenderBundle,
  exportBlender,
  blenderScriptPath,
} = require("@fallingepiphany/html2layers/blender");
```

`saveBlenderBundle(result, directory)` writes the ordinary data files/`capture.zip`, three support files and a separate `blender.zip`, returning the resolved directory. It does not require or start Blender. The browser packaging option produces the same delivery-file contents.

`exportBlender(input, options?)` explicitly starts an installed Blender. Input may be a capture directory, manifest or ZIP. Options are `blenderPath` (default PATH command `blender`), `output` (default `scene.blend` beside the input), `view` (`front` or `isometric`), `pixelsPerUnit` (100), `layerGap` (0.001 Blender units per DOM order), optional PNG `render` path, `transparent`, `overwrite` (false), `timeoutMs` (120000) and `signal`.

It returns scene/render paths, layer count, root object name and observed parent IDs. Images are packed, parent links become actual object parenting, and the full manifest is retained. Existing outputs reject unless overwrite is explicit. `blenderScriptPath()` returns the packaged importer path for direct Blender use.

The consumer supports planar affine geometry; unsupported perspective/non-planar cases reject. Ancestor group effects, backdrop composition and general CSS paint-order replay are outside this consumer. Capture itself does not compute consumer matrices or wait for this operation.

## Manifest essentials

- `schema`: `html2layers/2`; `engine`: `native`.
- `source`: document URL/title/path, viewport/DPR, scroll, and capture root's original viewport rectangle.
- `coordinateSystems`: explicit labels for DOM AABBs, relative positions, local native geometry, PNG pixels and DOM order.
- `layers`: IDs, selected parent IDs, DOM order/path, geometry, texture, CSS effects, treatment, ancestors and optional directly selected video state.
- `intervention`: original-DOM method, restoration status and recorded capture adaptations.
- `warnings`: such as separately recorded ancestor clips or external backdrop dependencies.

`Layer.text` is trimmed `textContent`, truncated to 500 characters; it may contain hidden descendant text. It is descriptive source metadata, not a visibility or OCR result. `domPath` is provenance, not a durable replay selector.

The DOM rectangle is a transformed viewport AABB. Relative position subtracts the root origin only. Native border-box and texture-local origin/padding precede the selected node's own transform. Do not equate those dimensions or infer image registration.

Own opacity/filter/clipping are `baked`; own transforms, external blending/backdrop and ancestor effects are `recorded`. Unselected descendants retained inside one native component stay in its pixels. `order` is DOM preorder, not guaranteed paint order.

## Errors and diagnosis

`CaptureError` exposes `name`, `code`, `message`, and optional `details`. Native DOM/abort/timeout failures may use their own error types, so do not require every failure to be `CaptureError`.

| Code/category                                                                               | Agent action                                                                                 |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `NATIVE_UNAVAILABLE`                                                                        | Check capabilities/browser configuration; report missing native support                      |
| `TARGET_NOT_FOUND`, `TARGET_NOT_VISIBLE`, `LAYER_NOT_FOUND`                                 | Re-inspect the actual document and current selectors                                         |
| `UNSUPPORTED_ROOT`                                                                          | Choose a connected component below body, outside a canvas, with an appropriate parent        |
| `DOM_CONTEXT_CHANGED`, `CONTAINING_BLOCK_CHANGED`, `LAYOUT_CHANGED`                         | Inspect details and choose an existing enclosing boundary or correct the intended page state |
| `IMAGE_NOT_READY`, `MEDIA_NOT_READY`                                                        | Wait for the actual resource/frame to become usable                                          |
| `IMAGE_NOT_READABLE`, `MEDIA_NOT_READABLE`, `CANVAS_NOT_READABLE`, `CSS_IMAGE_NOT_READABLE` | Use readable resources; no renderer bypass is supplied                                       |
| `IFRAME_UNSUPPORTED`                                                                        | Work in the iframe's own document                                                            |
| `TOO_MANY_LAYERS`, `TEXTURE_TOO_LARGE`                                                      | Select coarser/smaller components or change output limits/scale                              |
| `CAPTURE_IN_PROGRESS`                                                                       | Wait for the active capture rather than borrowing the DOM twice                              |
| `RESTORE_CONFLICT`, cleanup `AggregateError`                                                | Inspect application changes; distinguish capture and restoration failures                    |
| `UNSUPPORTED_SCHEMA`, invalid/missing assets                                                | Supply a newly captured schema-2 result and all declared PNGs                                |

The API deliberately has no screenshot fallback, CDP transport, page-edit presets or translation options. Page editing and unsupported-context decisions remain with the Agent.
