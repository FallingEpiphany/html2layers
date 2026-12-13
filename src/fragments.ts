import { box, CaptureError, domPath, type Plan } from "./plan.js";
import type { CaptureOptions, Fragment, FragmentOptions, Rect } from "./types.js";

const ns = "http://www.w3.org/2000/svg";
const textProperties = [
  "font-family",
  "font-size",
  "font-style",
  "font-weight",
  "font-stretch",
  "font-kerning",
  "font-feature-settings",
  "font-variation-settings",
  "font-variant-ligatures",
  "letter-spacing",
  "word-spacing",
  "text-transform",
  "text-decoration",
  "text-decoration-color",
  "text-decoration-thickness",
  "direction",
  "writing-mode",
  "text-rendering",
];
const svgProperties = [
  ...textProperties,
  "color",
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-dasharray",
  "stroke-dashoffset",
  "opacity",
  "paint-order",
  "visibility",
  "clip-path",
  "mask",
  "filter",
  "stop-color",
  "stop-opacity",
  "vector-effect",
];

export function fragmentOptions(options: CaptureOptions): FragmentOptions | null {
  if (!options.fragments) return null;
  const value = options.fragments === true ? {} : options.fragments;
  if (value.text !== undefined && value.text !== false && value.text !== "grapheme")
    throw new CaptureError("INVALID_OPTIONS", "fragments.text must be grapheme or false.");
  const max = value.maxFragments ?? 5000;
  if (!Number.isInteger(max) || max < 1 || max > 100000)
    throw new CaptureError("INVALID_OPTIONS", "maxFragments must be an integer in [1,100000].");
  return { text: "grapheme", svg: true, raster: false, ...value, maxFragments: max };
}

function rect(r: DOMRect): Rect {
  return { x: r.x, y: r.y, width: r.width, height: r.height };
}
function viewportSvg(width: number, height: number): SVGSVGElement {
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("width", String(Math.max(width, 0.001)));
  svg.setAttribute("height", String(Math.max(height, 0.001)));
  svg.setAttribute("viewBox", `0 0 ${Math.max(width, 0.001)} ${Math.max(height, 0.001)}`);
  return svg;
}
function encode(svg: Element): string {
  return (
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(new XMLSerializer().serializeToString(svg))
  );
}
function namespaceSvg(svg: Element, prefix: string): void {
  const nodes = [svg, ...svg.querySelectorAll("*")];
  const ids = new Map<string, string>();
  for (const n of nodes) if (n.id) ids.set(n.id, `${prefix}-${ids.size}`);
  for (const n of nodes) {
    if (n.id) n.id = ids.get(n.id)!;
    for (const attr of Array.from(n.attributes)) {
      if (attr.localName === "id") continue;
      let value = attr.value.replace(/url\(["']?#([^"')]+)["']?\)/g, (whole, id: string) =>
        ids.has(id) ? `url(#${ids.get(id)})` : whole,
      );
      if (attr.localName === "href" && value.startsWith("#") && ids.has(value.slice(1)))
        value = `#${ids.get(value.slice(1))}`;
      if (value !== attr.value) n.setAttributeNS(attr.namespaceURI, attr.name, value);
    }
  }
}
function untransformed(e: Element): boolean {
  for (let n: Element | null = e; n; n = parentOf(n)) {
    const s = getComputedStyle(n);
    // Translation cancels in Range - ownerRect. No ancestor matrix accumulation is needed.
    if (s.transform !== "none") {
      const m = new DOMMatrixReadOnly(s.transform);
      if (
        !m.is2D ||
        Math.max(Math.abs(m.a - 1), Math.abs(m.b), Math.abs(m.c), Math.abs(m.d - 1)) > 1e-7
      )
        return false;
    }
    if (s.translate !== "none" && s.translate.split(/\s+/).length > 2) return false;
    if (s.scale !== "none" && s.scale.split(/\s+/).some((v) => Number(v) !== 1)) return false;
    if (s.rotate !== "none" && !["0deg", "0rad", "0turn", "0grad"].includes(s.rotate)) return false;
    if (s.perspective !== "none" || Number(s.zoom || 1) !== 1) return false;
  }
  return true;
}
function parentOf(e: Element): Element | null {
  const scope = e.getRootNode();
  return e.parentElement ?? (scope instanceof ShadowRoot ? scope.host : null);
}

