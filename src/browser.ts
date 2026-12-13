import { strToU8, zipSync } from "fflate";
import { blenderAssets } from "./blender-assets.js";
import { collectFragments, fragmentOptions } from "./fragments.js";
import { box, CaptureError, domPath, elementsIn, plan, type Plan } from "./plan.js";
import type {
  ArchiveOptions,
  CaptureAndDownloadOptions,
  CaptureManifest,
  CaptureOptions,
  CaptureResult,
  DeliveryReceipt,
  Size,
} from "./types.js";
export { CaptureError } from "./plan.js";
export type * from "./types.js";
declare const __HTML2LAYERS_VERSION__: string;
export const version = __HTML2LAYERS_VERSION__;

interface ElementImage {
  close(): void;
}
type NativeCanvas = HTMLCanvasElement & {
  requestPaint(): void;
  captureElementImage(e: Element): ElementImage;
  getElementImageDefaultSize(e: ElementImage): Size;
};
type NativeContext = OffscreenCanvasRenderingContext2D & {
  drawElementImage(
    image: ElementImage,
    ...args: (number | { preserveElementGeometry: boolean })[]
  ): void;
};
type MovableParent = Element & { moveBefore(node: Node, reference: Node | null): void };
interface ResourcePatch {
  element: HTMLImageElement;
}
interface AttributePatch {
  element: Element;
  name: string;
  before: string | null;
  applied: string | null;
}
interface StylePin {
  element: Element;
  name: string;
  value: string;
  priority: string;
  applied: string;
}
let busy = false;

export function capabilities() {
  return {
    native:
      typeof HTMLCanvasElement !== "undefined" &&
      "captureElementImage" in HTMLCanvasElement.prototype &&
      "getElementImageDefaultSize" in HTMLCanvasElement.prototype &&
      "requestPaint" in HTMLCanvasElement.prototype &&
      typeof OffscreenCanvasRenderingContext2D !== "undefined" &&
      "drawElementImage" in OffscreenCanvasRenderingContext2D.prototype,
    statePreservingMove: typeof Element !== "undefined" && "moveBefore" in Element.prototype,
  };
}
/** Geometry/attributes only; no DOM mutation and no image matching. */
export function inspect(target: string | Element, options: CaptureOptions = {}): CaptureManifest {
  return plan(target, options).manifest;
}

