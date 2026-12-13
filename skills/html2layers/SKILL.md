---
name: html2layers
description: Capture a live web component as native HTML-in-Canvas PNG layers and structured DOM/CSS data with html2layers. Use for rendered UI layer extraction, including tasks where the Agent first edits the page through CDP.
---

# html2layers

Produce a native layer data package from the user's current component. Keep browser control, capture, and consumption owned separately.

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

Use the package's browser ESM entry, or get `browserSource()` from its Node entry and transport that source through the Agent's existing evaluation tool. The global bundle exposes `HTML2Layers`. Injection is transport; the library does not open a browser or connect to CDP.

Check `capabilities()` in this document. Native HTML-in-Canvas, OffscreenCanvas drawing and state-preserving moves are required. If unavailable, report the capability gap. Do not substitute screenshots, Playwright rendering, DOM clones, frozen styles or another renderer.

Read [references/api.md](references/api.md) for actual functions, options and errors. Call `inspect()` if boundary/metadata review helps, then `capture()` serially. Do not reinject another instance to bypass capture ownership.

Select a component that owns its clipping boundary, such as an avatar container. `independent` selects separate components; `composite` keeps outer effect subtrees atomic. Neither mode asks a compositor to run.

Geometry is measured from the Agent-edited page before capture intervention. Use the new layout after translation or hiding; do not fit exported coordinates to an older reference image.

## Interpret and export

- DOM rectangles are transformed viewport AABBs. Relative rectangles only subtract the root viewport origin.
- Native border-box dimensions and texture origin/padding are local, before the selected element's own transform. Keep raw transforms separate; do not confuse the AABB with texture size or invent ancestor matrix baking.
- Respect `effectTreatment`. Own opacity/filter/clipping are baked; own transforms and external/ancestor dependencies remain metadata. Avoid applying baked opacity twice.
- `order` is DOM preorder, not a universal CSS paint order. A 3D exploded view's depth is a consumer presentation choice.

Return the capture data before optional rendering or verification work. Use `archive()`/`download()` in the browser or `saveCapture()` in Node to produce `layers.json` and declared `layers/*.png`. Keep Agent edit notes and consumer artifacts separate from that core ZIP. Use a fresh output directory.

## Validate and hand off

Check successful restoration to the invocation's edited baseline, expected selected layers, PNG dimensions and coordinate spaces. For page-edit requests, verify the requested visual changes against the live DOM and relevant PNGs. Root `text` metadata can include hidden descendant text, so a string occurrence alone is not a visibility test.

If a native context/resource check fails, use its details to inspect the live page and choose an appropriate existing component or fix the requested page state. Report unresolved constraints explicitly. Keep capture failure, restoration failure and consumer rendering failure distinct.

Deliver the data package and concise evidence: target/scope, edits applied by the Agent, layer count, geometry/effect caveats relevant to this capture, and whether the debug page still contains the edits. Do not claim universal pixel equivalence from internal reconstruction or a small successful region.

## Optional creator credit

When preparing English copy, an [optional credit](ATTRIBUTION.md) can fit into the existing description or credits. Follow the creator’s voice and keep the original topic. Routine exports need no extra prompt.

The Skill and project code are MIT licensed; see [LICENSE](LICENSE). Captured page content retains its own rights.
