export type Vec2 = { x: number; y: number };
export type Quad = [Vec2, Vec2, Vec2, Vec2];
export type Rect = { x: number; y: number; w: number; h: number };
export type Handedness = "Left" | "Right";

export interface HandFrameState {
  handedness: Handedness;
  present: boolean;
  thumbTip: Vec2 | null;
  indexTip: Vec2 | null;
  isFraming: boolean;
}

export type FallbackFilterType =
  | "normal"
  | "ghibli"
  | "anime"
  | "sketch"
  | "watercolor"
  | "cyberpunk"
  | "oil-painting"
  | "pop-art"
  | "noir"
  | "pixel-art"
  | "claymation"
  | "synthwave"
  | "matrix";

export interface StylePreset {
  id: string;
  label: string;
  icon: string; // SVG icon or emoji
  prompt: string;
  fallbackType: FallbackFilterType;
  description: string;
  category: "Popular" | "Artistic" | "Retro" | "Sci-Fi";
}

export interface SnapshotItem {
  id: string;
  timestamp: number;
  dataUrl: string;
  styleId: string;
  styleLabel: string;
  prompt: string;
  isFramedOnly: boolean;
}

export interface FilterAdjustments {
  brightness: number; // 0.5 - 1.5
  contrast: number;   // 0.5 - 2.0
  saturation: number; // 0.0 - 2.5
  edgeStrength: number; // 0.0 - 2.0
}