function activeSignal(options: CaptureOptions, owner: AbortController): AbortSignal {
  const signals = [owner.signal, AbortSignal.timeout(options.timeoutMs ?? 10000)];
  if (options.signal) signals.push(options.signal);
  return AbortSignal.any(signals);
}
async function until<T>(operation: () => Promise<T>, signal: AbortSignal): Promise<T> {
  signal.throwIfAborted();
  const promise = operation();
  let abort: () => void = () => {};
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        abort = () => reject(signal.reason);
        signal.addEventListener("abort", abort, { once: true });
      }),
    ]);
  } finally {
    signal.removeEventListener("abort", abort);
  }
}
function waitPaint(canvas: NativeCanvas, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const clean = () => {
      canvas.removeEventListener("paint", paint);
      signal.removeEventListener("abort", abort);
    };
    const paint = () => {
      clean();
      resolve();
    };
    const abort = () => {
      clean();
      reject(signal.reason);
    };
    if (signal.aborted) {
      abort();
      return;
    }
    canvas.addEventListener("paint", paint, { once: true });
    signal.addEventListener("abort", abort, { once: true });
    canvas.requestPaint();
  });
}
function painted(e: Element): boolean {
  const s = getComputedStyle(e),
    r = e.getBoundingClientRect();
  if (s.visibility !== "visible" || r.width <= 0 || r.height <= 0) return false;
  for (let n: Element | null = e; n; n = n.parentElement)
    if (getComputedStyle(n).display === "none" || Number(getComputedStyle(n).opacity) === 0)
      return false;
  return true;
}
function readable(source: CanvasImageSource): boolean {
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const ctx = c.getContext("2d")!;
  try {
    ctx.drawImage(source, 0, 0, 1, 1);
    ctx.getImageData(0, 0, 1, 1);
    return true;
  } catch (e) {
    if (e instanceof DOMException && e.name === "SecurityError") return false;
    throw e;
  }
}
function resources(nodes: Element[], manifest: CaptureManifest): ResourcePatch[] {
  const patches: ResourcePatch[] = [];
  for (const e of nodes) {
    if (!painted(e)) continue;
    if (e instanceof HTMLIFrameElement)
      throw new CaptureError(
        "IFRAME_UNSUPPORTED",
        "Capture a component from the iframe's own document.",
      );
    if (e instanceof HTMLImageElement) {
      if (!e.complete || !e.naturalWidth)
        throw new CaptureError("IMAGE_NOT_READY", "A component image has not decoded yet.", {
          domPath: domPath(e),
        });
      if (!readable(e)) {
        patches.push({ element: e });
        manifest.intervention.adaptations.push({
          kind: "cors-image",
          domPath: domPath(e),
          reason:
            "The loaded image failed an origin-clean probe. Temporarily request the same URL in anonymous CORS mode; src/srcset remain unchanged.",
        });
      }
    } else if (e instanceof HTMLVideoElement) {
      if (e.readyState < 2)
        throw new CaptureError("MEDIA_NOT_READY", "No current video frame is available.");
      if (!readable(e))
        throw new CaptureError(
          "MEDIA_NOT_READABLE",
          "The current video frame cannot be read by page JavaScript.",
        );
    } else if (e instanceof HTMLCanvasElement && !readable(e))
      throw new CaptureError("CANVAS_NOT_READABLE", "A source canvas is not origin-clean.");
    const s = getComputedStyle(e);
    for (const property of ["background-image", "mask-image", "border-image-source"]) {
      for (const match of s.getPropertyValue(property).matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
        const url = new URL(match[1], location.href);
        if (!["data:", "blob:"].includes(url.protocol) && url.origin !== location.origin)
          throw new CaptureError(
            "CSS_IMAGE_NOT_READABLE",
            "A cross-origin CSS image cannot be assumed readable. Provide an origin-clean CSS resource.",
            { domPath: domPath(e), property },
          );
      }
    }
  }
  return patches;
}
type StyleSample = { element: Element; values: Record<string, string>; pseudo: string | null };
// A context guard, not a frozen stylesheet or a claim of complete paint equivalence.
const contextProperties = [
  "display",
  "visibility",
  "box-sizing",
  "width",
  "height",
  "color",
  "background-color",
  "background-image",
  "background-size",
  "background-position",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "line-height",
  "letter-spacing",
  "word-spacing",
  "white-space",
  "text-transform",
  "text-align",
  "text-decoration-line",
  "text-decoration-color",
  "writing-mode",
  "direction",
  "opacity",
  "filter",
  "backdrop-filter",
  "mix-blend-mode",
  "clip-path",
  "mask-image",
  "overflow-x",
  "overflow-y",
  "border-radius",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "border-top-style",
  "border-top-color",
  "box-shadow",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "object-fit",
  "object-position",
  "fill",
  "stroke",
  "stroke-width",
  "transform",
  "transform-origin",
  "translate",
  "rotate",
  "scale",
  "perspective",
  "position",
  "top",
  "right",
  "bottom",
  "left",
  "z-index",
  "isolation",
];
function styleValues(e: Element, pseudo: string | null): Record<string, string> {
  const s = getComputedStyle(e, pseudo);
  if (pseudo && ["none", "normal"].includes(s.content)) return { content: "no-generated-content" };
  return Object.fromEntries(
    [...contextProperties, ...(pseudo ? ["content"] : [])].map((p) => [p, s.getPropertyValue(p)]),
  );
}
function samples(nodes: Element[]): StyleSample[] {
  const result: StyleSample[] = [];
  for (const element of nodes) {
    result.push({ element, pseudo: null, values: styleValues(element, null) });
    if (element instanceof HTMLElement)
      for (const pseudo of [
        "::before",
        "::after",
        ...(element.matches("input,textarea") ? ["::placeholder"] : []),
      ])
        result.push({ element, pseudo, values: styleValues(element, pseudo) });
  }
  return result;
}
function checkContext(before: StyleSample[], p: Plan): void {
  const selected = new Set(p.elements);
  for (const sample of before) {
    const after = getComputedStyle(sample.element, sample.pseudo);
    for (const [property, value] of Object.entries(sample.values)) {
      if (
        property === "content" &&
        value === "no-generated-content" &&
        ["none", "normal"].includes(after.content)
      )
        continue;
      // Canvas lays its direct child out statically; the original positioning is exported, not baked.
      if (
        sample.pseudo === null &&
        sample.element === p.root &&
        (property === "position" ||
          ["top", "right", "bottom", "left"].includes(property) ||
          property.startsWith("inset-"))
      )
        continue;
      if (sample.pseudo === null && selected.has(sample.element) && property === "isolation")
        continue;
      if (after.getPropertyValue(property) !== value)
        throw new CaptureError(
          "DOM_CONTEXT_CHANGED",
          "The native wrapper changed a component's computed CSS. Capture an enclosing component or adapt that layout explicitly; styles are not frozen or recreated.",
          {
            domPath: domPath(sample.element),
            pseudo: sample.pseudo,
            property,
            before: value,
            after: after.getPropertyValue(property),
          },
        );
    }
  }
}
function borderSize(e: Element): Size {
  const s = getComputedStyle(e);
  const axis = (name: "width" | "height") => {
    const value = parseFloat(s[name]);
    if (Number.isFinite(value)) {
      const edges =
        name === "width"
          ? ["padding-left", "padding-right", "border-left-width", "border-right-width"]
          : ["padding-top", "padding-bottom", "border-top-width", "border-bottom-width"];
      return (
        value +
        (s.boxSizing === "border-box"
          ? 0
          : edges.reduce((n, p) => n + (parseFloat(s.getPropertyValue(p)) || 0), 0))
      );
    }
    const h = e as HTMLElement;
    return name === "width" ? h.offsetWidth : h.offsetHeight;
  };
  return { width: axis("width"), height: axis("height") };
}
function setAttribute(
  patches: AttributePatch[],
  element: Element,
  name: string,
  value: string | null,
): void {
  const before = element.getAttribute(name);
  if (before === value) return;
  patches.push({ element, name, before, applied: value });
  if (value === null) element.removeAttribute(name);
  else element.setAttribute(name, value);
}
function nativeSurface(root: Element, size: Size): NativeCanvas {
  const source = getComputedStyle(root),
    margin = (p: string) => parseFloat(source.getPropertyValue(p)) || 0;
  const width = size.width + margin("margin-left") + margin("margin-right"),
    height = size.height + margin("margin-top") + margin("margin-bottom");
  const canvas = document.createElement("canvas") as NativeCanvas;
  canvas.setAttribute("data-html2layers-surface", "");
  canvas.setAttribute("content", "drawable");
  const inline = source.display.startsWith("inline");
  canvas.style.cssText = `all:unset!important;display:${inline ? "inline-block" : "block"}!important;box-sizing:content-box!important;width:${width}px!important;height:${height}px!important;margin:0!important;padding:0!important;border:0!important;`;
  for (const p of ["flex", "order", "align-self", "grid-area"])
    canvas.style.setProperty(p, source.getPropertyValue(p), "important");
  if (["absolute", "fixed"].includes(source.position))
    for (const p of ["position", "top", "right", "bottom", "left"])
      canvas.style.setProperty(p, source.getPropertyValue(p), "important");
  // Snapshots are vectors. Keep a modest, 1:1 layout surface; output textures get their own size later.
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  return canvas;
}
function restoreAttributes(patches: AttributePatch[]): void {
  const conflicts = [];
  for (const patch of patches.slice().reverse()) {
    const current = patch.element.getAttribute(patch.name);
    if (current !== patch.applied) {
      conflicts.push({ domPath: domPath(patch.element), attribute: patch.name });
      continue;
    }
    if (patch.before === null) patch.element.removeAttribute(patch.name);
    else patch.element.setAttribute(patch.name, patch.before);
  }
  if (conflicts.length)
    throw new CaptureError(
      "RESTORE_CONFLICT",
      "Application code changed attributes owned by the capture transaction; its changes were preserved.",
      conflicts,
    );
}
function pinSize(root: Element, original: Size, pins: StylePin[], manifest: CaptureManifest): void {
  const current = borderSize(root);
  const s = getComputedStyle(root),
    style = (root as HTMLElement).style;
  for (const name of ["width", "height"] as const) {
    if (Math.abs(current[name] - original[name]) <= 0.01) continue;
    const value =
      s.boxSizing === "border-box"
        ? original[name]
        : original[name] -
          (name === "width"
            ? ["padding-left", "padding-right", "border-left-width", "border-right-width"]
            : ["padding-top", "padding-bottom", "border-top-width", "border-bottom-width"]
          ).reduce((n, p) => n + (parseFloat(s.getPropertyValue(p)) || 0), 0);
    const applied = `${value}px`;
    pins.push({
      element: root,
      name,
      value: style.getPropertyValue(name),
      priority: style.getPropertyPriority(name),
      applied,
    });
    style.setProperty(name, applied, "important");
    manifest.intervention.adaptations.push({
      kind: name === "width" ? "width-pin" : "height-pin",
      domPath: manifest.source.domPath,
      reason: `Wrapping changed the used ${name}; temporarily retain its measured CSS border box.`,
    });
  }
}
function localTransforms(p: Plan, pins: StylePin[]): void {
  for (let i = 0; i < p.elements.length; i++) {
    const element = p.elements[i],
      layer = p.manifest.layers[i],
      style = (element as HTMLElement).style;
    const changed = [];
    for (const name of ["transform", "translate", "rotate", "scale"] as const)
      if (layer.effects[name] !== "none") {
        pins.push({
          element,
          name,
          value: style.getPropertyValue(name),
          priority: style.getPropertyPriority(name),
          applied: "none",
        });
        style.setProperty(name, "none", "important");
        changed.push(name);
      }
    if (changed.length)
      p.manifest.intervention.adaptations.push({
        kind: "transform-reset",
        domPath: layer.domPath,
        reason: `Native local-image probe required clearing selected own ${changed.join(", ")} during sampling. Original DOM bounds and CSS values remain metadata; no ancestor matrix is applied.`,
      });
  }
}
function restoreStyles(pins: StylePin[], originals: Map<Element, string | null>): void {
  for (const pin of pins.slice().reverse()) {
    const style = (pin.element as HTMLElement).style;
    if (style.getPropertyValue(pin.name) !== pin.applied) continue;
    if (pin.value) style.setProperty(pin.name, pin.value, pin.priority);
    else style.removeProperty(pin.name);
  }
  for (const [element, text] of originals) {
    if (text === null && element.getAttribute("style") === null) continue;
    const original = document.createElement("div");
    if (text !== null) original.setAttribute("style", text);
    if ((element as HTMLElement).style.cssText === original.style.cssText) {
      if (text === null) element.removeAttribute("style");
      else element.setAttribute("style", text);
    }
  }
}
async function dataURL(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 16384)
    binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return `data:image/png;base64,${btoa(binary)}`;
}

