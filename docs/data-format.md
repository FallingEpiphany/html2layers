# Capture data, schema 2

The core ZIP is a data package:

```text
capture.zip
├── layers.json
└── layers/
    ├── layer-000.png
    ├── layer-001.png
    └── ...
```

`captureAndDownload()` is the browser-first path: load the SDK by URL, call it in the target document, and receive a small delivery receipt while the browser downloads the archive. `capture()` remains available for the full manifest and PNG data URLs in memory. `saveCapture()` also writes those files unpacked beside `capture.zip`. Consumer renders, Agent edit notes and verification reports are separate artifacts.

The exact TypeScript contract is [`src/types.ts`](https://github.com/FallingEpiphany/html2layers/blob/main/src/types.ts).

With `fragments` enabled, the JSON adds a parallel `fragments.items[]` collection and the ZIP adds `fragments/fragment-*.svg`, plus `.png` only when requested. Whole layers are unchanged. See [grapheme/SVG data, flow ordering and animation paths](fragments.md).

## Optional Blender delivery ZIP

With `{ blender: true }`, browser export adds three files to the same layer data:

```text
layers-blender.zip
├── layers.json
├── layers/layer-*.png
├── import_blender.py
├── BLENDER.md
└── LICENSE.html2layers
```

This is an explicit delivery format, not a Blender process or a new capture schema. The default data ZIP remains PNG/JSON only.

## Identity and source

The manifest records `schema: "html2layers/2"`, native engine, creation time, source document URL/title/path, viewport and device pixel ratio, document scroll, and root viewport rectangle.

Each layer has an ID, selected parent ID, order, name, DOM path and tag. `parentId` points to the nearest selected ancestor, not necessarily the immediate DOM parent. `order` follows DOM preorder, not a guarantee of CSS paint order.

The normalized array is a tree representation through IDs, not a claim that all objects are siblings. A child points to its nearest selected ancestor. A root-plus-components capture can therefore be shallow, while explicitly selecting intermediate containers yields deeper parent relationships. There is no duplicate nested `children` tree.

The current Blender consumer converts these links to real object parenting and packs textures into the exported scene. Parenting follows IDs even when the input array is not in parent-first order.

`domPath` records provenance and may change on a future page load. `text` is trimmed DOM `textContent`, truncated to 500 characters; hidden descendant text can remain in it. Neither field is a durable selector, OCR output or proof of pixel visibility.

The source URL identifies the document. It does not mean its current text is identical to the publicly hosted version: an Agent may have edited the local page first. Keep any desired edit log beside the package, owned by the Agent.

## Coordinate systems

| Field                       | Units and interpretation                                                                |
| --------------------------- | --------------------------------------------------------------------------------------- |
| `geometry.viewportRect`     | CSS pixels in the viewport; original transformed axis-aligned `getBoundingClientRect()` |
| `geometry.relativeRect`     | Same AABB, subtracting only root viewport x/y                                           |
| `geometry.nativeBorderBox`  | Native local dimensions before the selected source's own CSS transform                  |
| `texture.width`, `height`   | Actual PNG pixel dimensions, including padding and integer rounding                     |
| `texture.pixelsPerCssPixel` | Requested output scale                                                                  |
| `texture.origin`            | Sample origin in the source element's local CSS coordinates                             |
| `texture.padding`           | CSS pixels around the local source box                                                  |
| `texture.localRect`         | Full local sampling rectangle, including padding                                        |

For an untransformed 120 × 40 CSS-pixel component at viewport `(140, 120)`, with root origin `(100, 80)`, scale 2 and padding 8, the geometry/texture excerpt is:

```json
{
  "geometry": {
    "viewportRect": { "x": 140, "y": 120, "width": 120, "height": 40 },
    "relativeRect": { "x": 40, "y": 40, "width": 120, "height": 40 },
    "nativeBorderBox": { "width": 120, "height": 40 }
  },
  "texture": {
    "file": "layers/layer-001.png",
    "width": 272,
    "height": 112,
    "pixelsPerCssPixel": 2,
    "padding": 8,
    "origin": { "x": -8, "y": -8 },
    "localRect": { "x": -8, "y": -8, "width": 136, "height": 56 },
    "coordinateSpace": "element-local-before-transform"
  }
}
```

For a rotated node, `viewportRect.width/height` can differ from `nativeBorderBox`. Preserve the raw transform and origin separately. Do not stretch the PNG to the transformed AABB or infer that its transparent padding is a viewport offset. Fractional source sizes can round the PNG dimensions upward.

The package does not fit coordinates from a rendered reference or precompute a cumulative ancestor transform matrix. After an Agent translates or hides content, all DOM positions refer to the resulting page layout.

## Effects and ancestry

`effects` records opacity, blending, filters, masks/clipping, overflow, radius, shadows, backgrounds, transform/origin, individual transform properties, perspective, isolation, position and z-index.

| Treatment                                    | Interpretation                                                                          |
| -------------------------------------------- | --------------------------------------------------------------------------------------- |
| Own `opacity`, `filter`, `ownClip`: `baked`  | Included by native drawing; do not apply again                                          |
| Own `transform`: `recorded`                  | Original CSS remains metadata; selected own transform is cleared while sampling locally |
| `mixBlendMode`, `backdropFilter`: `recorded` | External backdrop cannot be assumed part of the detached image                          |
| `ancestors`: `recorded`                      | Ancestor rectangles, raw CSS and scroll remain separate                                 |

Effects of unselected descendants retained inside a native component stay in that component's pixels. Select a clipping container to preserve its complete clipped subtree. Selecting an inner node instead can leave ancestor clipping to the consumer and produces a warning.

Automatic `independent` selection stops at natural clipping components. `composite` retains the outermost native effect subtree and does not rescan its inner groups. Explicit descendant selectors cannot force an inner split through an atomic outer group in composite mode.

Ancestor entries include original DOM path, selected layer reference if any, viewport AABB, raw effects and scroll offsets. There is no stored cumulative world matrix.

Directly selected video nodes can record current time/paused state. A coarser component containing a video can have `media: null`; that field is not a complete media inventory or synchronization guarantee.

## Intervention and warnings

`intervention.method` is `state-preserving-original-dom`. Its adaptations describe capture-owned used-size pins, same-URL anonymous CORS image loads and selected own-transform resets. `restored: true` on a successful capture means these interventions were restored to the invocation baseline, including any prior Agent edits.

Warnings identify separately recorded backdrop or ancestor-clip dependencies. Absence of warnings is not proof of universal pixel equivalence. Context guards can explicitly reject incompatible components, and dynamic applications can update during capture.

## Version and consumer boundary

Current writers reject schema 1. The historical schema-1 consumer remains in the [source repository](https://github.com/FallingEpiphany/html2layers/tree/main/legacy/blender-schema-1), outside the npm package. Old PNGs must not be relabelled as a new schema-2 capture.

A consumer owns compositing, blend/backdrop policy and any 3D arrangement. Display-only exploded depth is not original CSS z-index. A consumer preview is not a capture prerequisite or a substitute for an original-page fidelity comparison.
