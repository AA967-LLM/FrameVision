import { createDecartClient, models } from "@decartai/sdk";
import type { RealTimeClient } from "@decartai/sdk";
import { DECART } from "../config/constants";

export type StyleEngineStatus = "idle" | "connecting" | "live" | "fallback" | "error";

/**
 * Manages the Decart realtime style-transform connection. With a valid API
 * key, streams a live AI-stylized version of the webcam feed back via
 * onRemoteStream (real-time video-to-video, not a per-frame API call — see
 * README for why this changes the compositing approach from the original
 * plan). Without a key, falls back to a basic CSS filter applied directly to
 * a cloned video element, so the app still runs, just without real AI
 * styling — matching how the original finger-frame-effect-lucy repo behaves
 * without a key.
 */
export class StyleEngine {
  status: StyleEngineStatus = "idle";
  private client: ReturnType<typeof createDecartClient> | null = null;
  private realtimeClient: RealTimeClient | null = null;
  private onStatusChange: (status: StyleEngineStatus) => void;

  constructor(onStatusChange: (status: StyleEngineStatus) => void) {
    this.onStatusChange = onStatusChange;
  }

  private setStatus(status: StyleEngineStatus) {
    this.status = status;
    this.onStatusChange(status);
  }

  /**
   * Connects to Decart with the given webcam stream + API key + initial
   * style prompt. Returns the live transformed MediaStream via the callback,
   * or null immediately (synchronously) if no API key was provided, in which
   * case the caller should use the CSS-filter fallback instead.
   */
  async connect(rawStream: MediaStream, apiKey: string, initialPrompt: string, onRemoteStream: (stream: MediaStream) => void): Promise<boolean> {
    if (!apiKey.trim()) {
      this.setStatus("fallback");
      return false;
    }

    this.setStatus("connecting");
    try {
      this.client = createDecartClient({ apiKey });
      const model = models.realtime(DECART.MODEL_NAME);

      this.realtimeClient = await this.client.realtime.connect(rawStream, {
        model,
        onRemoteStream,
        initialState: { prompt: { text: initialPrompt, enhance: true } },
      });

      // IMPORTANT: check the state we're already in right now before
      // attaching the listener below — connect() can resolve after the
      // connection has already reached "connected", in which case that
      // transition's event fired before we could have been listening for
      // it, and we'd otherwise stay stuck showing "connecting" forever even
      // though the real styled stream is already flowing.
      const currentState = this.realtimeClient.getConnectionState();
      console.log("Decart initial connection state:", currentState);
      if (currentState === "connected" || currentState === "generating") this.setStatus("live");
      else if (currentState === "disconnected") this.setStatus("error");

      this.realtimeClient.on("connectionChange", (state) => {
        console.log("Decart connection state changed:", state);
        if (state === "connected" || state === "generating") this.setStatus("live");
        else if (state === "disconnected") this.setStatus("error");
      });
      this.realtimeClient.on("error", (err) => {
        console.error("Decart realtime error:", err);
        this.setStatus("error");
      });

      return true;
    } catch (err) {
      console.error("Failed to connect to Decart:", err);
      this.setStatus("fallback");
      return false;
    }
  }

  async setPrompt(prompt: string) {
    if (!this.realtimeClient?.isConnected()) {
      console.warn("setPrompt called but not connected — ignoring:", prompt);
      return;
    }
    console.log("Setting Decart prompt:", prompt);
    await this.realtimeClient.setPrompt(prompt, { enhance: true });
  }

  disconnect() {
    this.realtimeClient?.disconnect();
    this.realtimeClient = null;
    this.setStatus("idle");
  }
}

/** Basic non-AI placeholder look for when no API key is entered — a stylized-ish color filter, not real style transfer. */
export const FALLBACK_CSS_FILTER = "saturate(1.8) contrast(1.15) hue-rotate(-8deg)";
