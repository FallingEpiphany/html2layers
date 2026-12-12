import { strToU8, zipSync } from "fflate";
import type {
  CaptureManifest,
  CaptureOptions,
  CaptureResult,
  Effects,
  Layer,
  Rect,
} from "./types.js";
export type * from "./types.js";

type NativeCanvas = HTMLCanvasElement & {
  requestPaint(): void;
  getElementImageDefaultSize(element: Element): { width: number; height: number };
};
interface PreparedCapture {
  manifest: CaptureManifest;
  canvas: HTMLCanvasElement;
  clone: Element;
  elements: Element[];
  cleanup(): void;
}
type NativeContext = CanvasRenderingContext2D & {
  drawElementImage(
    element: Element,
    ...args: (number | { preserveElementGeometry: boolean })[]
  ): void;
};
interface Session extends PreparedCapture {
  host: HTMLElement;
  sourceElements: Element[];
  copies: Map<Element, Element>;
  matrices: DOMMatrix[];
  crop: Rect;
}
let active: Session | null = null;
let capturing = false;

export class CaptureError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "CaptureError";
  }
}
export function capabilities() {
  return {
    native:
      typeof CanvasRenderingContext2D !== "undefined" &&
      "drawElementImage" in CanvasRenderingContext2D.prototype &&
      "requestPaint" in HTMLCanvasElement.prototype &&
      "content" in HTMLCanvasElement.prototype &&
      "getElementImageDefaultSize" in HTMLCanvasElement.prototype,
    userAgent: navigator.userAgent,
  };
}
function targetElement(target: string | Element): Element {
  const element = typeof target === "string" ? document.querySelector(target) : target;
  if (!element?.isConnected)
    throw new CaptureError(
      "TARGET_NOT_FOUND",
      "The capture target must be a connected element in this document.",
    );
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0)
    throw new CaptureError("TARGET_NOT_VISIBLE", "The capture target has no rendered area.");
  return element;
}
function effects(element: Element): Effects {
  const s = getComputedStyle(element);
  return {
    opacity: Number(s.opacity),
    mixBlendMode: s.mixBlendMode,
    backgroundBlendMode: s.backgroundBlendMode,
    filter: s.filter,
    backdropFilter: s.backdropFilter,
    isolation: s.isolation,
    transform: s.transform,
    transformOrigin: s.transformOrigin,
    clipPath: s.clipPath,
    overflow: s.overflow,
    borderRadius: s.borderRadius,
    boxShadow: s.boxShadow,
    maskImage: s.maskImage,
    zIndex: s.zIndex,
  };
}
function rectOf(element: Element, root: DOMRect): Rect {
  const r = element.getBoundingClientRect();
  return { x: r.x - root.x, y: r.y - root.y, width: r.width, height: r.height };
}
function clipAncestors(element: Element, root: Element): Element[] {
  const clips: Element[] = [];
  for (let e = element.parentElement; e; e = e.parentElement) {
    const s = getComputedStyle(e);
    if (
      ["hidden", "clip", "scroll", "auto"].includes(s.overflow) ||
      s.clipPath !== "none" ||
      s.maskImage !== "none"
    )
      clips.push(e);
    if (e === root) break;
  }
  return clips;
}
function selectorOf(element: Element, root: Element): string {
  if (element === root) return ":scope";
  const path: string[] = [];
  for (let e: Element | null = element; e && e !== root; e = e.parentElement) {
    path.unshift(
      `${e.localName}:nth-child(${Array.from(e.parentElement!.children).indexOf(e) + 1})`,
    );
  }
  return `:scope > ${path.join(" > ")}`;
}
function groupEffect(e: Effects): boolean {
  return (
    e.opacity !== 1 ||
    e.filter !== "none" ||
    e.clipPath !== "none" ||
    e.maskImage !== "none" ||
    ((e.overflow === "hidden" || e.overflow === "clip") && parseFloat(e.borderRadius) > 0)
  );
}
function externalEffect(e: Effects): boolean {
  return e.mixBlendMode !== "normal" || e.backdropFilter !== "none";
}
function visible(e: Element): boolean {
  const r = e.getBoundingClientRect();
  const s = getComputedStyle(e);
  if (r.width <= 1 && r.height <= 1) return false;
  for (let a: Element | null = e; a; a = a.parentElement)
    if (Number(getComputedStyle(a).opacity) === 0) return false;
  return r.width > 0 && r.height > 0 && s.display !== "none" && s.visibility === "visible";
}
function composedContains(root: Element, e: Element): boolean {
  for (let n: Element | null = e; n;) {
    if (root.contains(n)) return true;
    const scope = n.getRootNode();
    n = scope instanceof ShadowRoot ? scope.host : null;
  }
  return false;
}
function cloneTree(source: Element, copies: Map<Element, Element>, originals: Element[]): Element {
  const copy = source.cloneNode(false) as Element;
  copies.set(source, copy);
  originals.push(source);
  for (const node of source.childNodes)
    copy.append(
      node instanceof Element ? cloneTree(node, copies, originals) : node.cloneNode(true),
    );
  if (source.shadowRoot) {
    const shadow = copy.shadowRoot ?? copy.attachShadow({ mode: "open" });
    shadow.replaceChildren();
    for (const node of source.shadowRoot.childNodes)
      shadow.append(
        node instanceof Element ? cloneTree(node, copies, originals) : node.cloneNode(true),
      );
  }
  return copy;
}
function worldMatrix(element: Element, root: Element): DOMMatrix {
  let m = new DOMMatrix();
  for (let e: Element | null = element; e; e = e.parentElement) {
    const s = getComputedStyle(e);
    if (s.perspective !== "none")
      throw new CaptureError(
        "UNSUPPORTED_TRANSFORM",
        "This version cannot faithfully capture CSS perspective.",
      );
    let t = new DOMMatrix(s.transform === "none" ? undefined : s.transform);
    const values = s.scale === "none" ? [1, 1] : s.scale.split(/\s+/).map(Number);
    if (values.some((n) => !Number.isFinite(n)) || (values.length === 3 && values[2] !== 1))
      throw new CaptureError(
        "UNSUPPORTED_TRANSFORM",
        "Only two-dimensional CSS scaling is supported.",
      );
    const rotate = s.rotate === "none" ? "0deg" : s.rotate;
    if (rotate.includes(" ") && !rotate.startsWith("z "))
      throw new CaptureError(
        "UNSUPPORTED_TRANSFORM",
        "Only two-dimensional CSS rotation is supported.",
      );
    const angle = rotate.replace(/^z /, "");
    let degrees = parseFloat(angle);
    if (angle.endsWith("rad")) degrees *= 180 / Math.PI;
    else if (angle.endsWith("turn")) degrees *= 360;
    t = new DOMMatrix()
      .rotate(degrees)
      .scale(values[0], values[1] ?? values[0])
      .multiply(t);
    if (!t.is2D)
      throw new CaptureError(
        "UNSUPPORTED_TRANSFORM",
        "This version cannot faithfully capture 3D CSS transforms.",
      );
    m = t.multiply(m);
    if (e === root) break;
  }
  return m;
}
function pickLayers(
  root: Element,
  options: CaptureOptions,
): { elements: Element[]; reasons: Map<Element, string> } {
  const mode = options.mode ?? "independent";
  const all = [root, ...root.querySelectorAll("*")];
  const reasons = new Map<Element, string>();
  if (mode === "composite" && all.some((e) => visible(e) && externalEffect(effects(e)))) {
    reasons.set(
      root,
      "Backdrop-dependent blend or filter: preserve the complete component as one compositing group.",
    );
    return { elements: [root], reasons };
  }
  const chosen = new Set<Element>([root]);
  if (options.layers) {
    for (const spec of options.layers) {
      const matches =
        spec.selector === ":scope" ? [root] : Array.from(root.querySelectorAll(spec.selector));
      if (!matches.length)
        throw new CaptureError("LAYER_NOT_FOUND", `No layer matches ${spec.selector}`);
      for (const e of matches) if (visible(e)) chosen.add(e);
    }
  } else {
    const visit = (e: Element) => {
      if (
        /^(script|style|link|meta|noscript)$/.test(e.localName) ||
        getComputedStyle(e).display === "none"
      )
        return;
      if (!visible(e)) {
        for (const child of e.children) visit(child);
        return;
      }
      const fx = effects(e);
      if (e !== root && (groupEffect(fx) || externalEffect(fx))) {
        chosen.add(e);
        if (mode === "composite") {
          reasons.set(e, "Keep subtree effects baked as one compositing group.");
          return;
        }
      }
      const atomic =
        Boolean(e.shadowRoot) ||
        e.matches(
          "img,svg,video,canvas,iframe,input,textarea,select,button,[role=button],[data-layer],h1,h2,h3,h4,h5,h6,p",
        ) ||
        Array.from(e.childNodes).some(
          (n) => n.nodeType === Node.TEXT_NODE && Boolean(n.textContent?.trim()),
        );
      if (e !== root && atomic) {
        chosen.add(e);
        return;
      }
      for (const child of e.children) visit(child);
    };
    visit(root);
  }
  if (mode === "composite") {
    for (const e of all)
      if (visible(e) && groupEffect(effects(e))) {
        for (const candidate of chosen)
          if (candidate !== e && e.contains(candidate)) chosen.delete(candidate);
        chosen.add(e);
        reasons.set(e, "Keep subtree opacity, filter, or mask baked as one compositing group.");
      }
  }
  const elements = all.filter((e) => {
    if (!chosen.has(e)) return false;
    if (e === root || !options.crop) return true;
    const r = rectOf(e, root.getBoundingClientRect()),
      c = options.crop;
    return (
      r.x + r.width > c.x && r.y + r.height > c.y && r.x < c.x + c.width && r.y < c.y + c.height
    );
  });
  if (elements.length > (options.maxLayers ?? 160))
    throw new CaptureError(
      "TOO_MANY_LAYERS",
      `Selected ${elements.length} layers; increase maxLayers or choose explicit component boundaries.`,
    );
  return { elements, reasons };
}
function backgroundOf(root: Element): string {
  for (let e: Element | null = root; e; e = e.parentElement) {
    const c = getComputedStyle(e).backgroundColor;
    if (c !== "rgba(0, 0, 0, 0)" && c !== "transparent") return c;
  }
  return "transparent";
}
export function inspect(target: string | Element, options: CaptureOptions = {}): CaptureManifest {
  const root = targetElement(target);
  const r = root.getBoundingClientRect();
  const scale = options.scale ?? devicePixelRatio;
  const padding = options.padding ?? 8;
  if (
    !Number.isFinite(scale) ||
    scale <= 0 ||
    scale > 8 ||
    !Number.isFinite(padding) ||
    padding < 0 ||
    padding > 256
  )
    throw new CaptureError("INVALID_OPTIONS", "scale must be in (0,8], and padding in [0,256].");
  const crop = options.crop ?? { x: 0, y: 0, width: r.width, height: r.height };
  if (
    ![crop.x, crop.y, crop.width, crop.height].every(Number.isFinite) ||
    crop.x < 0 ||
    crop.y < 0 ||
    crop.width <= 0 ||
    crop.height <= 0 ||
    crop.x + crop.width > r.width + 0.01 ||
    crop.y + crop.height > r.height + 0.01
  )
    throw new CaptureError("INVALID_CROP", "The crop must lie inside the target border box.");
  const { elements, reasons } = pickLayers(root, options);
  const ids = new Map(elements.map((e, i) => [e, `layer-${String(i).padStart(3, "0")}`]));
  const layers: Layer[] = elements.map((e, i) => {
    const rawRect = rectOf(e, r);
    const rect =
      e === root
        ? { x: 0, y: 0, width: crop.width, height: crop.height }
        : { ...rawRect, x: rawRect.x - crop.x, y: rawRect.y - crop.y };
    let parent = e.parentElement;
    while (parent && !ids.has(parent)) parent = parent.parentElement;
    const spec = options.layers?.find((s) =>
      s.selector === ":scope" ? e === root : e.matches(s.selector),
    );
    const name =
      spec?.name ??
      e.getAttribute("data-layer") ??
      e.getAttribute("aria-label") ??
      e.getAttribute("data-testid") ??
      e.localName;
    return {
      id: ids.get(e)!,
      name,
      parentId: parent ? ids.get(parent)! : null,
      selector: selectorOf(e, root),
      tag: e.localName,
      text: e.textContent?.trim().slice(0, 500) || null,
      rect,
      texture: {
        file: `layers/${ids.get(e)}.png`,
        x: Math.floor((rect.x - padding) * scale) / scale,
        y: Math.floor((rect.y - padding) * scale) / scale,
        width:
          Math.ceil((rect.x + rect.width + padding) * scale) -
          Math.floor((rect.x - padding) * scale),
        height:
          Math.ceil((rect.y + rect.height + padding) * scale) -
          Math.floor((rect.y - padding) * scale),
        scale,
        padding,
      },
      effects: effects(e),
      effectTreatment: (options.mode ?? "independent") === "independent" ? "metadata" : "baked",
      transformTreatment: "baked",
      order: i,
      groupReason: reasons.get(e) ?? null,
      clips: (e === root ? [] : clipAncestors(e, root)).map((a) => ({
        rect: { ...rectOf(a, r), x: rectOf(a, r).x - crop.x, y: rectOf(a, r).y - crop.y },
        borderRadius: getComputedStyle(a).borderRadius,
        clipPath: getComputedStyle(a).clipPath,
      })),
      ...(e instanceof HTMLVideoElement
        ? { media: { kind: "video" as const, currentTime: e.currentTime, paused: e.paused } }
        : {}),
    };
  });
  return {
    schema: "html2layers/1",
    createdAt: new Date().toISOString(),
    source: {
      url: location.href,
      title: document.title,
      selector: typeof target === "string" ? target : selectorOf(root, document.documentElement),
      viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
      scroll: { x: scrollX, y: scrollY },
    },
    mode: options.mode ?? "independent",
    engine: "native",
    bounds: {
      x: r.x + scrollX + crop.x,
      y: r.y + scrollY + crop.y,
      width: crop.width,
      height: crop.height,
    },
    background: options.background ?? backgroundOf(root),
    scale,
    composite: {
      file: "composite.png",
      members: layers.map((l) => l.id),
      treatment: "bound-native-render",
    },
    layers,
    warnings: [],
    verification: {
      reference: "reference.png",
      referenceKind: "native-unsplit-clone",
      reconstructed: "reconstructed.png",
      status: "unverified",
    },
  };
}
async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new CaptureError("TIMEOUT", label)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer!);
  }
}
async function dataURL(
  url: string,
  cache: Map<string, Promise<string>>,
  timeout: number,
): Promise<string> {
  if (url.startsWith("data:")) return url;
  if (!cache.has(url))
    cache.set(
      url,
      (async () => {
        const response = await fetch(url, {
          mode: "cors",
          credentials:
            new URL(url, location.href).origin === location.origin ? "same-origin" : "omit",
          signal: AbortSignal.timeout(timeout),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        return await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        });
      })(),
    );
  return cache.get(url)!;
}
function freezeStyle(source: Element, copy: Element): void {
  const style = getComputedStyle(source);
  const target = (copy as HTMLElement | SVGElement).style;
  for (const property of style)
    target.setProperty(property, style.getPropertyValue(property), "important");
  target.setProperty("animation-play-state", "paused", "important");
  target.setProperty("transition", "none", "important");
  target.setProperty("caret-color", "transparent", "important");
  copy.removeAttribute("autofocus");
  for (const attr of Array.from(copy.attributes))
    if (attr.name.startsWith("on")) copy.removeAttribute(attr.name);
}
export async function prepareCapture(
  target: string | Element,
  options: CaptureOptions = {},
): Promise<PreparedCapture> {
  if (active)
    throw new CaptureError(
      "CAPTURE_IN_PROGRESS",
      "Finish or clean up the current capture before starting another.",
    );
  if (!capabilities().native)
    throw new CaptureError(
      "NATIVE_UNAVAILABLE",
      "Native HTML-in-Canvas is required. There is no alternate capture engine.",
    );
  const root = targetElement(target);
  const manifest = inspect(root, options);
  manifest.source.selector = typeof target === "string" ? target : manifest.source.selector;
  await withTimeout(document.fonts.ready, options.timeoutMs ?? 10000, "Fonts did not settle.");
  const { elements: sourceElements } = pickLayers(root, options);
  const originals: Element[] = [];
  const copies = new Map<Element, Element>();
  let clone = cloneTree(root, copies, originals);
  const host = document.createElement("div");
  host.setAttribute("data-html2layers-host", "");
  host.style.cssText = `all:initial!important;position:fixed!important;left:0!important;top:0!important;z-index:2147483647!important;pointer-events:none!important;width:${getComputedStyle(root).width};height:${getComputedStyle(root).height};`;
  const shadow = host.attachShadow({ mode: "open" });
  const canvas = document.createElement("canvas");
  const maxWidth =
    Math.max(manifest.bounds.width, ...manifest.layers.map((l) => l.rect.width)) +
    (options.padding ?? 8) * 2;
  const maxHeight =
    Math.max(manifest.bounds.height, ...manifest.layers.map((l) => l.rect.height)) +
    (options.padding ?? 8) * 2;
  if (
    maxWidth * manifest.scale > 16384 ||
    maxHeight * manifest.scale > 16384 ||
    maxWidth * maxHeight * manifest.scale ** 2 > 64_000_000
  )
    throw new CaptureError("TEXTURE_TOO_LARGE", "Capture a smaller component or reduce scale.");
  canvas.width = Math.ceil(maxWidth * manifest.scale);
  canvas.height = Math.ceil(maxHeight * manifest.scale);
  canvas.style.cssText = `display:block;width:${getComputedStyle(root).width};height:${getComputedStyle(root).height};pointer-events:none;`;
  canvas.setAttribute("content", "drawable");
  canvas.append(clone);
  shadow.append(canvas);
  const pausedVideos: HTMLVideoElement[] = [];
  const session: Session = {
    manifest,
    canvas,
    clone,
    elements: [],
    host,
    sourceElements,
    copies,
    matrices: [],
    crop: options.crop ?? {
      x: 0,
      y: 0,
      width: root.getBoundingClientRect().width,
      height: root.getBoundingClientRect().height,
    },
    cleanup: () => {
      host.remove();
      for (const video of pausedVideos)
        void video.play().catch(() => {
          /* Browser autoplay policy may prevent restoration; report in the retained manifest. */ manifest.warnings.push(
            {
              code: "MEDIA_RESUME_BLOCKED",
              message: "The browser blocked resuming a previously playing video.",
            },
          );
        });
      if (active === session) active = null;
    },
  };
  active = session;
  try {
    const pseudoCSS = new Map<ShadowRoot, string[]>();
    const assetCache = new Map<string, Promise<string>>();
    const assetJobs: Promise<void>[] = [];
    for (let i = 0; i < originals.length; i++) {
      const original = originals[i];
      let copy = copies.get(original)!;
      if (original !== root && !composedContains(clone, copy)) continue;
      const originalRect = rectOf(original, root.getBoundingClientRect());
      const crop = session.crop;
      if (
        original !== root &&
        (originalRect.width > 0 || originalRect.height > 0) &&
        (originalRect.x + originalRect.width < crop.x ||
          originalRect.y + originalRect.height < crop.y ||
          originalRect.x > crop.x + crop.width ||
          originalRect.y > crop.y + crop.height)
      ) {
        copy.remove();
        continue;
      }
      if (/^(script|style|link|meta|noscript)$/.test(original.localName)) {
        copy.remove();
        continue;
      }
      if (original instanceof HTMLIFrameElement)
        throw new CaptureError(
          "IFRAME_UNSUPPORTED",
          "Capture iframe content from its own document; cross-document capture is not supported.",
        );
      if (original instanceof HTMLVideoElement || original instanceof HTMLCanvasElement) {
        if (
          original instanceof HTMLVideoElement &&
          options.freezeMedia === true &&
          !original.paused
        ) {
          original.pause();
          pausedVideos.push(original);
        }
        if (original instanceof HTMLVideoElement && original.readyState < 2)
          throw new CaptureError("MEDIA_NOT_READY", "A video frame is not available yet.");
        const image = document.createElement("img");
        const bitmap = document.createElement("canvas");
        bitmap.width =
          original instanceof HTMLVideoElement
            ? original.videoWidth
            : (original as HTMLCanvasElement).width;
        bitmap.height =
          original instanceof HTMLVideoElement
            ? original.videoHeight
            : (original as HTMLCanvasElement).height;
        bitmap.getContext("2d")!.drawImage(original as CanvasImageSource, 0, 0);
        try {
          image.src = bitmap.toDataURL();
        } catch {
          throw new CaptureError(
            "MEDIA_NOT_READABLE",
            "The current media frame is protected by origin rules and cannot be captured by page JavaScript.",
          );
        }
        copy.replaceWith(image);
        copy = image;
        copies.set(original, copy);
      }
      freezeStyle(original, copy);
      copy.setAttribute("data-h2l-node", String(i));
      if (original instanceof HTMLInputElement && copy instanceof HTMLInputElement) {
        copy.value = original.value;
        copy.checked = original.checked;
      }
      if (original instanceof HTMLTextAreaElement && copy instanceof HTMLTextAreaElement)
        copy.value = original.value;
      if (original instanceof HTMLSelectElement && copy instanceof HTMLSelectElement)
        copy.selectedIndex = original.selectedIndex;
      for (const pseudo of [
        "::before",
        "::after",
        ...(original.matches("input,textarea") ? ["::placeholder"] : []),
      ]) {
        const ps = getComputedStyle(original, pseudo);
        if (pseudo === "::placeholder" || (ps.content !== "none" && ps.content !== "normal")) {
          const scope = copy.getRootNode() as ShadowRoot;
          const rules = pseudoCSS.get(scope) ?? [];
          rules.push(
            `[data-h2l-node="${i}"]${pseudo}{${Array.from(ps)
              .map((p) => `${p}:${ps.getPropertyValue(p)}!important`)
              .join(";")}}`,
          );
          pseudoCSS.set(scope, rules);
        }
      }
      {
        if (
          original instanceof HTMLImageElement &&
          copy instanceof HTMLImageElement &&
          original.currentSrc
        ) {
          const image = copy;
          const url = original.currentSrc;
          assetJobs.push(
            (async () => {
              try {
                image.removeAttribute("srcset");
                image.removeAttribute("sizes");
                image.loading = "eager";
                image.src = await dataURL(url, assetCache, options.timeoutMs ?? 10000);
              } catch (e) {
                throw new CaptureError(
                  "ASSET_NOT_READABLE",
                  `Image could not be made origin-clean: ${url.split("?")[0]} (${String(e)})`,
                );
              }
            })(),
          );
        }
        const style = (copy as HTMLElement).style;
        for (const property of ["background-image", "mask-image", "border-image-source"]) {
          const value = style.getPropertyValue(property);
          if (!value.includes("url(")) continue;
          assetJobs.push(
            (async () => {
              let resolved = value;
              for (const match of value.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
                try {
                  resolved = resolved.replace(
                    match[0],
                    `url("${await dataURL(match[1], assetCache, options.timeoutMs ?? 10000)}")`,
                  );
                } catch (e) {
                  throw new CaptureError(
                    "ASSET_NOT_READABLE",
                    `CSS image could not be made origin-clean (${String(e)}).`,
                  );
                }
              }
              style.setProperty(property, resolved, "important");
            })(),
          );
        }
      }
    }
    await Promise.all(assetJobs);
    clone = copies.get(root)!;
    session.clone = clone;
    // X and many icon libraries reference a document-level SVG sprite. Resolve it before isolation in the shadow root.
    for (const [source, use] of copies) {
      if (use.localName !== "use" || !composedContains(clone, use)) continue;
      const href = use.getAttribute("href") ?? use.getAttribute("xlink:href");
      if (!href) continue;
      const url = new URL(href, location.href);
      const sourceScope = source.getRootNode() as Document | ShadowRoot;
      const definition =
        url.origin === location.origin && url.pathname === location.pathname
          ? (sourceScope.getElementById(decodeURIComponent(url.hash.slice(1))) ??
            document.getElementById(decodeURIComponent(url.hash.slice(1))))
          : null;
      if (!definition)
        throw new CaptureError("SVG_REFERENCE_UNRESOLVED", `Cannot resolve SVG sprite ${href}.`);
      const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
      group.setAttribute("style", use.getAttribute("style") ?? "");
      for (const child of definition.children) group.append(child.cloneNode(true));
      group.setAttribute(
        "transform",
        `translate(${parseFloat(use.getAttribute("x") ?? "0")},${parseFloat(use.getAttribute("y") ?? "0")}) ${use.getAttribute("transform") ?? ""}`,
      );
      use.replaceWith(group);
    }
    for (const [scope, rules] of pseudoCSS) {
      const style = document.createElement("style");
      style.textContent = rules.join("\n");
      scope.prepend(style);
    }
    const rootStyle = (clone as HTMLElement).style;
    rootStyle.setProperty("margin", "0", "important");
    rootStyle.setProperty("position", "relative", "important");
    rootStyle.setProperty("left", "0", "important");
    rootStyle.setProperty("top", "0", "important");
    rootStyle.setProperty("transform", "none", "important");
    session.elements = sourceElements.map((e) => copies.get(e)!);
    session.matrices = sourceElements.map((e) => worldMatrix(e, root));
    document.body.append(host);
    for (const image of clone.querySelectorAll("img"))
      if (!image.complete)
        await withTimeout(
          image.decode(),
          options.timeoutMs ?? 10000,
          "A cloned image did not decode.",
        );
    if (clone instanceof HTMLImageElement && !clone.complete)
      await withTimeout(
        clone.decode(),
        options.timeoutMs ?? 10000,
        "The target image did not decode.",
      );
    clone.setAttribute("drawable", "");
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    // Drawable introduces containing blocks. Check geometry rather than assuming the clone stayed identical.
    const cloneRootRect = clone.getBoundingClientRect();
    for (let i = 0; i < session.elements.length; i++) {
      if (i === 0) continue;
      const a = manifest.layers[i].rect;
      const raw = rectOf(session.elements[i], cloneRootRect);
      const b = { ...raw, x: raw.x - session.crop.x, y: raw.y - session.crop.y };
      if (
        Math.max(
          Math.abs(a.x - b.x),
          Math.abs(a.y - b.y),
          Math.abs(a.width - b.width),
          Math.abs(a.height - b.height),
        ) > 1
      )
        manifest.warnings.push({
          code: "CLONE_LAYOUT_DRIFT",
          message:
            "Frozen clone geometry differs from the live element by more than one CSS pixel.",
          layerId: manifest.layers[i].id,
        });
    }
    return session;
  } catch (error) {
    session.cleanup();
    throw error;
  }
}
export function cleanup(): void {
  active?.cleanup();
}
async function paint(session: Session, timeout = 10000): Promise<void> {
  await withTimeout(
    new Promise<void>((resolve) => {
      session.canvas.addEventListener("paint", () => resolve(), { once: true });
      (session.canvas as NativeCanvas).requestPaint();
    }),
    timeout,
    "The native canvas did not paint.",
  );
}
function canvasOf(width: number, height: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(width));
  c.height = Math.max(1, Math.ceil(height));
  return c;
}
function renderNative(session: Session, index: number, padding: number): string {
  const element = session.elements[index];
  const layer = session.manifest.layers[index];
  const defaultSize = (session.canvas as NativeCanvas).getElementImageDefaultSize(element);
  // The API returns canvas-grid units, but source rectangles use CSS pixels.
  // A cropped tall page can have completely different horizontal/vertical ratios.
  const canvasCSS = getComputedStyle(session.canvas);
  const css = getComputedStyle(session.sourceElements[index]);
  const borderBox = (axis: "width" | "height", fallback: number) => {
    const value = parseFloat(css[axis]);
    if (!Number.isFinite(value)) return Number(fallback.toFixed(4));
    const edges =
      axis === "width"
        ? ["padding-left", "padding-right", "border-left-width", "border-right-width"]
        : ["padding-top", "padding-bottom", "border-top-width", "border-bottom-width"];
    return (
      value +
      (css.boxSizing === "border-box"
        ? 0
        : edges.reduce((n, p) => n + (parseFloat(css.getPropertyValue(p)) || 0), 0))
    );
  };
  const w = borderBox(
    "width",
    (defaultSize.width * parseFloat(canvasCSS.width)) / session.canvas.width,
  );
  const h = borderBox(
    "height",
    (defaultSize.height * parseFloat(canvasCSS.height)) / session.canvas.height,
  );
  const m = session.matrices[index];
  const scale = session.manifest.scale;
  const textureX = padding === 0 ? layer.rect.x : layer.texture.x;
  const textureY = padding === 0 ? layer.rect.y : layer.texture.y;
  const offsetX = Math.round(layer.rect.x * scale) / scale - textureX,
    offsetY = Math.round(layer.rect.y * scale) / scale - textureY;
  const points = [
    [0, 0],
    [w, 0],
    [0, h],
    [w, h],
  ].map(([x, y]) => ({ x: m.a * x + m.c * y, y: m.b * x + m.d * y }));
  const minX = Math.min(...points.map((p) => p.x)),
    minY = Math.min(...points.map((p) => p.y));
  const context = session.canvas.getContext("2d") as NativeContext;
  context.reset();
  context.setTransform(scale, 0, 0, scale, 0, 0);
  if (index !== 0)
    for (const clip of layer.clips) {
      if (clip.clipPath !== "none")
        throw new CaptureError(
          "UNSUPPORTED_ANCESTOR_CLIP",
          "A detached descendant has a non-rectangular CSS clip-path ancestor. Select the clipped component as an atomic layer.",
        );
      context.beginPath();
      const radius = parseFloat(clip.borderRadius) || 0;
      context.roundRect(
        clip.rect.x - textureX,
        clip.rect.y - textureY,
        clip.rect.width,
        clip.rect.height,
        radius,
      );
      context.clip();
    }
  context.setTransform(
    scale * m.a,
    scale * m.b,
    scale * m.c,
    scale * m.d,
    scale * (offsetX - minX - (index === 0 ? session.crop.x : 0)),
    scale * (offsetY - minY - (index === 0 ? session.crop.y : 0)),
  );
  if (layer.effects.boxShadow !== "none" || layer.effects.filter !== "none")
    context.drawElementImage(
      element,
      -padding,
      -padding,
      w + padding * 2,
      h + padding * 2,
      -padding,
      -padding,
      w + padding * 2,
      h + padding * 2,
      { preserveElementGeometry: true },
    );
  else context.drawElementImage(element, 0, 0, w, h, { preserveElementGeometry: true });
  const output = canvasOf(
    padding === 0 ? layer.rect.width * scale : layer.texture.width,
    padding === 0 ? layer.rect.height * scale : layer.texture.height,
  );
  output.getContext("2d")!.drawImage(session.canvas, 0, 0);
  return output.toDataURL("image/png");
}
function splitNative(session: Session): void {
  for (let i = 0; i < session.elements.length; i++) {
    const element = session.elements[i];
    element.setAttribute("drawable", "");
    if (session.manifest.mode === "independent") {
      const style = (element as HTMLElement).style;
      for (const [p, v] of [
        ["opacity", "1"],
        ["mix-blend-mode", "normal"],
        ["filter", "none"],
        ["backdrop-filter", "none"],
      ])
        style.setProperty(p, v, "important");
    }
  }
}
async function imageOf(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}
export async function reconstruct(result: CaptureResult): Promise<string> {
  const { manifest, assets } = result;
  const scale = manifest.scale;
  const render = async (layer: Layer): Promise<HTMLCanvasElement> => {
    const c = canvasOf(manifest.bounds.width * scale, manifest.bounds.height * scale);
    const ctx = c.getContext("2d")!;
    const image = await imageOf(assets[layer.texture.file]);
    ctx.drawImage(image, layer.texture.x * scale, layer.texture.y * scale);
    for (const child of manifest.layers
      .filter((l) => l.parentId === layer.id)
      .sort((a, b) => a.order - b.order)) {
      const childCanvas = await render(child);
      ctx.save();
      if (layer.effects.overflow === "hidden" || layer.effects.overflow === "clip") {
        ctx.beginPath();
        const radius = parseFloat(layer.effects.borderRadius) || 0;
        ctx.roundRect(
          layer.rect.x * scale,
          layer.rect.y * scale,
          layer.rect.width * scale,
          layer.rect.height * scale,
          radius * scale,
        );
        ctx.clip();
      }
      if (child.effectTreatment === "metadata") {
        ctx.globalAlpha = child.effects.opacity;
        if (child.effects.mixBlendMode !== "normal")
          ctx.globalCompositeOperation = child.effects.mixBlendMode as GlobalCompositeOperation;
        if (child.effects.filter !== "none") ctx.filter = child.effects.filter;
      }
      ctx.drawImage(childCanvas, 0, 0);
      ctx.restore();
    }
    return c;
  };
  const output = canvasOf(manifest.bounds.width * scale, manifest.bounds.height * scale);
  const ctx = output.getContext("2d")!;
  ctx.fillStyle = manifest.background;
  ctx.fillRect(0, 0, output.width, output.height);
  for (const root of manifest.layers.filter((l) => l.parentId === null)) {
    ctx.save();
    if (root.effectTreatment === "metadata") {
      ctx.globalAlpha = root.effects.opacity;
      if (root.effects.filter !== "none") ctx.filter = root.effects.filter;
    }
    ctx.drawImage(await render(root), 0, 0);
    ctx.restore();
  }
  return output.toDataURL("image/png");
}
export async function measure(result: CaptureResult): Promise<CaptureManifest["verification"]> {
  const ref = await imageOf(result.assets["reference.png"]),
    actual = await imageOf(result.assets["reconstructed.png"]);
  const c = canvasOf(ref.width, ref.height);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(ref, 0, 0);
  const a = ctx.getImageData(0, 0, c.width, c.height).data;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.drawImage(actual, 0, 0);
  const b = ctx.getImageData(0, 0, c.width, c.height).data;
  let total = 0,
    max = 0,
    changed = 0;
  for (let i = 0; i < a.length; i += 4) {
    let delta = 0;
    for (let k = 0; k < 4; k++) {
      const d = Math.abs(a[i + k] - b[i + k]);
      total += d;
      max = Math.max(max, d);
      delta = Math.max(delta, d);
    }
    if (delta > 8) changed++;
  }
  return {
    ...result.manifest.verification,
    status: "measured",
    meanAbsoluteError: total / a.length,
    changedPixelRatio: changed / (a.length / 4),
    maxChannelError: max,
  };
}
async function registerSparseLayers(result: CaptureResult): Promise<void> {
  const reference = await imageOf(result.assets["reference.png"]);
  const refCanvas = canvasOf(reference.width, reference.height);
  const refCtx = refCanvas.getContext("2d", { willReadFrequently: true })!;
  refCtx.drawImage(reference, 0, 0);
  const ref = refCtx.getImageData(0, 0, refCanvas.width, refCanvas.height).data;
  for (const layer of result.manifest.layers.slice(1)) {
    if (
      layer.effects.opacity !== 1 ||
      layer.effects.mixBlendMode !== "normal" ||
      layer.effects.filter !== "none"
    )
      continue;
    const image = await imageOf(result.assets[layer.texture.file]);
    const c = canvasOf(image.width, image.height);
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
    const points: { x: number; y: number; r: number; g: number; b: number }[] = [];
    let covered = 0;
    for (let y = 0; y < c.height; y++)
      for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        if (pixels[i + 3] > 0) covered++;
        if (pixels[i + 3] === 255 && Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) > 30)
          points.push({ x, y, r: pixels[i], g: pixels[i + 1], b: pixels[i + 2] });
      }
    if (covered / (c.width * c.height) > 0.6 || points.length < 32) continue;
    const sample = points.filter((_, i) => i % Math.max(1, Math.floor(points.length / 1500)) === 0);
    const ox = Math.round(layer.texture.x * result.manifest.scale),
      oy = Math.round(layer.texture.y * result.manifest.scale);
    const error = (dx: number, dy: number) => {
      let sum = 0,
        count = 0;
      for (const p of sample) {
        const x = ox + p.x + dx,
          y = oy + p.y + dy;
        if (x < 0 || y < 0 || x >= refCanvas.width || y >= refCanvas.height) continue;
        const i = (y * refCanvas.width + x) * 4;
        sum += Math.abs(ref[i] - p.r) + Math.abs(ref[i + 1] - p.g) + Math.abs(ref[i + 2] - p.b);
        count++;
      }
      return count ? sum / (count * 3) : Infinity;
    };
    const baseline = error(0, 0);
    let best = baseline,
      dx = 0,
      dy = 0;
    for (let y = -2; y <= 2; y++)
      for (let x = -2; x <= 2; x++) {
        const value = error(x, y);
        if (value < best) {
          best = value;
          dx = x;
          dy = y;
        }
      }
    if (baseline - best >= 2 && best <= baseline * 0.5 && (dx || dy)) {
      layer.texture.x += dx / result.manifest.scale;
      layer.texture.y += dy / result.manifest.scale;
      layer.registration = {
        dx,
        dy,
        beforeError: baseline,
        afterError: best,
        samples: sample.length,
      };
    }
  }
}
function backgroundImage(url: string, manifest: CaptureManifest): Promise<string> {
  return (async () => {
    const c = canvasOf(
      manifest.bounds.width * manifest.scale,
      manifest.bounds.height * manifest.scale,
    );
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = manifest.background;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(await imageOf(url), 0, 0);
    return c.toDataURL();
  })();
}
export async function capture(
  target: string | Element,
  options: CaptureOptions = {},
): Promise<CaptureResult> {
  if (capturing)
    throw new CaptureError("CAPTURE_IN_PROGRESS", "Wait for the current capture to finish.");
  capturing = true;
  let session: Session | null = null;
  try {
    options.onProgress?.({ phase: "prepare" });
    session = (await prepareCapture(target, options)) as Session;
    options.onProgress?.({ phase: "reference" });
    await paint(session, options.timeoutMs);
    const reference = await backgroundImage(renderNative(session, 0, 0), session.manifest);
    options.onProgress?.({ phase: "split" });
    splitNative(session);
    await paint(session, options.timeoutMs);
    const result: CaptureResult = {
      manifest: session.manifest,
      assets: { "reference.png": reference, "composite.png": reference },
    };
    for (let i = 0; i < session.elements.length; i++) {
      options.onProgress?.({ phase: "layer", layerId: session.manifest.layers[i].id });
      result.assets[session.manifest.layers[i].texture.file] = renderNative(
        session,
        i,
        session.manifest.layers[i].texture.padding,
      );
    }
    options.onProgress?.({ phase: "reconstruct" });
    if (options.alignToReference !== false) await registerSparseLayers(result);
    result.assets["reconstructed.png"] = await reconstruct(result);
    result.manifest.verification = await measure(result);
    if (
      result.manifest.mode === "independent" &&
      result.manifest.layers.some((l) => externalEffect(l.effects))
    )
      result.manifest.warnings.push({
        code: "EXTERNAL_EFFECT_METADATA",
        message:
          "Backdrop effects are recorded for downstream rendering; a detached texture cannot contain its original backdrop.",
      });
    if ((result.manifest.verification.changedPixelRatio ?? 1) > 0.015)
      result.manifest.warnings.push({
        code: "RECOMPOSITION_DIFF",
        message:
          "More than 1.5% of pixels differ from the unsplit native clone. Consult the measured error; the capture is not verified against the live page.",
      });
    return result;
  } finally {
    session?.cleanup();
    capturing = false;
  }
}
export function base64Bytes(url: string): Uint8Array {
  const content = url.slice(url.indexOf(",") + 1);
  return Uint8Array.from(atob(content), (c) => c.charCodeAt(0));
}
export function archive(result: CaptureResult): Uint8Array {
  const files: Record<string, Uint8Array> = {
    "scene.json": strToU8(JSON.stringify(result.manifest, null, 2)),
    "preview.html": strToU8(previewHTML(result)),
  };
  for (const [name, url] of Object.entries(result.assets)) files[name] = base64Bytes(url);
  return zipSync(files, { level: 1 });
}
export function download(result: CaptureResult, name = "html2layers.zip"): void {
  const url = URL.createObjectURL(
    new Blob([archive(result) as BlobPart], { type: "application/zip" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function previewHTML(result: CaptureResult): string {
  const manifest = JSON.stringify(result.manifest).replaceAll("<", "\\u003c");
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>html2layers capture</title><style>body{margin:24px;background:#17191c;color:#eee;font:14px system-ui}main{display:flex;gap:24px;align-items:flex-start}aside{width:280px;flex-shrink:0}label{display:block;margin:8px 0}#scene{position:relative;isolation:isolate;flex-shrink:0}#scene img{position:absolute;pointer-events:none;max-width:none}button,select{margin:4px;padding:8px}small{color:#b5bcc5}</style><h1>html2layers</h1><main><aside><p id="info"></p><button id="all">Show all</button><button id="none">Hide all</button><label><input id="effects" type="checkbox" checked> Apply recorded group effects</label><label><input id="explode" type="range" min="0" max="60" value="0"> Layer separation</label><div id="list"></div><small>Textures contain pixels. Text and layout are recorded as metadata, not editable vectors. CSS transforms are baked into textures.</small></aside><div id="scene"></div></main><script>const m=${manifest};const scene=document.querySelector('#scene');scene.style.width=m.bounds.width+'px';scene.style.height=m.bounds.height+'px';scene.style.background=m.background;document.querySelector('#info').textContent=m.mode+' / '+m.engine+' / '+m.layers.length+' layers';const groups=new Map;for(const l of m.layers){const g=document.createElement('div');g.style.cssText='position:absolute;inset:0;pointer-events:none';g.dataset.layer=l.id;const image=new Image;image.src=l.texture.file;image.alt=l.name;image.style.left=l.texture.x+'px';image.style.top=l.texture.y+'px';image.style.width=l.texture.width/l.texture.scale+'px';image.style.height=l.texture.height/l.texture.scale+'px';g.append(image);groups.set(l.id,g);(groups.get(l.parentId)||scene).append(g);const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=true;check.onchange=()=>g.style.display=check.checked?'':'none';label.append(check,document.createTextNode(' '+l.id+' · '+l.name));document.querySelector('#list').append(label)}function effects(){for(const l of m.layers){const g=groups.get(l.id),enabled=document.querySelector('#effects').checked&&l.effectTreatment==='metadata';g.style.opacity=enabled?l.effects.opacity:1;g.style.mixBlendMode=enabled?l.effects.mixBlendMode:'normal';g.style.filter=enabled?l.effects.filter:'none';}}document.querySelector('#effects').onchange=effects;effects();for(const[id,value]of[['all',true],['none',false]])document.querySelector('#'+id).onclick=()=>{for(const input of document.querySelectorAll('#list input')){input.checked=value;input.onchange()}};document.querySelector('#explode').oninput=e=>{const n=+e.target.value;for(const l of m.layers)groups.get(l.id).style.translate=(l.order*n/8)+'px '+(-l.order*n/12)+'px'};</script>`;
}
