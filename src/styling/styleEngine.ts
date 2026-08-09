import { createDecartClient, models } from "@decartai/sdk";
import type { RealTimeClient } from "@decartai/sdk";
import { DECART } from "../config/constants";

export type StyleEngineStatus = "idle" | "connecting" | "live" | "fallback" | "error";

/** Helper to extract model resolution & frameRate specifications from SDK */
export function getDecartModelConstraints() {
  try {
    const model = models.realtime(DECART.MODEL_NAME);
    return {
      fps: (model as unknown as { fps?: number }).fps || 30,
      width: (model as unknown as { width?: number }).width || 1280,
      height: (model as unknown as { height?: number }).height || 720,
    };
  } catch {
    return { fps: 30, width: 1280, height: 720 };
  }
}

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

  async connect(
    rawStream: MediaStream,
    apiKey: string,
    initialPrompt: string,
    onRemoteStream: (stream: MediaStream) => void,
    initialImage?: string
  ): Promise<boolean> {
    if (!apiKey.trim()) {
      this.setStatus("fallback");
      return false;
    }

    this.setStatus("connecting");
    try {
      this.client = createDecartClient({ apiKey });
      const model = models.realtime(DECART.MODEL_NAME);

      // Pass initialState so first frame is already transformed (prevents raw camera feed flash)
      this.realtimeClient = await this.client.realtime.connect(rawStream, {
        model,
        mirror: "auto",
        initialState: {
          prompt: { text: initialPrompt, enhance: true },
          image: initialImage || undefined,
        },
        onRemoteStream: (stream: MediaStream) => {
          onRemoteStream(stream);
          this.setStatus("live");
        },
      });

      this.setStatus("live");

      this.realtimeClient.on("connectionChange", (state: string) => {
        if (state === "connected" || state === "generating") this.setStatus("live");
        else if (state === "disconnected") this.setStatus("error");
      });

      this.realtimeClient.on("error", (err: unknown) => {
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

  /**
   * set() replaces full state atomically (prompt + reference image)
   */
  async setPrompt(prompt: string, referenceImage?: string | null) {
    if (!this.realtimeClient) {
      return;
    }
    console.log("Updating Decart state:", prompt, referenceImage);
    try {
      if (referenceImage !== undefined) {
        await this.realtimeClient.set({
          prompt,
          enhance: true,
          image: referenceImage,
        });
      } else {
        await this.realtimeClient.set({ prompt, enhance: true });
      }
    } catch {
      await this.realtimeClient.setPrompt(prompt);
    }
  }

  disconnect() {
    try {
      this.realtimeClient?.disconnect();
    } catch {
      // ignore
    }
    this.realtimeClient = null;
    this.setStatus("idle");
  }
}
