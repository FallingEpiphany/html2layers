import type { CaptureManifest, CaptureOptions, Effects, Layer, Rect } from "./types.js";

export class CaptureError extends Error {
  constructor(
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "CaptureError";
  }
}
export function box(e: Element): Rect {
  const r = e.getBoundingClientRect();
  return { x: r.x, y: r.y, width: r.width, height: r.height };
}
export function domPath(e: Element): string {
  const parts: string[] = [];
  for (let n: Element | null = e; n;) {
    const parent: Element | null = n.parentElement;
    parts.unshift(
      n.localName + (parent ? `:nth-child(${Array.from(parent.children).indexOf(n) + 1})` : ""),
    );
    if (parent) n = parent;
    else {
      const scope = n.getRootNode();
      if (scope instanceof ShadowRoot) {
        parts.unshift("::shadow");
        n = scope.host;
      } else n = null;
    }
  }
  return parts.join(" > ");
}
export function effects(e: Element): Effects {
  const s = getComputedStyle(e);
  return {
    backgroundColor: s.backgroundColor,
    backgroundImage: s.backgroundImage,
    opacity: Number(s.opacity),
    mixBlendMode: s.mixBlendMode,
    backgroundBlendMode: s.backgroundBlendMode,
    filter: s.filter,
    backdropFilter: s.backdropFilter,
    clipPath: s.clipPath,
    maskImage: s.maskImage,
    overflow: s.overflow,
    overflowX: s.overflowX,
    overflowY: s.overflowY,
    borderRadius: s.borderRadius,
    boxShadow: s.boxShadow,
    transform: s.transform,
    transformOrigin: s.transformOrigin,
    translate: s.translate,
    rotate: s.rotate,
    scale: s.scale,
    perspective: s.perspective,
    isolation: s.isolation,
    position: s.position,
    zIndex: s.zIndex,
  };
}
export function elementsIn(root: Element): Element[] {
  const all: Element[] = [];
  const visit = (e: Element) => {
    all.push(e);
    for (const child of e.children) visit(child);
    if (e.shadowRoot) for (const child of e.shadowRoot.children) visit(child);
  };
  visit(root);
  return all;
}
function parentOf(e: Element): Element | null {
  const scope = e.getRootNode();
  return e.parentElement ?? (scope instanceof ShadowRoot ? scope.host : null);
}
function visible(e: Element): boolean {
  const r = e.getBoundingClientRect(),
    s = getComputedStyle(e);
  if (r.width <= 0 || r.height <= 0 || s.display === "none" || s.visibility !== "visible")
    return false;
  if (r.width <= 1 && r.height <= 1 && (s.clipPath !== "none" || s.clip !== "auto")) return false;
  for (let n: Element | null = e; n; n = parentOf(n))
    if (Number(getComputedStyle(n).opacity) === 0) return false;
  return true;
}
function clipGroup(e: Effects): boolean {
  return (
    e.clipPath !== "none" ||
    e.maskImage !== "none" ||
    (["hidden", "clip"].includes(e.overflow) && parseFloat(e.borderRadius) > 0)
  );
}
function effectGroup(e: Effects): boolean {
  return (
    clipGroup(e) ||
    e.opacity !== 1 ||
    e.filter !== "none" ||
    e.mixBlendMode !== "normal" ||
    e.backdropFilter !== "none"
  );
}
export interface Plan {
  root: Element;
  elements: Element[];
  manifest: CaptureManifest;
}
export function plan(target: string | Element, options: CaptureOptions = {}): Plan {
  const root = typeof target === "string" ? document.querySelector(target) : target;
  if (!root?.isConnected)
    throw new CaptureError("TARGET_NOT_FOUND", "Capture a connected component in this document.");
  const rootRect = box(root);
  if (rootRect.width <= 0 || rootRect.height <= 0)
    throw new CaptureError("TARGET_NOT_VISIBLE", "The component has no rendered area.");
  const scale = options.scale ?? devicePixelRatio,
    padding = options.padding ?? 8,
    mode = options.mode ?? "independent";
  if (
    !Number.isFinite(scale) ||
    scale <= 0 ||
    scale > 8 ||
    !Number.isFinite(padding) ||
    padding < 0 ||
    padding > 256
  )
    throw new CaptureError("INVALID_OPTIONS", "scale must be in (0,8] and padding in [0,256].");
  if (mode !== "independent" && mode !== "composite")
    throw new CaptureError("INVALID_OPTIONS", "Unknown boundary selection mode.");
  const names = new Map<Element, string>(),
    requested = new Set<Element>([root]);
  if (options.layers)
    for (const spec of options.layers) {
      const matches =
        spec.selector === ":scope" ? [root] : Array.from(root.querySelectorAll(spec.selector));
      if (!matches.length)
        throw new CaptureError("LAYER_NOT_FOUND", `No layer matches ${spec.selector}`);
      for (const e of matches) {
        if (visible(e)) requested.add(e);
        if (spec.name) names.set(e, spec.name);
      }
    }
  const chosen = new Set<Element>([root]),
    reasons = new Map<Element, string>();
  const visit = (e: Element) => {
    const style = getComputedStyle(e);
    if (style.display === "none" || /^(script|style|link|meta|noscript)$/.test(e.localName)) return;
    const shown = visible(e),
      fx = effects(e);
    // A single top-down traversal owns group selection. An atomic group is never rescanned.
    if (mode === "composite" && shown && effectGroup(fx)) {
      chosen.add(e);
      reasons.set(e, "Outermost native effect subtree retained as one boundary.");
      return;
    }
    if (options.layers) {
      if (requested.has(e)) chosen.add(e);
    } else if (e !== root && shown) {
      const atomic =
        clipGroup(fx) ||
        Boolean(e.shadowRoot) ||
        e.matches(
          "img,svg,video,canvas,iframe,input,textarea,select,button,[role=button],[data-layer],h1,h2,h3,h4,h5,h6,p",
        ) ||
        Array.from(e.childNodes).some(
          (n) => n.nodeType === Node.TEXT_NODE && Boolean(n.textContent?.trim()),
        );
      if (atomic) {
        chosen.add(e);
        if (clipGroup(fx)) reasons.set(e, "The component owns its clipping boundary.");
        return;
      }
      if (effectGroup(fx)) chosen.add(e);
    }
    for (const child of e.children) visit(child);
  };
  visit(root);
  const selected = elementsIn(root).filter((e) => chosen.has(e));
  if (selected.length > (options.maxLayers ?? 160))
    throw new CaptureError(
      "TOO_MANY_LAYERS",
      "Select coarser component boundaries or increase maxLayers.",
    );
  const ids = new Map(selected.map((e, i) => [e, `layer-${String(i).padStart(3, "0")}`]));
  const layers: Layer[] = selected.map((e, i) => {
    let parent = parentOf(e);
    while (parent && !ids.has(parent)) parent = parentOf(parent);
    const rect = box(e),
      ancestors = [];
    for (let n = parentOf(e); n; n = parentOf(n))
      ancestors.push({
        domPath: domPath(n),
        layerId: ids.get(n) ?? null,
        viewportRect: box(n),
        effects: effects(n),
        scroll: { x: n.scrollLeft, y: n.scrollTop },
        treatment: "recorded" as const,
      });
    return {
      id: ids.get(e)!,
      parentId: parent ? ids.get(parent)! : null,
      order: i,
      name:
        names.get(e) ?? e.getAttribute("data-layer") ?? e.getAttribute("aria-label") ?? e.localName,
      domPath: domPath(e),
      tag: e.localName,
      text: e.textContent?.trim().slice(0, 500) || null,
      geometry: {
        viewportRect: rect,
        relativeRect: { ...rect, x: rect.x - rootRect.x, y: rect.y - rootRect.y },
        nativeBorderBox: null,
      },
      texture: {
        file: `layers/${ids.get(e)}.png`,
        width: null,
        height: null,
        pixelsPerCssPixel: scale,
        padding,
        origin: { x: -padding, y: -padding },
        localRect: null,
        coordinateSpace: "element-local-before-transform",
      },
      effects: effects(e),
      effectTreatment: {
        opacity: "baked",
        filter: "baked",
        ownClip: "baked",
        mixBlendMode: "recorded",
        backdropFilter: "recorded",
        transform: "recorded",
        ancestors: "recorded",
      },
      ancestors,
      groupReason: reasons.get(e) ?? null,
      media:
        e instanceof HTMLVideoElement
          ? { kind: "video", currentTime: e.currentTime, paused: e.paused }
          : null,
    };
  });
  const manifest: CaptureManifest = {
    schema: "html2layers/2",
    createdAt: new Date().toISOString(),
    source: {
      url: location.href,
      title: document.title,
      domPath: domPath(root),
      viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
      rootViewportRect: rootRect,
      scroll: { x: scrollX, y: scrollY },
    },
    coordinateSystems: {
      dom: "viewport-css-pixels-transformed-aabb",
      relative: "dom-aabb-minus-root-viewport-origin",
      native: "element-border-box-before-own-css-transform",
      texture: "png-pixels-with-local-css-origin",
      order: "dom-preorder-not-guaranteed-paint-order",
    },
    mode,
    engine: "native",
    layers,
    intervention: { method: "state-preserving-original-dom", restored: false, adaptations: [] },
    warnings: [],
  };
  for (const l of layers) {
    if (l.effects.mixBlendMode !== "normal" || l.effects.backdropFilter !== "none")
      manifest.warnings.push({
        code: "BACKDROP_DEPENDENCY_RECORDED",
        layerId: l.id,
        message:
          "The layer's external backdrop dependency is metadata; a detached native image cannot include its original external backdrop.",
      });
    if (l.ancestors.some((a) => clipGroup(a.effects)))
      manifest.warnings.push({
        code: "ANCESTOR_CLIP_RECORDED",
        layerId: l.id,
        message:
          "Ancestor clipping is recorded separately. Select the clipping component to bake its complete native subtree.",
      });
  }
  return { root, elements: selected, manifest };
}
