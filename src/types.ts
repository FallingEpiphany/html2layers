export type CaptureMode = "independent" | "composite";
export interface LayerSpec {
  selector: string;
  name?: string;
}
export interface CaptureOptions {
  /** Only boundary selection: composite stops at the outermost effect group. */
  mode?: CaptureMode;
  layers?: LayerSpec[];
  scale?: number;
  padding?: number;
  maxLayers?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  onProgress?: (event: {
    phase: "prepare" | "resources" | "attach" | "paint" | "snapshot" | "restore" | "encode";
    layerId?: string;
  }) => void;
}
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface Size {
  width: number;
  height: number;
}
export interface Effects {
  backgroundColor: string;
  backgroundImage: string;
  opacity: number;
  mixBlendMode: string;
  backgroundBlendMode: string;
  filter: string;
  backdropFilter: string;
  clipPath: string;
  maskImage: string;
  overflow: string;
  overflowX: string;
  overflowY: string;
  borderRadius: string;
  boxShadow: string;
  transform: string;
  transformOrigin: string;
  translate: string;
  rotate: string;
  scale: string;
  perspective: string;
  isolation: string;
  position: string;
  zIndex: string;
}
export interface AncestorContext {
  /** Document-relative DOM path. It is provenance, not a replay selector. */
  domPath: string;
  layerId: string | null;
  viewportRect: Rect;
  effects: Effects;
  scroll: { x: number; y: number };
  treatment: "recorded";
}
export interface Layer {
  id: string;
  parentId: string | null;
  order: number;
  name: string;
  domPath: string;
  tag: string;
  text: string | null;
  geometry: {
    /** Before intervention; includes CSS transforms and ancestor transforms. */
    viewportRect: Rect;
    /** Subtract only the original capture root's viewport origin. */
    relativeRect: Rect;
    /** Native image border box before the source element's CSS transform. */
    nativeBorderBox: Size | null;
  };
  texture: {
    file: string;
    width: number | null;
    height: number | null;
    pixelsPerCssPixel: number;
    padding: number;
    /** Local source coordinates, never a fitted viewport position. */
    origin: { x: number; y: number };
    localRect: Rect | null;
    coordinateSpace: "element-local-before-transform";
  };
  effects: Effects;
  effectTreatment: {
    /** Filled after native snapshot extraction; no consumer must apply these twice. */
    opacity: "baked";
    filter: "baked";
    ownClip: "baked";
    mixBlendMode: "recorded";
    backdropFilter: "recorded";
    transform: "recorded";
    ancestors: "recorded";
  };
  ancestors: AncestorContext[];
  groupReason: string | null;
  media: { kind: "video"; currentTime: number; paused: boolean } | null;
}
export interface CaptureManifest {
  schema: "html2layers/2";
  createdAt: string;
  source: {
    url: string;
    title: string;
    domPath: string;
    viewport: Size & { devicePixelRatio: number };
    rootViewportRect: Rect;
    scroll: { x: number; y: number };
  };
  coordinateSystems: {
    dom: "viewport-css-pixels-transformed-aabb";
    relative: "dom-aabb-minus-root-viewport-origin";
    native: "element-border-box-before-own-css-transform";
    texture: "png-pixels-with-local-css-origin";
    order: "dom-preorder-not-guaranteed-paint-order";
  };
  mode: CaptureMode;
  engine: "native";
  layers: Layer[];
  intervention: {
    method: "state-preserving-original-dom";
    restored: boolean;
    adaptations: {
      kind: "width-pin" | "height-pin" | "cors-image" | "transform-reset";
      domPath: string;
      reason: string;
    }[];
  };
  warnings: { code: string; message: string; layerId?: string }[];
}
export interface CaptureResult {
  manifest: CaptureManifest;
  assets: Record<string, string>;
}
export interface ArchiveOptions {
  /** Include the portable Python importer, guide and software license. */
  blender?: boolean;
}
export interface CaptureAndDownloadOptions extends CaptureOptions, ArchiveOptions {
  name?: string;
}
export interface DeliveryReceipt {
  version: string;
  schema: "html2layers/2";
  name: string;
  layerCount: number;
  bytes: number;
  blender: boolean;
  sourceURL: string;
  restored: boolean;
  /** Browser download was requested; filesystem completion belongs to the browser tool. */
  downloadRequested: true;
  warnings: CaptureManifest["warnings"];
}