/** Capture native snapshots and return PNGs + geometry. No compositor, reference image, or fitting step. */
export async function capture(
  target: string | Element,
  options: CaptureOptions = {},
): Promise<CaptureResult> {
  if (busy)
    throw new CaptureError(
      "CAPTURE_IN_PROGRESS",
      "Wait for the current original-DOM transaction to finish.",
    );
  const supported = capabilities();
  if (!supported.native || !supported.statePreservingMove)
    throw new CaptureError(
      "NATIVE_UNAVAILABLE",
      "Native HTML-in-Canvas, OffscreenCanvas and state-preserving moveBefore are required.",
    );
  const owner = new AbortController(),
    signal = activeSignal(options, owner);
  busy = true;
  let p: Plan | undefined,
    canvas: NativeCanvas | undefined,
    parent: MovableParent | undefined,
    next: Node | null = null;
  const attrs: AttributePatch[] = [],
    pins: StylePin[] = [],
    images: ElementImage[] = [],
    originalLayerStyles = new Map<Element, string | null>();
  let resourcePatches: ResourcePatch[] = [],
    moved = false,
    result: CaptureResult | undefined,
    failure: unknown;
  const moveBack = () => {
    if (!moved || !p || !canvas || !parent) return;
    if (p.root.parentNode !== canvas)
      throw new CaptureError(
        "RESTORE_CONFLICT",
        "Application code moved the source component during capture.",
      );
    if (parent.isConnected && p.root.isConnected)
      parent.moveBefore(
        p.root,
        canvas.parentNode === parent ? canvas : next?.parentNode === parent ? next : null,
      );
    else parent.insertBefore(p.root, next?.parentNode === parent ? next : null);
    canvas.remove();
    moved = false;
  };
  try {
    signal.throwIfAborted();
    options.onProgress?.({ phase: "prepare" });
    if (fragmentOptions(options)) await until(() => document.fonts.ready, signal);
    p = plan(target, options);
    const root = p.root;
    if (root === document.documentElement || root === document.body || root.closest("canvas"))
      throw new CaptureError(
        "UNSUPPORTED_ROOT",
        "Capture a component below body and outside another canvas.",
      );
    parent = root.parentNode as MovableParent;
    if (typeof parent?.moveBefore !== "function")
      throw new CaptureError(
        "UNSUPPORTED_ROOT",
        "This component's parent cannot preserve DOM move state.",
      );
    const fragmentAssets = await collectFragments(p, options, signal);
    const nodes = elementsIn(root),
      styles = samples(nodes),
      size = borderSize(root);
    const anchored = nodes
      .filter(
        (e) =>
          e !== root &&
          e instanceof HTMLElement &&
          ["absolute", "fixed"].includes(getComputedStyle(e).position),
      )
      .map((e) => ({ e, parent: (e as HTMLElement).offsetParent }));
    const neighbours = Array.from(parent.children)
      .filter((e) => e !== root)
      .map((e) => ({ e, rect: box(e) }));
    for (const e of p.elements) originalLayerStyles.set(e, e.getAttribute("style"));
    options.onProgress?.({ phase: "resources" });
    resourcePatches = resources(nodes, p.manifest);
    signal.throwIfAborted();
    options.onProgress?.({ phase: "attach" });
    canvas = nativeSurface(root, size);
    next = root.nextSibling;
    parent.insertBefore(canvas, root);
    (canvas as unknown as MovableParent).moveBefore(root, null);
    moved = true;
    pinSize(root, size, pins, p.manifest);
    for (const patch of resourcePatches) {
      setAttribute(attrs, patch.element, "crossorigin", "anonymous");
      await until(() => patch.element.decode(), signal);
      if (!readable(patch.element))
        throw new CaptureError(
          "IMAGE_NOT_READABLE",
          "The image is still unreadable after its ordinary CORS load.",
        );
    }
    for (const { e, rect } of neighbours) {
      const now = box(e);
      if (
        Math.max(
          Math.abs(now.x - rect.x),
          Math.abs(now.y - rect.y),
          Math.abs(now.width - rect.width),
          Math.abs(now.height - rect.height),
        ) > 0.1
      )
        throw new CaptureError(
          "LAYOUT_CHANGED",
          "The native wrapper moved a neighbouring component.",
          { domPath: domPath(e) },
        );
    }
    for (const e of p.elements) setAttribute(attrs, e, "drawable", "");
    checkContext(styles, p);
    for (const { e, parent: old } of anchored)
      if ((e as HTMLElement).offsetParent !== old)
        throw new CaptureError(
          "CONTAINING_BLOCK_CHANGED",
          "A drawable boundary changed an absolutely/fixed positioned descendant's containing block. Select its existing positioned component.",
          { domPath: domPath(e) },
        );
    localTransforms(p, pins);
    options.onProgress?.({ phase: "paint" });
    await waitPaint(canvas, signal);
    signal.throwIfAborted();
    options.onProgress?.({ phase: "snapshot" });
    const css = getComputedStyle(canvas),
      ratioX = canvas.width / parseFloat(css.width),
      ratioY = canvas.height / parseFloat(css.height);
    for (let i = 0; i < p.elements.length; i++) {
      const image = canvas.captureElementImage(p.elements[i]);
      images.push(image);
      const native = canvas.getElementImageDefaultSize(image),
        local = { width: native.width / ratioX, height: native.height / ratioY },
        layer = p.manifest.layers[i],
        pad = layer.texture.padding,
        scale = layer.texture.pixelsPerCssPixel;
      layer.geometry.nativeBorderBox = local;
      layer.texture.localRect = {
        x: -pad,
        y: -pad,
        width: local.width + pad * 2,
        height: local.height + pad * 2,
      };
      layer.texture.width = Math.ceil(layer.texture.localRect.width * scale);
      layer.texture.height = Math.ceil(layer.texture.localRect.height * scale);
      if (
        layer.texture.width > 16384 ||
        layer.texture.height > 16384 ||
        layer.texture.width * layer.texture.height > 64_000_000
      )
        throw new CaptureError(
          "TEXTURE_TOO_LARGE",
          "Select a smaller component or reduce the output scale.",
          { layerId: layer.id },
        );
    }
    // Snapshots stay bound to this canvas. Transfer that same surface, rather than drawing in another canvas.
    options.onProgress?.({ phase: "restore" });
    restoreAttributes(attrs);
    attrs.length = 0;
    moveBack();
    restoreStyles(pins, originalLayerStyles);
    const offscreen = canvas.transferControlToOffscreen(),
      ctx = offscreen.getContext("2d") as NativeContext;
    const assets: Record<string, string> = { ...fragmentAssets };
    for (let i = 0; i < images.length; i++) {
      signal.throwIfAborted();
      const layer = p.manifest.layers[i],
        r = layer.texture.localRect!,
        scale = layer.texture.pixelsPerCssPixel;
      offscreen.width = layer.texture.width!;
      offscreen.height = layer.texture.height!;
      ctx.drawElementImage(
        images[i],
        r.x,
        r.y,
        r.width,
        r.height,
        0,
        0,
        r.width * scale,
        r.height * scale,
        { preserveElementGeometry: true },
      );
      options.onProgress?.({ phase: "encode", layerId: layer.id });
      const blob = await until(() => offscreen.convertToBlob({ type: "image/png" }), signal);
      const url = await dataURL(blob);
      signal.throwIfAborted();
      assets[layer.texture.file] = url;
    }
    for (const fragment of p.manifest.fragments?.items ?? []) {
      if (!fragment.raster) continue;
      signal.throwIfAborted();
      const index = p.manifest.layers.findIndex((l) => l.id === fragment.parentId);
      const r = fragment.geometry.ownerLocalRect!;
      const raster = fragment.raster;
      if (
        raster.width > 16384 ||
        raster.height > 16384 ||
        raster.width * raster.height > 64_000_000
      )
        throw new CaptureError("TEXTURE_TOO_LARGE", "Reduce fragment output scale.");
      offscreen.width = raster.width;
      offscreen.height = raster.height;
      ctx.drawElementImage(
        images[index],
        r.x,
        r.y,
        r.width,
        r.height,
        0,
        0,
        r.width * raster.pixelsPerCssPixel,
        r.height * raster.pixelsPerCssPixel,
        { preserveElementGeometry: true },
      );
      const blob = await until(() => offscreen.convertToBlob({ type: "image/png" }), signal);
      assets[raster.file] = await dataURL(blob);
    }
    result = { manifest: p.manifest, assets };
  } catch (error) {
    failure = error;
  } finally {
    owner.abort();
    const cleanupErrors: unknown[] = [];
    for (const image of images)
      try {
        image.close();
      } catch (error) {
        cleanupErrors.push(error);
      }
    try {
      restoreAttributes(attrs);
    } catch (error) {
      cleanupErrors.push(error);
    }
    try {
      moveBack();
    } catch (error) {
      cleanupErrors.push(error);
    }
    try {
      restoreStyles(pins, originalLayerStyles);
    } catch (error) {
      cleanupErrors.push(error);
    }
    canvas?.remove();
    busy = false;
    if (cleanupErrors.length)
      failure = failure
        ? new AggregateError(
            [failure, ...cleanupErrors],
            "Capture and original-DOM restoration failed.",
          )
        : new AggregateError(cleanupErrors, "Original-DOM restoration failed.");
    if (result && !failure) result.manifest.intervention.restored = true;
  }
  if (failure) throw failure;
  return result!;
}

