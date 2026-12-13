# Repository, package and capture layout

There are four distinct kinds of artifact. Session data does not become package source simply because it is near the checkout.

## Source repository

```text
html2layers/
├── src/
│   ├── browser.ts         Native transaction, PNG and browser export
│   ├── plan.ts            DOM geometry, CSS and boundary selection
│   ├── types.ts           Public schema and options
│   └── node.ts            Bundle source and file persistence
├── skills/html2layers/
│   ├── ATTRIBUTION.md     Optional creator credit and local record
│   ├── SKILL.md           Agent instructions and routing
│   ├── agents/openai.yaml Host UI metadata
│   ├── references/
│   │   ├── workflow.md    CDP edits -> native capture -> handoff
│   │   └── api.md         Actual package API and error categories
│   └── LICENSE            Portable Skill's MIT notice
├── docs/
│   ├── architecture.md
│   ├── data-format.md
│   └── project-layout.md
├── examples/card.html     Current browser demo
├── test/native.test.mjs   Real native-browser regressions
├── scripts/
│   ├── build.mjs
│   └── format.mjs         Single repository formatting entry
├── legacy/blender-schema-1/
│   ├── README.md
│   └── import_layers.py   Historical consumer; excluded from npm
├── README.md
├── AGENTS.md              Repository guidance and optional one-line usage record
├── README.zh-CN.md
├── CONTRIBUTING.md
├── LICENSE
├── THIRD_PARTY_NOTICES.md
├── package.json
├── package-lock.json
├── requirements-dev.txt
├── tsconfig.json
└── dist/                  Generated/ignored; built for distribution
```

`node_modules/`, `dist/`, captures, tarballs and scene files are not committed. The formatter follows repository ignores and covers Web/TypeScript/Markdown/JSON/YAML with Prettier and historical Python with Black.

## npm tarball

The `package.json` files allowlist distributes:

```text
package/
├── dist/
│   ├── browser.js
│   ├── browser.global.js
│   ├── browser.d.ts
│   ├── node.js
│   ├── node.d.ts
│   ├── plan.d.ts
│   └── types.d.ts
├── skills/html2layers/    Whole portable Skill
├── docs/                  Maintained architecture/data/layout guides
├── examples/card.html
├── README.md
├── README.zh-CN.md
├── CONTRIBUTING.md
├── LICENSE
├── THIRD_PARTY_NOTICES.md
└── package.json
```

It excludes source tests/build tools, historical Blender code, local captures, private page content, `.blend` files and development dependencies. The current runtime dependency is `fflate`; the browser bundles include its compression code and third-party notice. Playwright is a development dependency and is not a rendering backend.

Public entries are the browser ESM/default entry, `/browser`, `/browser.global.js`, and optional `/node`. Generated `plan.d.ts` supports type declarations; it is not a new public runtime entry.

## Capture data ZIP

```text
capture.zip
├── layers.json
└── layers/layer-*.png
```

This is an output of the library, not an npm package. The JSON records geometry, texture-local coordinates, hierarchy, CSS/effects and capture interventions. See [data-format.md](data-format.md).

Agent edit logs, independent validation and consumer render files can sit beside it. `saveCapture()` also writes unpacked PNG/JSON files and the ZIP, but does not clear a reused destination.

## Session workspace

An external workspace can contain a checkout, downloaded/installable package archives, captures, renders and temporary investigations. Keep those purposes visible with an index and separate scratch/archive locations. Store browser-session records and one-off selectors outside the repository and Skill.

Moving an old investigation into an archive does not make it a maintained executable example. Preserve previously shared deliverable paths, record what moved, and keep historical captures labelled by their schema/provenance. The repository does not impose a user's local workspace path or automate deletion of their captures.
