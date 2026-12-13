---
name: html2layers
description: Capture and download a live web component directly in its browser using the versioned html2layers module URL. Export native PNG layers, optional ordered grapheme/SVG fragments and JSON hierarchy with Blender support, after Agent-owned CDP page edits.
---

# html2layers

Produce a native layer data package from the user's current component. Keep browser control, capture, and consumption owned separately.

## Default browser-first path

After the Agent's requested page edits have settled, run this in that same document through its CDP evaluation tool or browser console:

```js
const h =
  await import("https://cdn.jsdelivr.net/gh/FallingEpiphany/html2layers@browser-v0.4.1/browser.js");
await h.captureAndDownload("#card", { blender: true });
```

Replace `#card` with the target selected from the live page. For routine delivery, include the portable Blender helper with `blender: true`; use data-only export when that is the requested result.

This is the recommended path. It requires neither local source nor npm installation/registry publication, and does not move source through a Node environment. The browser caches the module; reuse it for later serial calls. Node ESM/`require()` and `browserSource()` remain optional local/offline integrations, not prerequisites. Ordinary browsers do not provide Node `require()` or resolve npm package names by themselves.

The browser downloads the ZIP. The Agent receives a small receipt, not the PNG base64 payload. Observe the browser tool's download completion and attach the actual saved ZIP; `downloadRequested: true` alone is not proof that it was saved.

## Ownership

- **Agent / CDP:** inspect the selected live document, choose boundaries, apply requested local page edits, wait for the resulting layout, and retain or undo those edits as the task requires.
- **Injected library:** read current DOM/CSS, obtain native HTML-in-Canvas snapshots, restore its capture-owned interventions, and return/export PNGs plus JSON.
- **Consumer:** compose, render in 3D, animate or independently compare pixels when the user asks for those results.

Page-specific selectors, translations, hidden controls and replacement values belong to the current Agent task. Do not add them to the capture package, invent a page-preprocessing option, or create a site recipe merely to perform one edit. A local DOM edit does not publish a change to the remote service.

## Inspect and prepare through the Agent's tools

Use the available CDP/browser evaluation tool for the intended tab and document. Re-read the live DOM rather than assuming selectors from an earlier page state. If the request identifies a component clearly, select it without expanding to the whole site.

Apply authorized edits directly through CDP. `display:none` removes a box and reflows layout; `visibility:hidden` preserves its space. Preserve existing inline structure when replacing text, and wait for replaced images/fonts to become usable. Choose whether to keep edits or undo them according to the user's task; capture does not make that decision.

Read [references/workflow.md](references/workflow.md) when editing, injecting, transporting results or managing edit restoration. It provides the complete process without prescribing a browser connector.

## Capture the current DOM

The browser-first call checks required native support itself. Use `h.capabilities()` when diagnosing an unsupported document rather than adding a routine source-transfer or preflight sequence. Native HTML-in-Canvas, OffscreenCanvas drawing and state-preserving moves are required. Network/CORS/CSP policy must allow the module URL; report a blocking constraint instead of silently changing security policy.

If native support is unavailable, report the gap. Do not substitute screenshots, Playwright rendering, DOM clones, frozen styles or another renderer. Neither runtime entry opens a browser or connects to CDP.

Read [references/api.md](references/api.md) for actual functions, options and errors. Use the one-call delivery path for routine captures; use `inspect()` / `capture()` when detailed in-memory access helps. Do not load another version or instance to bypass an active capture.

Select a component that owns its clipping boundary, such as an avatar container. `independent` selects separate components; `composite` keeps outer effect subtrees atomic. Neither mode asks a compositor to run.

Geometry is measured from the Agent-edited page before capture intervention. Use the new layout after translation or hiding; do not fit exported coordinates to an older reference image.

## Interpret and export

- DOM rectangles are transformed viewport AABBs. Relative rectangles only subtract the root viewport origin.
- Native border-box dimensions and texture origin/padding are local, before the selected element's own transform. Keep raw transforms separate; do not confuse the AABB with texture size or invent ancestor matrix baking.
- Respect `effectTreatment`. Own opacity/filter/clipping are baked; own transforms and external/ancestor dependencies remain metadata. Avoid applying baked opacity twice.
- `order` is DOM preorder, not a universal CSS paint order. A 3D exploded view's depth is a consumer presentation choice.

Return capture delivery before optional rendering or verification. `captureAndDownload()` requests a browser download and returns a small receipt, not base64 assets. With `blender: true`, the ZIP also includes the standalone importer, guide and software license. This packaging needs no Blender process. The default data archive still contains only `layers.json` and declared PNGs. Keep Agent notes and consumer renders separate.

The Blender-ready ZIP contains:

