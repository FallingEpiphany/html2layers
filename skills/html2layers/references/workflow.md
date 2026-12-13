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

## 4. Inject the generic library

For a packaged global bundle, obtain its text in Node:

```js
import { browserSource } from "@fallingepiphany/html2layers/node";
const source = await browserSource();
```

Transport `source` using the Agent's available CDP evaluation tool into the same selected document. No connection helper is supplied by html2layers. Reuse the loaded instance for serial captures.

In that document:

```js
const support = HTML2Layers.capabilities();
if (!support.native || !support.statePreservingMove) {
  throw new Error("Required native APIs are unavailable in this document");
}
```

Do not install a different rendering path if this check fails. A browser configured for development testing does not establish support in the user's current tab.

## 5. Inspect and capture

The following `#card` is a caller-selected example, not a package-owned selector:

```js
const target = document.querySelector("#card");
const proposed = HTML2Layers.inspect(target, { mode: "independent" });
const result = await HTML2Layers.capture(target, {
  mode: "independent",
  scale: devicePixelRatio,
  padding: 8,
});
```

Use explicit layer selectors when the requested boundaries are known. The root is always included. `inspect()` has no PNGs and leaves native texture measurements unset; it is not evidence that capture succeeded.

Native capture temporarily borrows the original DOM. It may pin a changed used dimension, request an image at the same URL with anonymous CORS, or clear a selected own transform during local sampling. These recorded interventions are the library's work. They are separate from the Agent's content edits.

## 6. Retrieve and save data

Transport the returned JSON-compatible `result` through the Agent's evaluation tool. For larger results, use that tool's supported file-result mechanism instead of putting base64 assets into a chat message.

Browser output:

```js
HTML2Layers.download(result, "layers.zip");
```

Or, after receiving the result in Node:

```js
import { saveCapture } from "@fallingepiphany/html2layers/node";
await saveCapture(result, "./new-capture-output");
```

Use a new directory: the writer validates declared asset paths but does not remove old files from a reused destination. The core ZIP contains `layers.json` and `layers/*.png`. Agent edit logs and consumer renders can be adjacent files.

## 7. Check and hand off

Check `intervention.restored`, the target's original identity and placement, edited state, selected boundaries, PNG dimensions and metadata. An intentionally hidden button should not become its own visible selected layer. Validate actual pixels when shape or clipping matters; raw `textContent` metadata can still contain hidden descendant text.

`viewportRect` and `relativeRect` describe the edited page's transformed AABBs. `nativeBorderBox` and the texture's origin/padding describe local sampling. Preserve that distinction and the effect treatment markers.

If a native resource/context check fails, inspect the error and page. Use an existing enclosing component when that preserves the required context. Do not clone/freeze the page, invent a coordinate correction, or replace capture with screenshots. See [api.md](api.md) for error categories.

Capture has already restored its own interventions to the edited baseline. The Agent now retains or restores its page edits as required by the task; do not undo them implicitly inside the library. Report which state remains in the debug tab.

Deliver the ZIP before optional Blender/compositor work. If the user also requests a render, produce it as a separate consumer artifact and label any display-only depth or guides. A consumer failure does not retroactively invalidate an already obtained capture package.
