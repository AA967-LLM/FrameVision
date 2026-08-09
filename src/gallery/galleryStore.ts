import type { SnapshotItem } from "../config/types";

const STORAGE_KEY = "framevision_snapshots_v1";

export class GalleryStore {
  private snapshots: SnapshotItem[] = [];

  constructor() {
    this.load();
  }

  private load() {
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      if (data) {
        this.snapshots = JSON.parse(data);
      }
    } catch {
      this.snapshots = [];
    }
  }

  private save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.snapshots));
    } catch (e) {
      console.warn("Storage limit reached for snapshots", e);
    }
  }

  public getSnapshots(): SnapshotItem[] {
    return [...this.snapshots];
  }

  public addSnapshot(snapshot: Omit<SnapshotItem, "id" | "timestamp">): SnapshotItem {
    const newItem: SnapshotItem = {
      ...snapshot,
      id: "snap_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7),
      timestamp: Date.now(),
    };
    // Keep max 30 snapshots to avoid quota overflow
    this.snapshots.unshift(newItem);
    if (this.snapshots.length > 30) {
      this.snapshots.pop();
    }
    this.save();
    return newItem;
  }

  public deleteSnapshot(id: string) {
    this.snapshots = this.snapshots.filter((s) => s.id !== id);
    this.save();
  }

  public clearAll() {
    this.snapshots = [];
    this.save();
  }
}

export const galleryStore = new GalleryStore();