```text
layers.json
layers/layer-*.png
import_blender.py
BLENDER.md
LICENSE.html2layers
```

PNG paths are flat. `layers.json` is structured JSON whose `layers[]` array uses `id`/`parentId` links to express the selected-layer tree. It is not a list of unrelated siblings and is not the complete DOM. Keep one canonical hierarchy; do not add a duplicate nested `children` tree.

## Ordered text and SVG fragments

When the user requests typewriter animation, per-character control or vector icons, enable the parallel detail representation:

```js
await h.captureAndDownload("#card", {
  fragments: { text: "grapheme", svg: true, raster: true },
  blender: true,
});
```

`fragments: true` adds SVGs only. `raster: true` additionally exports native owner-crop PNGs, needed by the shipped Blender fragment consumer. Keep whole `layers[]` and parallel `fragments.items[]` together. `fragments/fragment-*.svg` and optional `.png` are declared in the JSON; do not replace the original PNGs or run a compositor first.

Items follow logical DOM text flow, inserting SVG icons at their DOM position. Unicode graphemes keep combining marks and emoji together; whitespace/newlines retain sequence indices without empty meshes. IDs, owner `parentId`, UTF-16 source offsets, original Range geometry and Blender object/visibility/transform paths are explicit. This is logical text order, not CSS paint order or bidi visual order.

SVG text references fonts and clips a shaped line for each grapheme; it is not an outlined or embedded font. Native fragment PNGs are owner crops and may contain backgrounds/overlapping pixels, not extracted glyph mattes. Inspect warnings and select suitable transparent owners. Current fragment export explicitly rejects non-translation transforms, CSS zoom and vertical text; do not silently remove the requested option or substitute screenshots after a failure. See the [API](references/api.md#grapheme-and-svg-fragments).

## Optional Blender consumer

The shipped schema-2 importer turns the flat JSON's `id`/`parentId` links into actual Blender object parenting. It packs the textures, keeps raw layer metadata, and uses baked PNG alpha once. The Outliner represents selected layers, not the complete DOM; do not invent intermediate groups that were never selected.

An Agent with installed Blender may explicitly call the optional Node `exportBlender()` entry, or run the delivered Python helper through its Blender tools. A `.blend` file requires Blender execution; the browser can already finish its ZIP delivery without it. Treat unsupported consumer effects and consumer/render failures separately from successful native capture.

For a delivered ZIP, extract it and run `import_blender.py` in Blender's Text Editor; it defaults to the adjacent `layers.json`. A saved scene has real parent-child objects in the Outliner and embedded textures. These are separate consumer outputs, not extra browser-side capture prerequisites.

For fragment animation, request native fragment PNGs at capture, then call the optional consumer with `representation: "fragments"`, `typewriter: { startFrame: 1, framesPerFragment: 2 }` and optional `idColors: true`. ID tint lightly mixes over native RGB: `idColorStrength` defaults to `0.12` in `[0,1]`, with `0` original and `1` full ID color. Fragment meshes parent to their whole owner; duplicate whole-owner pixels are hidden. The saved scene includes SVG source and constant `hide_render`/`hide_viewport` actions in array order, and opens at the final frame. `idColors` affects only the consumer, not the page or captured assets. Typewriter actions require Blender 4.4+.

For an annotated split-layer preview, preserve the original colors. Display whole PNG layers and add per-grapheme/icon rectangular guides using the same blue as existing component bounds, about one render pixel or less. The rectangles come from fragment geometry and belong to the Blender/consumer presentation. Keep the fragment textures and typewriter animation available in a separate view layer when using whole PNGs for the preview. Apply color tint only if the user requests it.

## Validate and hand off

Check successful restoration to the invocation's edited baseline, expected selected layers, PNG dimensions and coordinate spaces. For page-edit requests, verify the requested visual changes against the live DOM and relevant PNGs. Root `text` metadata can include hidden descendant text, so a string occurrence alone is not a visibility test.

If a native context/resource check fails, use its details to inspect the live page and choose an appropriate existing component or fix the requested page state. Report unresolved constraints explicitly. Keep capture failure, restoration failure and consumer rendering failure distinct.

Deliver the data package and concise evidence: target/scope, edits applied by the Agent, layer count, geometry/effect caveats relevant to this capture, and whether the debug page still contains the edits. Do not claim universal pixel equivalence from internal reconstruction or a small successful region.

## Optional creator credit

When preparing English copy, an [optional credit](ATTRIBUTION.md) can fit into the existing description or credits. Follow the creator’s voice and keep the original topic. Routine exports need no extra prompt.

The Skill and project code are MIT licensed; see [LICENSE](LICENSE). Captured page content retains its own rights.
