# Contributing

## Scope

Keep the boundary described in [README.md](README.md) and [architecture](docs/architecture.md): Agent/CDP owns page edits, the library owns native capture/export, and consumers own composition or 3D rendering. Site selectors, translation rules and CDP drivers are not capture-library features.

Use a source checkout for development. Node.js 22+ is required. Install the pinned Python formatter for the current/historical Blender consumers, then the Node dependencies:

```sh
python -m pip install -r requirements-dev.txt
npm ci
npm run format
npm run check
```

## Format and validate

`npm run format` is the unified formatting entry. Prettier handles TypeScript, JavaScript modules, HTML, Markdown, JSON and YAML, following `.prettierignore`. Black handles Python in `blender/`, `legacy/` and the Blender integration tests. Run this entry before committing and inspect the diff.

`npm run check` runs format checking, TypeScript checking, build and the native-browser test suite. Local tests use Edge with `--enable-blink-features=CanvasDrawElement`; `HTML2LAYERS_BROWSER=chromium` selects Playwright's installed Chromium channel. Test transport is a development tool, not a public runtime backend.

The native tests cover original-node identity and restoration, circular clipping, document SVG references, shadow DOM, CORS, focus/selection, context rejection, cancellation/concurrent ownership, transformed AABB versus local size, occlusion-independent geometry, nested atomic opacity groups and data-only ZIP output. They do not establish fidelity for arbitrary pages or browser builds.

Check changes proportionally. For packaging changes, inspect `npm pack` contents and install the resulting tarball in a fresh directory. Confirm public imports, declaration files, portable Skill references and license notices are present. Do not treat a build alone as an installed-package check.

## Blender consumer tests

Run `npm run test:blender` with installed Blender on PATH, or set `HTML2LAYERS_BLENDER` to its executable. These integration tests create native capture fixtures and reopen exported `.blend` files to check multi-level parenting, affine placement, packed alpha/textures, self-contained ZIP input and the delivered helper.

Blender is not required by the browser capture/download workflow or the default capture test suite. The consumer must remain independently callable and must not introduce a browser driver.

## Skill and documentation changes

Keep `skills/html2layers/SKILL.md` focused on decisions the Agent must make. Put detailed workflow/API information in its references. Do not add a duplicate page-control implementation or actual captured user data as a Skill asset.

Keep both READMEs consistent with public exports and schema types. The Skill folder is independently copyable; all its local references and its license must travel with it. If using a host's Skill validator, run it against that folder as well as reviewing the instructions for the intended boundary.

## Build and release

```sh
npm run build
npm pack
```

Review the allowlisted tarball; `dist/` is generated and ignored by Git. Capture ZIPs, recordings and Blender scenes remain outside source/package distribution. Historical schema-1 code stays clearly labelled under `legacy/` and excluded from npm.

After committing validated source, `npm run publish:browser` builds the self-contained browser artifacts, creates an immutable `browser-v<version>` Git tag and pushes it. Its separate artifact tree carries source/checksum metadata and license notices. The publisher refuses dirty source and a different build under an existing version tag. It does not enable a website, mutate main, or publish to npm registry.

A GitHub Release can attach a local-install npm tarball and a portable Skill archive. Publishing to npm registry is a separate action. Keep package version, lockfile, release tag and attachment aligned.

## License

Project contributions are distributed under [MIT](LICENSE). Preserve [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for compression code included in browser bundles. Captured website content is not relicensed by the project.
