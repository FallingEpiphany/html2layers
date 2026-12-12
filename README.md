# html2layers

[中文说明](README.zh-CN.md)

Capture a live HTML component as transparent PNG layers, a structured scene, and a bound native composite. Import the textures into Blender for motion graphics.

**Browser-native HTML-in-Canvas only.** Capture, texture readback, composition, and ZIP download run inside the page. No screenshot engine, server renderer, or browser automation adapter is shipped. A browser controller may inject the same script; it is transport, not a rendering backend.

This is an experimental implementation, not a lossless export of arbitrary browser paint commands. The native API requires drawable nodes to be descendants of their canvas. A frozen rendering copy is prepared without moving the original nodes. Introducing drawable boundaries can change isolation, containing blocks, clipping, and pixel alignment. Those effects must be measured, not assumed away.

## Install

From a checkout:

```sh
npm ci
npm run build
npm pack
# In a consuming project:
npm install /path/to/fallingepiphany-html2layers-0.1.0.tgz
```

The package is prepared for the npm registry, but a registry publication is separate from creating the open-source repository.

## Capture in the page

```ts
import { capture, download } from "@fallingepiphany/html2layers";

const result = await capture("#card", {
  mode: "independent",
  scale: devicePixelRatio,
  padding: 12,
  layers: [
    { selector: ".avatar", name: "Avatar" },
    { selector: ".title", name: "Title" },
    { selector: ".media", name: "Media" },
    { selector: ".actions", name: "Actions" },
  ],
});

download(result, "card.zip");
```

Without `layers`, an experimental semantic splitter selects visible text, images, SVGs, media, controls, and effect boundaries. Explicit component boundaries provide more control over a large third-party page.

For direct injection, load `dist/browser.global.js`, then call:

```js
const result = await HTML2Layers.capture(document.querySelector("#card"));
HTML2Layers.download(result);
```

`@fallingepiphany/html2layers/node` provides `browserSource()` and `saveCapture(result, directory)` for loading the bundle and saving an already captured result. It does not connect to or control a browser.

## Output and switches

| Output               | Meaning                                                                                             |
| -------------------- | --------------------------------------------------------------------------------------------------- |
| `layers/layer-*.png` | Detached RGBA textures, with ancestor rounded/rectangular clipping baked in                         |
| `scene.json`         | Source geometry, hierarchy, texture placement, effects, group reasons, warnings, and measured error |
| `composite.png`      | Bound native render, captured before introducing child drawable boundaries                          |
| `reference.png`      | The same unsplit native render, used explicitly as the reconstruction reference                     |
| `reconstructed.png`  | Measured reconstruction from detached textures, including retained group opacity                    |
| `preview.html`       | Local layer visibility, effect toggles, and layer separation controls                               |

`mode: "independent"` records selected groups' opacity, blend, and filter effects as metadata and neutralizes them during isolated texture capture. Descendant effects inside an atomic texture remain baked. This is useful for independently animated Blender planes.

`mode: "composite"` retains effect subtrees as bound groups. Backdrop-dependent effects bind the capture component. The bound `composite.png` is always exported deliberately, in both modes; reconstruction errors never trigger an automatic replacement of the detached layers.

`alignToReference: false` disables sparse text/icon registration. By default, a small integer placement correction is accepted only when matching against the unsplit native image substantially improves the score. Any accepted shift is recorded per layer as `registration`; original DOM rectangles remain unchanged. This does not establish fidelity to the live page.

`crop: { x, y, width, height }` defines a target-relative viewport in CSS pixels. `scale` defines texture pixels per CSS pixel. Source rectangles, canvas-grid dimensions, and texture placement use explicitly different units. Textures include pixel-aligned `x`/`y` origins to avoid a second resampling during reconstruction.

Media playback is left alone by default. `freezeMedia: true` temporarily pauses playing target videos and attempts to resume them after cleanup. The captured video is a single readable frame, not a downloaded video asset.

## Fidelity and unsupported cases

- Requires native `drawElementImage` and `requestPaint`. An unsupported browser fails with `NATIVE_UNAVAILABLE`.
- Same-document SVG sprites and open shadow trees are copied into the rendering context. Ancestor clipping is retained separately from the image node's own styles.
- Cross-origin images are fetched through ordinary CORS rules and inlined by page JavaScript. A denied request or unreadable media frame fails explicitly; no alternate capture engine is used.
- CSS perspective/3D transforms, cross-document iframes, and detached descendants of arbitrary CSS clip paths are currently rejected. Select an eligible whole clipped component as an atomic layer when appropriate.
- Closed shadow DOM and arbitrary native/custom-control internals cannot be assumed to survive cloning.
- Complex paint order, mask semantics, filters, and blend modes are not universally reproduced by the detached-layer Canvas compositor. Retain their native bound composite and inspect the recorded errors.
- The reconstruction metric compares **the unsplit native copy with the detached reconstruction**. It is not a screenshot comparison and does not certify that the rendering copy matches the live page. Live-page checks are a separate development validation.

`changedPixelRatio` counts pixels with any channel differing by more than 8/255. `meanAbsoluteError` is the average absolute difference across RGBA channels, on a 0–255 scale. Both are measurements, not a pass certificate.

## Blender

```sh
blender --background --python blender/import_layers.py -- \
  /path/to/capture/scene.json \
  --output /path/to/capture.blend --animate
```

The importer creates a new scene, an orthographic camera, and an independently selectable textured plane per layer. Images are packed into the `.blend`. It includes an optional 90-frame separation/reassembly animation. It preserves CSS effect metadata on objects and applies opacity; Blender materials do not implement browser backdrop blending. Use the bound composite or already baked native groups for faithful layer stacking.

Add `--bound` to import `composite.png` as one bound plane.

## Development

```sh
python -m pip install -r requirements-dev.txt
npm ci
npm run format      # Prettier for TS/JS/JSON/HTML/Markdown/YAML; Black for Python
npm run check
```

Browser automation exists only in development tests. Tests exercise real native pixel output: circular clipping, SVG sprites, `display: contents`, group opacity, shadow DOM, tall-page crop units, failure cleanup, and output path validation. Local tests default to installed Edge; set `HTML2LAYERS_BROWSER=chromium` to use Playwright's installed Chromium channel.

See [the native API explainer](https://github.com/WICG/html-in-canvas) and [the browser's units documentation](https://developer.chrome.com/docs/web-platform/html-in-canvas/concepts?hl=en#sizing-and-units).

MIT licensed. Captured third-party page content is not relicensed by this project.