export function packageFiles(
  result: CaptureResult,
  options: ArchiveOptions = {},
): Record<string, Uint8Array> {
  if (result.manifest.schema !== "html2layers/2")
    throw new CaptureError(
      "UNSUPPORTED_SCHEMA",
      "Only newly captured schema-2 packages can be written by this version.",
    );
  const files: Record<string, Uint8Array> = {
    "layers.json": strToU8(JSON.stringify(result.manifest, null, 2) + "\n"),
  };
  const expected = new Map<string, "png" | "svg">();
  const declare = (file: string, type: "png" | "svg") => {
    if (expected.has(file))
      throw new CaptureError("INVALID_ASSET_PATH", `Duplicate asset path: ${file}`);
    expected.set(file, type);
  };
  for (const layer of result.manifest.layers) declare(layer.texture.file, "png");
  const fragmentIds = new Set<string>();
  const layerIds = new Set(result.manifest.layers.map((l) => l.id));
  for (const [i, fragment] of (result.manifest.fragments?.items ?? []).entries()) {
    if (
      !/^fragment-\d+$/.test(fragment.id) ||
      fragmentIds.has(fragment.id) ||
      fragment.order !== i ||
      !layerIds.has(fragment.parentId)
    )
      throw new CaptureError(
        "INVALID_FRAGMENT",
        "Fragments need unique IDs, existing layer parents and array-order indices.",
      );
    fragmentIds.add(fragment.id);
    if (fragment.vector) declare(fragment.vector.file, "svg");
    if (fragment.raster) declare(fragment.raster.file, "png");
  }
  for (const [name, url] of Object.entries(result.assets)) {
    if (
      !/^(layers\/layer-\d+\.png|fragments\/fragment-\d+\.(png|svg))$/.test(name) ||
      !expected.has(name)
    )
      throw new CaptureError("INVALID_ASSET_PATH", `Unexpected asset path: ${name}`);
    if (expected.get(name) === "svg") {
      if (!name.endsWith(".svg") || !url.startsWith("data:image/svg+xml;charset=utf-8,"))
        throw new CaptureError("INVALID_ASSET", "Vector fragments must be UTF-8 SVG data URLs.");
      files[name] = strToU8(decodeURIComponent(url.slice(url.indexOf(",") + 1)));
    } else {
      if (!name.endsWith(".png") || !url.startsWith("data:image/png;base64,"))
        throw new CaptureError("INVALID_ASSET", "Raster assets must be PNG data URLs.");
      files[name] = Uint8Array.from(atob(url.slice(url.indexOf(",") + 1)), (c) => c.charCodeAt(0));
    }
    expected.delete(name);
  }
  if (expected.size)
    throw new CaptureError("MISSING_ASSET", "Some declared layer or fragment assets are missing.");
  if (options.blender)
    for (const [name, text] of Object.entries(blenderAssets)) files[name] = strToU8(text);
  return files;
}
export function archive(result: CaptureResult, options: ArchiveOptions = {}): Uint8Array {
  return zipSync(packageFiles(result, options), { level: 1 });
}
function downloadBytes(bytes: Uint8Array, name: string): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/zip" })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function download(
  result: CaptureResult,
  name = "html2layers.zip",
  options: ArchiveOptions = {},
): void {
  downloadBytes(archive(result, options), name);
}

/** Browser-first capture and delivery; returns a small receipt instead of base64 image data. */
export async function captureAndDownload(
  target: string | Element,
  options: CaptureAndDownloadOptions = {},
): Promise<DeliveryReceipt> {
  const {
    name = options.blender ? "layers-blender.zip" : "layers.zip",
    blender = false,
    ...captureOptions
  } = options;
  const result = await capture(target, captureOptions);
  const bytes = archive(result, { blender });
  downloadBytes(bytes, name);
  return {
    version,
    schema: result.manifest.schema,
    name,
    layerCount: result.manifest.layers.length,
    fragmentCount: result.manifest.fragments?.items.length ?? 0,
    bytes: bytes.byteLength,
    blender,
    sourceURL: result.manifest.source.url,
    restored: result.manifest.intervention.restored,
    downloadRequested: true,
    warnings: result.manifest.warnings,
  };
}
