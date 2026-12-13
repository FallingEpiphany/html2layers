# Historical Blender consumer, schema 1

`import_layers.py` is retained from the v0.1 consumer. It expects `html2layers/1` / `scene.json` and is not compatible with a current `html2layers/2` / `layers.json` capture.

It is excluded from the current npm package and is not a capture backend or a required delivery step. Current consumers should interpret schema-2 geometry/effect metadata explicitly rather than relabelling old data or passing it to this importer.

For an existing schema-1 capture only:

```sh
blender --background --python legacy/blender-schema-1/import_layers.py -- capture-v1/scene.json --output capture-v1.blend
```

The historical [v0.1.0 release](https://github.com/FallingEpiphany/html2layers/releases/tag/v0.1.0) remains available separately. Keeping this file preserves access to that consumer without presenting it as a current package feature.
