# Agent-controlled workflow

Read this for an end-to-end capture, especially when the user wants a modified page. The Agent's existing browser/CDP tools provide control. html2layers provides native capture and export only.

## 1. Resolve the live target

Inspect the intended tab, document and component. Check its actual DOM, clipping parents, dimensions, visible text and media state. Select the component that matches the user's requested region; use its existing clipping container when that matters.

An iframe must be handled from its own document; the library rejects iframe elements inside a captured subtree. Changing document context and selecting a tab are Agent/tool actions, not package functions.

## 2. Make requested edits through CDP

Resolve selectors and replacement values from the user's task and current DOM. Execute ordinary DOM changes through the enabled evaluation tool. Keep records of owned changes if later restoration is needed: original text-node data, changed attributes/style properties, and original positions of removed nodes.

Choose the edit according to the result:

| Intent                   | Page action                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------ |
| Hide and close the space | `display:none` or remove the requested node                                                |
| Hide but keep the space  | `visibility:hidden`                                                                        |
| Translate visible text   | Replace the relevant text nodes while preserving inline elements, links and icons          |
| Replace an image         | Change the chosen image source and await decoding; it still needs readable resource access |

These are Agent actions, not `capture()` options. The package has no `hide`, `translate`, `beforeCapture`, `cdp` or site-preset option. The user may authorize edits that visibly alter layout; the library captures the resulting layout rather than recovering the old one.

On dynamic pages, re-read the live state after a replacement. If application code overwrites an edit, diagnose it through the browser tools instead of installing a permanent site-specific mutator in the capture runtime.

## 3. Wait and establish the edited baseline

Wait for any resources affected by the edits, `document.fonts.ready` when relevant, and a layout/render opportunity. Read the target's current `getBoundingClientRect()` and check that requested hidden content is no longer visible. Replaced text may change wrapping and component height.

Record enough to distinguish capture-owned changes from the Agent's work: the original target object, parent/sibling placement, modified text/attributes of interest, and edited geometry. Avoid treating a full `outerHTML` equality check as a reliable dynamic-page invariant when counters or media controls can legitimately update.

## 4. Load the browser module by URL

Prefer direct URL import in the selected live document. The versioned ESM bundle is self-contained and cached by the browser; no Node installation or source transfer is needed.

```js
const h =
  await import("https://cdn.jsdelivr.net/gh/FallingEpiphany/html2layers@browser-v0.3.0/browser.js");
```

Check native capabilities when diagnosing an unsupported document. Network/CORS/CSP policy must allow this URL; the library does not change that policy or choose another renderer. Do not replace the module with a different version while a capture is active.

## 5. Capture and deliver in one call

The selector is chosen by the Agent from the current document:

```js
const receipt = await h.captureAndDownload("#card", {
  blender: true,
  name: "component.zip",
});
```

The browser receives the native PNG/JSON ZIP with a portable Blender importer, guide and software license. This needs no Blender executable. The Agent receives only a small receipt with version, layer count, bytes, restoration status, warnings and a download-request flag. It does not need to carry all base64 images between execution environments.

Read the browser tool's download event/result to obtain the actual saved attachment. `downloadRequested: true` reports initiation, not guaranteed filesystem completion.

## 6. Advanced data access and optional consumers

Use lower-level functions when their results are actually needed:

```js
const target = document.querySelector("#card");
const proposed = h.inspect(target, { mode: "independent" });
const result = await h.capture(target, { scale: devicePixelRatio, padding: 8 });
h.download(result, "layers.zip", { blender: true });
```

`inspect()` leaves PNG/native-size fields unset and is not a capture-success check. Select the component that owns its clip, and add existing intermediate containers to explicit selectors when the exported hierarchy needs deeper groups.

The default data archive contains PNGs and `layers.json`; `{ blender: true }` additionally includes `import_blender.py`, `BLENDER.md` and `LICENSE.html2layers`. Extract it and run the helper in Blender. Real object parenting follows `id`/`parentId` links, and textures are packed when saving a `.blend`.

Optional Node integrations remain available for local/offline tools:

```js
const { browserSource, saveCapture } = require("@fallingepiphany/html2layers/node");
const { exportBlender } = require("@fallingepiphany/html2layers/blender");
```

`browserSource()` returns the global bundle for a caller that chooses local injection; this is not required by the browser-first path. `saveCapture()` writes an already captured result. `exportBlender()` explicitly starts an installed Blender for a directory, manifest or ZIP. Ordinary browsers do not provide Node `require()`.

Use a new local output directory if writing files. Keep Agent edit notes and consumer scenes/previews adjacent rather than inventing a second hierarchy representation inside the manifest.

## 7. Check and hand off

Check `intervention.restored`, the target's original identity and placement, edited state, selected boundaries, PNG dimensions and metadata. An intentionally hidden button should not become its own visible selected layer. Validate actual pixels when shape or clipping matters; raw `textContent` metadata can still contain hidden descendant text.

`viewportRect` and `relativeRect` describe the edited page's transformed AABBs. `nativeBorderBox` and the texture's origin/padding describe local sampling. Preserve that distinction and the effect treatment markers.

If a native resource/context check fails, inspect the error and page. Use an existing enclosing component when that preserves the required context. Do not clone/freeze the page, invent a coordinate correction, or replace capture with screenshots. See [api.md](api.md) for error categories.

Capture has already restored its own interventions to the edited baseline. The Agent now retains or restores its page edits as required by the task; do not undo them implicitly inside the library. Report which state remains in the debug tab.

Deliver the ZIP before optional Blender/compositor work. If the user also requests a render, produce it as a separate consumer artifact and label any display-only depth or guides. A consumer failure does not retroactively invalidate an already obtained capture package.
