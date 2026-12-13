# Blender quick import, schema 2

This is an optional consumer of `layers.json` and native layer PNGs. Capture returns independently of Blender. The importer accepts a capture directory, its JSON manifest, or a capture/Blender ZIP. It never controls a browser.

## From a delivered Blender bundle

The browser call `h.captureAndDownload(target, { blender: true })` creates the delivery ZIP without Node or Blender. Extract it, open `import_blender.py` in Blender's Text Editor and run it; it defaults to the adjacent `layers.json`. Switch the viewport to Material Preview or Rendered to see the native PNGs and alpha. Or run installed Blender from a terminal:

```sh
blender --background --factory-startup --python-exit-code 1 --python import_blender.py -- --output scene.blend
```

Use `--view isometric` for an orthographic isometric camera, and optional `--render preview.png`. Existing scene/preview files require explicit `--overwrite`. Blender 4.2+ with Cycles is required by this consumer.

## From an installed npm package

```js
const { exportBlender } = require("@fallingepiphany/html2layers/blender");

exportBlender("./capture-output", {
  blenderPath: "blender", // installed executable or its absolute path
  output: "./capture-output/scene.blend",
  view: "front", // or "isometric"
})
  .then(console.log)
  .catch(console.error);
```

These calls also have ESM exports. `saveBlenderBundle()` writes the ordinary data files and `capture.zip`, then adds a separate `blender.zip` with `import_blender.py`, `BLENDER.md`, and `LICENSE.html2layers`. It does not require or start Blender. `exportBlender()` explicitly starts an installed executable and creates the self-contained `.blend`.

## Real object hierarchy

For per-grapheme and SVG-icon objects, capture with `fragments: { raster: true }`, then use `representation: "fragments"` in Node or `--representation fragments` on the CLI. Whole layers stay as parents; their duplicate pixels are hidden. Native crops are packed and SVG sources retained on each object. SVG-only capture is valid data, but this consumer explicitly requires native fragment PNGs.

Add `typewriter: { startFrame: 1, framesPerFragment: 2 }` / `--typewriter --frames-per-fragment 2` for constant render/viewport visibility keyframes in logical flow order. Optional `idColors: true` / `--id-colors` lightly blends each fragment's ID tint over its original RGB while retaining native alpha. `idColorStrength` / `--id-color-strength` defaults to `0.12` in `[0,1]`; `0` preserves original color and `1` fully uses the ID color. These options are consumer operations. Typewriter actions require Blender 4.4+ (tested with 5.0). [Full fragment workflow and limitations](https://github.com/FallingEpiphany/html2layers/blob/main/docs/fragments.md).

Each captured layer becomes one textured mesh. Meshes are parented to the mesh identified by `parentId`; selected roots are children of one `HTML Capture` Empty. This is actual Blender parenting, not merely a flat collection with formatted names. Parent animation affects descendants.

```text
HTML Capture
└── layer-000 | root component
    └── layer-001 | selected container
        └── layer-002 | selected child
```

The capture JSON is a flat list with explicit tree links. Only selected nodes become meshes; it is not the entire DOM. To expose meaningful intermediate groups, the Agent can select existing containers and their children in independent mode before capture.

Images are packed into the scene. Layer IDs, parent IDs and original layer JSON are retained on objects; the complete manifest is also stored in a Text datablock. Base affine placement is stored in `matrix_parent_inverse`, while ordinary object transforms start at identity for animation offsets. The scene file includes only the exported scene and dependencies, not unrelated scenes in a live Blender project.

## Geometry and effects

The consumer uses DOM-relative geometry and native texture size/origin/padding. It supports recorded 2D affine transforms, including ancestor scale/rotation, without stretching a texture to its transformed AABB. This calculation belongs to the consumer, not the capture path. Unsupported perspective/non-planar transforms or inconsistent dimensions fail explicitly rather than image-fitting coordinates.

Native PNG alpha is used once: own baked opacity/filter/clipping are not reapplied. Ancestor group effects, external backdrop blending, paint order and clipping replay are not a complete CSS compositor. Use appropriate atomic capture boundaries for effect groups. Presentation layer depth and camera choices do not change the source JSON.

The software importer is MIT licensed; `LICENSE.html2layers` travels with the delivered helper. Captured page assets retain their own rights.
