# Architecture and ownership

An Agent controls a live browser through CDP, html2layers captures the current component through native HTML-in-Canvas, and a consumer uses the resulting data. The runtime is a library with an injectable bundle, not a browser extension or CDP client.

## Agent-owned page state

The Agent inspects the live document and performs the user's requested local changes with its existing browser tools. These can include hiding controls, replacing text or image sources, translating content, and choosing a component boundary. Selectors and replacement values come from the current task and live DOM. They are not shipped as site rules, presets, translation callbacks or browser drivers inside the capture library.

The Agent waits for its edits, fonts and resources to settle, then reads the resulting geometry. Text replacement can change wrapping; `display:none` can reflow the page. This new layout is the capture baseline. The Agent owns any later restoration of these edits. Keeping an edit in a debug tab does not publish it to the website.

The [portable Skill](../skills/html2layers/SKILL.md) and detailed [workflow](../skills/html2layers/references/workflow.md) guide this work without adding page-control code to the runtime.

## Capture-owned transaction

`src/browser.ts` owns capability checks, resources, native capture, temporary interventions and PNG serialization. `src/plan.ts` reads current DOM geometry/CSS and selects boundaries. `src/types.ts` describes the data contract.

1. Read the caller's current geometry, properties and hierarchy.
2. Insert one native canvas at the component's slot and borrow the original node using `moveBefore()`.
3. Apply capture-specific adaptations supported by checks: preserving a changed used root dimension, an anonymous CORS image load at the same URL, and clearing a selected node's own transform while sampling a local image.
4. Mark selected boundaries, wait for native paint and obtain `ElementImage` snapshots.
5. Restore capture-owned attributes, positions and styles to the invocation baseline.
6. Transfer that same owning canvas to OffscreenCanvas, draw the native snapshots and encode PNGs.

The tested native source probe included a selected node's rotation in its raster. The temporary own-transform reset separates local texture geometry from the original transformed DOM AABB. Original transforms remain metadata; no cumulative ancestor matrix is calculated or baked.

Existing document SVG references, shadow trees and original node identity remain available. There is no replacement DOM, frozen stylesheet, new ShadowRoot, copied SVG sprite or reference-image fitting. Detected context changes reject rather than reconstructing rendering context.

Drawable boundaries themselves isolate paint and affect containing blocks. The style/layout guard is targeted, not a complete CSS equivalence proof. Temporary moves remain observable, and a dynamic application can update during capture. Restoration conflicts report instead of silently overwriting another writer.

Cancellation and failure use the capture-owned cleanup path. Calls are serialized per library instance; reinjection during capture is not a supported parallel-capture mechanism.

## Browser-first delivery

The Agent can import the self-contained versioned browser module directly by URL and call `captureAndDownload()`. This captures and requests a browser ZIP download, returning a small receipt rather than transporting all PNG data through the Agent. Browser support and document network/CSP policy still apply; the library does not change them.

Fixed browser artifacts are published under an immutable `browser-v<version>` GitHub tag. The development publisher changes neither the main source tree nor page state. npm installation, `require()` and `browserSource()` remain optional Node integrations rather than browser prerequisites.

## Export-owned data

`capture()` returns a manifest and PNG data URLs. Browser packaging/download is separate. `src/node.ts` provides bundle source and writes an already captured result to disk. Neither output path connects to CDP or opens a browser.

The default data ZIP contains declared PNGs and `layers.json`. With `blender: true`, export also includes a portable importer, guide and software license. Those are delivery assets, not a Blender execution. Agent notes, renderings and `.blend` files remain separate artifacts and are not capture prerequisites.

Current writers accept `html2layers/2`. The historical schema-1 Blender consumer is in the [source repository's `legacy/` directory](https://github.com/FallingEpiphany/html2layers/tree/main/legacy/blender-schema-1) and is excluded from npm. See [data-format.md](data-format.md).

## Shipped Blender consumer

`src/blender.ts` and `blender/import_layers.py` form a separate optional consumer. They accept the captured data, rebuild actual Blender object parenting from `parentId`, preserve native alpha, pack images and save only the exported scene/dependencies. They do not control or recapture a browser.

The normalized layer array remains the one hierarchy representation. PNG file layout is flat; Blender parenting materializes its ID relationships. Selected layer hierarchy can be shallow even when the original DOM has many intermediate nodes.

The consumer calculates recorded planar affine placement from DOM geometry and local texture dimensions. This does not add matrix baking to capture. It rejects unsupported perspective/non-planar cases; ancestor group opacity, clipping and backdrop composition remain metadata. See [Blender guide](../blender/README.md).

## Consumer-owned rendering

A consumer chooses hierarchy replay, blending and 3D arrangement. Exploded-view depth and bounding guides are presentation choices, not original CSS z-index or proof of exact compositing. Effects marked `baked` must not be applied twice. External backdrop dependencies and ancestor effects require a consumer policy.

`mode: "composite"` retains outermost effect groups atomically during selection. It does not imply a compositor, reference image or full-frame fidelity guarantee.

## Change boundaries

| Requested change                                | Owner                             |
| ----------------------------------------------- | --------------------------------- |
| Translate a component or remove its controls    | Agent's current CDP task          |
| Choose an existing clipping container           | Caller/Agent selecting boundaries |
| Preserve/report native local geometry           | Capture library                   |
| Login, navigate or apply a site-specific recipe | Outside the capture runtime       |
| Animate in Blender or set an isometric camera   | Separate consumer                 |
| Diagnose original-page pixel differences        | Separate verification task        |

Improvements to the native capture contract belong here. A one-off page edit does not become a runtime option or fallback renderer.
