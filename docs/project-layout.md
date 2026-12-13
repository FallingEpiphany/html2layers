# Repository and distribution layout

The source repository, browser URL build, npm package, layer data ZIP and Blender scene are distinct artifacts.

## Source repository

```text
html2layers/
├── src/
│   ├── browser.ts          Native capture and browser delivery
│   ├── plan.ts             DOM metadata and boundary selection
│   ├── fragments.ts        Optional grapheme/SVG details and native crop geometry
│   ├── types.ts            Public schema/options/receipt
│   ├── node.ts             Optional local source and file output
│   ├── blender.ts          Optional installed-Blender consumer
│   └── blender-assets.ts   Embedded text assets for browser ZIPs
├── blender/
│   ├── import_layers.py    Current schema-2 consumer
│   ├── README.md
│   └── LICENSE.txt
├── skills/html2layers/
│   ├── SKILL.md
│   ├── ATTRIBUTION.md
│   ├── agents/openai.yaml
│   ├── references/{workflow,api}.md
│   └── LICENSE
├── docs/                   Architecture, data format, layout
├── examples/card.html
├── test/
│   ├── native.test.mjs
│   ├── delivery.test.mjs
│   ├── fragments.test.mjs
│   └── blender/            Installed-Blender integration tests
├── scripts/
│   ├── build.mjs
│   ├── format.mjs
│   └── publish-browser.mjs
├── legacy/blender-schema-1/ Historical consumer, excluded from npm
├── AGENTS.md
├── README.md / README.zh-CN.md / CONTRIBUTING.md
├── LICENSE / THIRD_PARTY_NOTICES.md
├── package.json / package-lock.json / tsconfig.json
└── dist/                   Generated and ignored by Git
```

## Browser URL distribution

`browser-v<version>` is an immutable generated-artifact GitHub tag, separate from the source release tag. Its tree contains self-contained `browser.js`, `browser.global.js`, a manifest with source commit/checksums, README and license notices. The development publisher does not rewrite the main source tree or connect to a browser.

jsDelivr serves the fixed tag's `browser.js` URL. Import it in the current page and call `captureAndDownload()`. The Agent need not install npm, read local source or transfer a bundle through Node. Browser policy/native support still apply. See the [README](../README.md).

## npm package

```text
package/
├── dist/
│   ├── browser.js / browser.cjs / browser.global.js
│   ├── node.js / node.cjs
│   ├── blender.js / blender.cjs
│   └── *.d.ts / *.d.cts
├── blender/                Current portable importer
├── skills/html2layers/     Whole portable Skill, including attribution/license
├── docs/
├── examples/card.html
├── README.md / README.zh-CN.md / CONTRIBUTING.md
├── LICENSE / THIRD_PARTY_NOTICES.md
└── package.json
```

The package supports ESM and CommonJS with matching declarations. Public entries are the default/browser entry, `/browser.global.js`, optional `/node`, and optional `/blender`. Generated internal declarations do not become extra public runtime modules.

The allowlist excludes source tests/build tools, legacy Blender code, captures, `.blend` files, session records and development dependencies. The runtime dependency is `fflate`; its code is bundled for browser use with the distributed notice. Playwright is development-only.

npm is optional distribution, not browser package-name resolution. A local `.tgz` works before registry publication; after publication, users may install by package name. Node's `require()` does not appear in ordinary browser consoles merely because a package is published.

## Data and Blender delivery

```text
data ZIP:                  Blender delivery ZIP:
layers.json                layers.json
layers/layer-*.png          layers/layer-*.png
                           import_blender.py
                           BLENDER.md
                           LICENSE.html2layers
```

The JSON has a flat layer array linked by `id`/`parentId`. It represents selected-layer hierarchy, not the full DOM. The current importer creates actual object parenting from those links; PNG paths remain flat. A self-contained `.blend` with packed textures is produced only when Blender executes, separately from browser ZIP delivery.

`saveCapture()` writes data files and `capture.zip`. Optional `saveBlenderBundle()` also writes a separate `blender.zip` and support files. Writers do not clear stale destinations; use a fresh directory. Agent edit notes and independent renders are adjacent artifacts.

## Session workspace

Keep the checkout, delivered archives/captures, scratch investigations and historical archives visibly separate. Local paths and page-specific edit scripts are not package rules. Preserve previously shared artifact paths, record archive moves, and label old data by schema/provenance. The project does not automate deletion of user captures.
