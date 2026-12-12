export type CaptureMode = "independent" | "composite";
export interface LayerSpec {
  selector: string;
  name?: string;
}
export interface CaptureOptions {
  mode?: CaptureMode;
  layers?: LayerSpec[];
  scale?: number;
  padding?: number;
  maxLayers?: number;
  freezeMedia?: boolean;
  background?: string;
  timeoutMs?: number;
  /** Crop in CSS pixels, relative to the target border box. */
  crop?: Rect;
  onProgress?: (event: { phase: string; layerId?: string }) => void;
  /** Register sparse transparent text/icon textures against the unsplit native image. */
  alignToReference?: boolean;
}
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface Effects {
  opacity: number;
  mixBlendMode: string;
  backgroundBlendMode: string;
  filter: string;
  backdropFilter: string;
  isolation: string;
  transform: string;
  transformOrigin: string;
  clipPath: string;
  overflow: string;
  borderRadius: string;
  boxShadow: string;
  maskImage: string;
  zIndex: string;
}
export interface Layer {
  id: string;
  name: string;
  parentId: string | null;
  selector: string;
  tag: string;
  text: string | null;
  rect: Rect;
  texture: {
    file: string;
    x: number;
    y: number;
    width: number;
    height: number;
    scale: number;
    padding: number;
  };
  effects: Effects;
  effectTreatment: "metadata" | "baked";
  transformTreatment: "baked";
  order: number;
  groupReason: string | null;
  /** Ancestor clipping is baked into the detached texture, and retained here as provenance. */
  clips: { rect: Rect; borderRadius: string; clipPath: string }[];
  registration?: {
    dx: number;
    dy: number;
    beforeError: number;
    afterError: number;
    samples: number;
  };
  media?: { kind: "video"; currentTime: number; paused: boolean };
}
export interface CaptureManifest {
  schema: "html2layers/1";
  createdAt: string;
  source: {
    url: string;
    title: string;
    selector: string;
    viewport: { width: number; height: number; devicePixelRatio: number };
    scroll: { x: number; y: number };
  };
  mode: CaptureMode;
  engine: "native";
  bounds: Rect;
  background: string;
  scale: number;
  composite: { file: "composite.png"; members: string[]; treatment: "bound-native-render" };
  layers: Layer[];
  warnings: { code: string; message: string; layerId?: string }[];
  verification: {
    reference: "reference.png";
    referenceKind: "native-unsplit-clone";
    reconstructed: "reconstructed.png";
    status: "unverified" | "measured";
    meanAbsoluteError?: number;
    changedPixelRatio?: number;
    maxChannelError?: number;
  };
}
export interface CaptureResult {
  manifest: CaptureManifest;
  /** Data URLs can be saved by an automation transport or downloaded entirely in the browser. */
  assets: Record<string, string>;
}
