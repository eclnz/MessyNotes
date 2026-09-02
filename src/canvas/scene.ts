import RBush from "rbush";
import type { Item } from "../core/model";
import { type Box, layoutItem } from "./layout";

interface Entry {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  id: string;
}

/** SPEC 12.3 — rbush for hit-testing: small, MIT, exactly this job. */
export class Scene {
  boxes = new Map<string, Box>();
  private tree = new RBush<Entry>();

  rebuild(ctx: CanvasRenderingContext2D, items: Iterable<Item>): void {
    this.boxes.clear();
    const entries: Entry[] = [];
    for (const item of items) {
      const box = layoutItem(ctx, item);
      this.boxes.set(item.id, box);
      entries.push({
        minX: box.x,
        minY: box.y,
        maxX: box.x + box.w,
        maxY: box.y + box.h,
        id: item.id,
      });
    }
    this.tree.clear();
    this.tree.load(entries);
  }

  hit(wx: number, wy: number): string | null {
    const found = this.tree.search({ minX: wx, minY: wy, maxX: wx, maxY: wy });
    return found.length > 0 ? (found[found.length - 1]?.id ?? null) : null;
  }
}
