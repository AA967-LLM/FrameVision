export interface Vec2 {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Quad = [Vec2, Vec2, Vec2, Vec2];

export type Handedness = "Left" | "Right";

export interface HandFrameState {
  handedness: Handedness;
  present: boolean;
  thumbTip: Vec2 | null;
  indexTip: Vec2 | null;
  isFraming: boolean; // thumb + index extended — this hand is forming a frame corner
}

export interface StylePreset {
  id: string;
  label: string;
  prompt: string;
}