/** Serialize actual SVG presentation, including definitions outside the selected subtree. */
async function serializeSvg(
  source: SVGSVGElement,
  signal: AbortSignal,
  id: string,
): Promise<string> {
  const svg = source.cloneNode(true) as SVGSVGElement;
  const apply = (from: Element, to: Element, definition = false) => {
    const s = getComputedStyle(from);
    for (const property of svgProperties) {
      // Referenced definitions retain inherited currentColor/fill from their <use> context.
      if (definition && ["fill", "stroke", "color"].includes(property)) continue;
      (to as SVGElement).style.setProperty(property, s.getPropertyValue(property));
    }
    for (const name of to.getAttributeNames()) if (/^on/i.test(name)) to.removeAttribute(name);
  };
  const copy = (from: Element, to: Element, definition = false) => {
    apply(from, to, definition);
    Array.from(from.children).forEach((child, i) => copy(child, to.children[i], definition));
  };
  copy(source, svg);
  svg.querySelectorAll("script").forEach((e) => e.remove());
  if (svg.querySelector("foreignObject"))
    throw new CaptureError(
      "SVG_FOREIGN_OBJECT_UNSUPPORTED",
      "A foreignObject is HTML, not a portable vector fragment.",
    );
  const defs = document.createElementNS(ns, "defs");
  svg.prepend(defs);
  const imported = new Set<string>();
  for (let pass = 0; pass < 128; pass++) {
    let changed = false;
    for (const e of [svg, ...svg.querySelectorAll("*")]) {
      for (const attr of e.attributes) {
        const references = [...attr.value.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map((m) => m[1]);
        if (attr.localName === "href") references.push(attr.value);
        let value = attr.value;
        for (const reference of references) {
          const url = new URL(reference, source.baseURI);
          const documentUrl = new URL(source.ownerDocument.URL);
          const local =
            url.origin === documentUrl.origin &&
            url.pathname === documentUrl.pathname &&
            url.search === documentUrl.search;
          if (!url.hash || !local) {
            if (attr.localName === "href" && e.localName === "image") {
              if (!reference.startsWith("data:")) {
                const response = await fetch(url, { signal });
                if (!response.ok)
                  throw new CaptureError("SVG_RESOURCE_UNREADABLE", `Cannot embed ${url}`);
                const blob = await response.blob();
                const bytes = new Uint8Array(await blob.arrayBuffer());
                let binary = "";
                for (const byte of bytes) binary += String.fromCharCode(byte);
                value = value.replace(reference, `data:${blob.type};base64,${btoa(binary)}`);
              }
            } else if (!reference.startsWith("data:"))
              throw new CaptureError(
                "SVG_RESOURCE_UNREADABLE",
                `External SVG reference is not self-contained: ${reference}`,
              );
            continue;
          }
          const id = decodeURIComponent(url.hash.slice(1));
          value = value.replace(reference, `#${id}`);
          if ([svg, ...svg.querySelectorAll("[id]")].some((n) => n.id === id) || imported.has(id))
            continue;
          const scope = source.getRootNode() as Document | ShadowRoot;
          const original = scope.getElementById(id) ?? source.ownerDocument.getElementById(id);
          if (!original)
            throw new CaptureError("SVG_REFERENCE_MISSING", `SVG definition #${id} is missing.`);
          const clone = original.cloneNode(true) as Element;
          copy(original, clone, true);
          defs.append(clone);
          imported.add(id);
          changed = true;
        }
        if (value !== attr.value) e.setAttributeNS(attr.namespaceURI, attr.name, value);
      }
    }
    if (!changed) {
      svg.querySelectorAll("script").forEach((e) => e.remove());
      const bounds = box(source);
      svg.setAttribute("width", String(bounds.width));
      svg.setAttribute("height", String(bounds.height));
      namespaceSvg(svg, id);
      return encode(svg);
    }
  }
  throw new CaptureError(
    "SVG_REFERENCE_LIMIT",
    "SVG definition references exceed the supported limit.",
  );
}

type Glyph = { text: string; start: number; end: number; rect: Rect; line?: Glyph[] };

function glyphs(node: Text): Glyph[] {
  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const range = document.createRange();
  const result: Glyph[] = [];
  const lines: Glyph[][] = [];
  for (const item of segmenter.segment(node.data)) {
    range.setStart(node, item.index);
    range.setEnd(node, item.index + item.segment.length);
    const bounds = rect(range.getBoundingClientRect());
    const glyph: Glyph = {
      text: item.segment,
      start: item.index,
      end: item.index + item.segment.length,
      rect: bounds,
    };
    result.push(glyph);
    if (bounds.width <= 0 || bounds.height <= 0 || /^[\r\n]+$/.test(item.segment)) continue;
    let line = lines.find(
      (l) =>
        Math.abs(l[0].rect.y - bounds.y) < 0.5 && Math.abs(l[0].rect.height - bounds.height) < 0.5,
    );
    if (!line) {
      line = [];
      lines.push(line);
    }
    line.push(glyph);
    glyph.line = line;
  }
  return result;
}

function textSvg(glyph: Glyph, style: CSSStyleDeclaration, id: string): string {
  const bounds = glyph.rect;
  const line = glyph.line!;
  const lineText = line.map((g) => g.text).join("");
  const min = Math.min(...line.map((g) => g.rect.x));
  const max = Math.max(...line.map((g) => g.rect.x + g.rect.width));
  const svg = viewportSvg(bounds.width, bounds.height);
  const defs = document.createElementNS(ns, "defs");
  const clip = document.createElementNS(ns, "clipPath");
  clip.id = `${id}-clip`;
  const area = document.createElementNS(ns, "rect");
  area.setAttribute("width", String(bounds.width));
  area.setAttribute("height", String(bounds.height));
  clip.append(area);
  defs.append(clip);
  svg.append(defs);
  const text = document.createElementNS(ns, "text");
  const metricsCanvas = document.createElement("canvas");
  const context = metricsCanvas.getContext("2d")!;
  context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const metrics = context.measureText(lineText);
  const baseline =
    (bounds.height + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
  text.setAttribute("x", String((style.direction === "rtl" ? max : min) - bounds.x));
  text.setAttribute("y", String(baseline));
  text.setAttribute("fill", style.color);
  text.setAttribute("clip-path", `url(#${clip.id})`);
  text.setAttribute("xml:space", "preserve");
  for (const property of textProperties)
    text.style.setProperty(property, style.getPropertyValue(property));
  text.style.setProperty("white-space", "pre");
  text.textContent = lineText;
  svg.append(text);
  return encode(svg);
}

export async function collectFragments(
  p: Plan,
  options: CaptureOptions,
  signal: AbortSignal,
): Promise<Record<string, string>> {
  const settings = fragmentOptions(options);
  const assets: Record<string, string> = {};
  if (!settings) return assets;
  const items: Fragment[] = [];
  p.manifest.fragments = {
    schema: "html2layers/fragments/1",
    order: "logical-dom-text-flow-not-visual-order",
    segmentation: "unicode-grapheme",
    items,
  };
  const owners = new Map(p.elements.map((e, i) => [e, p.manifest.layers[i]]));
  const add = (
    e: Element,
    bounds: Rect,
    kind: "text" | "svg",
    text: string | null,
    source: Fragment["source"],
    rendered: boolean,
  ): Fragment => {
    signal.throwIfAborted();
    if (items.length >= settings.maxFragments!)
      throw new CaptureError(
        "TOO_MANY_FRAGMENTS",
        "Increase maxFragments or choose a smaller component.",
      );
    let ancestor: Element | null = e;
    while (ancestor && !owners.has(ancestor)) ancestor = parentOf(ancestor);
    const owner = owners.get(ancestor ?? p.root) ?? p.manifest.layers[0];
    const local = untransformed(e)
      ? {
          ...bounds,
          x: bounds.x - owner.geometry.viewportRect.x,
          y: bounds.y - owner.geometry.viewportRect.y,
        }
      : null;
    if (rendered && !local)
      throw new CaptureError(
        "FRAGMENT_TRANSFORM_UNSUPPORTED",
        "Fragment export currently requires an untransformed context; raw transformed geometry is not a local text/crop coordinate system.",
        { domPath: domPath(e) },
      );
    const order = items.length;
    const id = `fragment-${String(order).padStart(5, "0")}`;
    const fragment: Fragment = {
      id,
      parentId: owner.id,
      order,
      kind,
      text,
      source,
      geometry: {
        viewportRect: bounds,
        relativeRect: {
          ...bounds,
          x: bounds.x - p.manifest.source.rootViewportRect.x,
          y: bounds.y - p.manifest.source.rootViewportRect.y,
        },
        ownerLocalRect: local,
      },
      rendered,
      vector: rendered
        ? {
            file: `fragments/${id}.svg`,
            width: bounds.width,
            height: bounds.height,
            representation: kind === "text" ? "clipped-shaped-line" : "svg",
            fonts: kind === "text" ? "referenced" : "not-applicable",
          }
        : null,
      raster:
        rendered && settings.raster
          ? {
              file: `fragments/${id}.png`,
              width: Math.max(1, Math.ceil(bounds.width * owner.texture.pixelsPerCssPixel)),
              height: Math.max(1, Math.ceil(bounds.height * owner.texture.pixelsPerCssPixel)),
              pixelsPerCssPixel: owner.texture.pixelsPerCssPixel,
              treatment: "native-owner-crop",
            }
          : null,
      animation: {
        targetId: id,
        sequence: order,
        blender: {
          objectId: id,
          visibilityPath: "hide_render",
          viewportPath: "hide_viewport",
          transformPath: "scale",
        },
      },
    };
    items.push(fragment);
    return fragment;
  };
  const visit = async (e: Element): Promise<void> => {
    const style = getComputedStyle(e);
    if (
      style.display === "none" ||
      Number(style.opacity) === 0 ||
      /^(script|style|link|meta|noscript|defs)$/.test(e.localName)
    )
      return;
    const area = box(e);
    if (area.width <= 1 && area.height <= 1 && (style.clipPath !== "none" || style.clip !== "auto"))
      return;
    const visible = style.visibility === "visible";
    if (visible && settings.svg && e instanceof SVGSVGElement) {
      const bounds = box(e);
      if (bounds.width > 0 && bounds.height > 0) {
        const f = add(
          e,
          bounds,
          "svg",
          null,
          { domPath: domPath(e), textNodeIndex: null, start: null, end: null },
          true,
        );
        assets[f.vector!.file] = await serializeSvg(e, signal, f.id);
      }
      return;
    }
    if (e instanceof SVGElement) return;
    if (
      visible &&
      settings.svg &&
      e instanceof HTMLImageElement &&
      /(?:\.svg(?:[?#]|$)|^data:image\/svg\+xml)/i.test(e.currentSrc || e.src)
    ) {
      const response = await fetch(e.currentSrc || e.src, { signal });
      if (!response.ok)
        throw new CaptureError("SVG_RESOURCE_UNREADABLE", "Cannot read the SVG image.");
      const xml = new DOMParser().parseFromString(await response.text(), "image/svg+xml");
      if (xml.querySelector("parsererror") || xml.documentElement.localName !== "svg")
        throw new CaptureError("SVG_INVALID", "The image does not contain valid SVG.");
      if (xml.querySelector("foreignObject"))
        throw new CaptureError(
          "SVG_FOREIGN_OBJECT_UNSUPPORTED",
          "A foreignObject is HTML, not a portable vector fragment.",
        );
      xml.querySelectorAll("script").forEach((n) => n.remove());
      for (const n of [xml.documentElement, ...xml.querySelectorAll("*")])
        for (const a of Array.from(n.attributes))
          if (/^on/i.test(a.name)) n.removeAttribute(a.name);
          else if (a.localName === "href" && !/^(#|data:)/.test(a.value))
            throw new CaptureError(
              "SVG_RESOURCE_UNREADABLE",
              "An SVG image has an external dependency.",
            );
      const f = add(
        e,
        box(e),
        "svg",
        null,
        { domPath: domPath(e), textNodeIndex: null, start: null, end: null },
        true,
      );
      if (!xml.documentElement.hasAttribute("viewBox"))
        xml.documentElement.setAttribute("viewBox", `0 0 ${e.naturalWidth} ${e.naturalHeight}`);
      xml.documentElement.setAttribute("width", String(f.vector!.width));
      xml.documentElement.setAttribute("height", String(f.vector!.height));
      namespaceSvg(xml.documentElement, f.id);
      assets[f.vector!.file] = encode(xml.documentElement);
      return;
    }
    for (const [index, node] of Array.from(e.childNodes).entries()) {
      if (node instanceof Text && visible && settings.text && node.data) {
        if (style.writingMode !== "horizontal-tb")
          throw new CaptureError(
            "FRAGMENT_WRITING_MODE_UNSUPPORTED",
            "Vertical text remains available in whole native layers; per-grapheme SVG export currently requires horizontal text.",
          );
        for (const glyph of glyphs(node)) {
          const rendered = Boolean(glyph.line) && !/^\s+$/.test(glyph.text);
          const f = add(
            e,
            glyph.rect,
            "text",
            glyph.text,
            { domPath: domPath(e), textNodeIndex: index, start: glyph.start, end: glyph.end },
            rendered,
          );
          if (rendered) assets[f.vector!.file] = textSvg(glyph, style, f.id);
        }
      } else if (node instanceof Element) await visit(node);
    }
    if (e.shadowRoot) for (const child of e.shadowRoot.children) await visit(child);
  };
  await visit(p.root);
  if (items.some((f) => f.kind === "text"))
    p.manifest.warnings.push({
      code: "SVG_TEXT_FONT_REFERENCE",
      message:
        "Text SVGs contain clipped shaped lines with font references, not outlined glyph paths. Install the same fonts when consuming them. Whitespace stays in logical flow without assets; ligatures can span grapheme clips.",
    });
  if (settings.raster)
    p.manifest.warnings.push({
      code: "FRAGMENT_NATIVE_OWNER_CROP",
      message:
        "Fragment PNGs are crops of native owner snapshots, not extracted glyph outlines. Owner backgrounds, effects and overlapping content can be present inside each crop.",
    });
  return assets;
}
