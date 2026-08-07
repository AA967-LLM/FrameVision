// All tunable values live here — nothing hardcoded inline elsewhere.

export const GESTURE = {
  // a finger counts as "extended" if its tip is this many times farther from
  // the wrist than its own middle knuckle (PIP joint)
  EXTENDED_RATIO: 1.15,
  THUMB_EXTENDED_RATIO: 1.1,
  // once framing is active, require the "not framing" signal to hold this
  // long before actually dropping the frame — turning framing ON stays
  // instant, this only smooths out brief single-frame detection dropouts
  // that would otherwise make the live frame flicker in and out.
  FRAMING_DROP_DEBOUNCE_MS: 150,
};

export const FRAME = {
  // frames smaller than this (in screen px, either dimension of the bounding
  // box) are treated as not-yet-a-real-frame and aren't shown
  MIN_FRAME_SIZE_PX: 60,
};

export const DECART = {
  MODEL_NAME: "lucy-restyle-latest" as const,
};
