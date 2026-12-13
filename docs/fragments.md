# Grapheme and SVG fragments

Whole native layers remain in `layers[]`. Opt in to a parallel detail representation:

```js
await h.captureAndDownload("#card", {
  fragments: { text: "grapheme", svg: true, raster: true },
  blender: true,
});
```

`fragments: true` enables text and SVG vectors with **no fragment PNGs**. The object form defaults to `{ text: "grapheme", svg: true, raster: false, maxFragments: 5000 }`. Set `text: false` for icons only, or `svg: false` for text only. The original layer PNGs are always retained. This option adds no browser-control or page-editing behavior.

## Files and parallel JSON

```text
layers.json
layers/layer-*.png          Original whole-layer native snapshots
fragments/fragment-*.svg    Visible graphemes and SVG icons
fragments/fragment-*.png    Only when fragments.raster is true
```

Schema 2 adds an optional sibling of `layers`, not a replacement for it:

```json
{
  "schema": "html2layers/2",
  "layers": [{ "id": "layer-001", "parentId": "layer-000" }],
  "fragments": {
    "schema": "html2layers/fragments/1",
    "order": "logical-dom-text-flow-not-visual-order",
    "segmentation": "unicode-grapheme",
    "items": [
      {
        "id": "fragment-00000",
        "parentId": "layer-001",
        "order": 0,
        "kind": "text",
        "text": "字",
        "animation": {
          "targetId": "fragment-00000",
          "sequence": 0,
          "blender": {
            "objectId": "fragment-00000",
            "visibilityPath": "hide_render",
            "viewportPath": "hide_viewport",
            "transformPath": "scale"
          }
        }
      }
    ]
  }
}
```

The example omits geometry/assets for brevity; [TypeScript types](https://github.com/FallingEpiphany/html2layers/blob/main/src/types.ts) are the complete contract. `parentId` references the nearest selected whole layer. `source` records the element DOM path, child-node index and UTF-16 start/end offsets. Each item is a Unicode grapheme, so surrogate pairs, combining marks and ZWJ emoji are not split into code units.

The array follows logical DOM text-node flow and inserts SVG icons at their DOM position. It is not sorted by x/y, CSS flex/grid order, bidi visual order or CSS paint order. Actual text-node newlines and whitespace remain in the array, with `rendered: false` and no assets when empty/collapsed. Block boundaries do not invent additional characters. These entries can still consume a typewriter timing step. Hidden subtrees and clipped accessibility-only labels are excluded. CSS pseudo-element content is not a DOM text node and is not included.

`geometry.viewportRect` comes from the original DOM Range or SVG element rectangle. `relativeRect` subtracts the capture root origin. `ownerLocalRect` subtracts the native owner origin only in a verified translation-only context. It is never derived from image matching or a transformed AABB scaled back into guessed local coordinates. Current fragment export explicitly rejects rotation, scale, skew, perspective, CSS zoom and vertical text; whole native capture without fragments remains available for those components.

## What the SVG and PNG mean

Text SVGs use **clipped shaped lines**: the line's text and font/presentation properties stay together, and each grapheme gets its own local clipping window. This preserves shaping context rather than reshaping each isolated letter. A ligature can cross several grapheme windows. Files use namespaced internal IDs so multiple SVGs can be embedded without clip/definition collisions.

SVG text contains font references, **not glyph outlines or embedded system fonts**. The consumer needs the same fonts. Font substitution can change its appearance. The library reports `SVG_TEXT_FONT_REFERENCE`; it does not claim that a font reference is a self-contained outlined vector asset. Native PNG crops preserve the captured pixels independently of a consumer's fonts.

Inline SVG icons retain vector presentation, with document-local `<use>`/paint definitions copied into their exported SVG. SVG `<img>` sources are also exported when page JavaScript can read them. Unsupported external references, unreadable resources and SVG `foreignObject` HTML report explicit errors. This is not HTML wrapped in SVG and there is no screenshot or alternative-renderer fallback.

Optional fragment PNGs are **native owner crops**. They are cut directly from the original HTML-in-Canvas snapshots using DOM geometry, without font reshaping, coordinate fitting or SVG-to-PNG rendering. Consequently owner backgrounds/effects and overlapping pixels inside the range may appear in the crop; they are not recovered glyph outlines or perfect alpha mattes. `raster.treatment` and `FRAGMENT_NATIVE_OWNER_CROP` make this explicit. Prefer transparent, appropriately selected text/icon owners for independent animation.

Whole and fragment pixels are alternative representations of the same content. Do not overlay both simultaneously and count their opacity twice.

## Blender and typewriter actions

The portable consumer requires `fragments: { raster: true }` for fragment objects. Its meshes use those native PNGs, while each object's original SVG source and JSON stay embedded. It does not pretend Blender's SVG importer can outline arbitrary referenced fonts. SVG-only delivery is valid data; this raster-based consumer rejects it explicitly when fragment objects are requested.

```js
await exportBlender("./capture-output/capture.zip", {
  blenderPath: "blender",
  output: "./capture-output/typewriter.blend",
  representation: "fragments",
  typewriter: { startFrame: 1, framesPerFragment: 2 },
  view: "isometric",
});
```

Or run the delivered helper:

```sh
blender --background --factory-startup --python-exit-code 1 --python import_blender.py -- layers.json --representation fragments --typewriter --frames-per-fragment 2 --view isometric --output typewriter.blend
```

Each rendered fragment becomes a real child of its owner object, with the fragment ID on the object. The owner remains as the parent but its duplicate whole-layer pixels are hidden. Layers without fragments remain intact. This replacement is a simple consumer choice, not reconstruction of missing CSS backgrounds or a full compositor.

The reveal frame is `startFrame + order * framesPerFragment`. `hide_render` and `hide_viewport` get constant keyframes, so the sequence works in renders and viewport playback; whitespace consumes a timing step without creating an empty mesh. The saved scene opens at the final frame. `scale` identifies a normal transform channel for other consumer animations. This consumer's typewriter actions require Blender 4.4+ (tested with 5.0), while whole-layer import requires 4.2+.

For annotated split-layer previews, display the original whole PNG planes and add rectangular guides from each fragment's `ownerLocalRect`, parented to the selected owner. Use the same blue as the component bounds and a thin pixel/subpixel stroke. The README example uses 0.75 render pixels and keeps fragment textures/animation in another view layer. These guides are consumer geometry, separate from capture data and glyph shapes.

Optional `idColors: true` blends a deterministic ID tint over each fragment's original native RGB, preserving native alpha. `idColorStrength` / `--id-color-strength` defaults to `0.12` and accepts `[0,1]`: `0` keeps the original color, `1` fully replaces RGB with the ID color. Use tint only when requested. This is a consumer debug/render option; it does not recolor page content or exported SVG/PNG assets.
