import { createHash } from "node:crypto";
import { readGameSystemFiles } from "./FileUtilities";

/** Generates deterministic ids while avoiding ids already present in project data. */
export class IdGuard {
  private static instancePromise: Promise<IdGuard> | undefined;
  private readonly usedIds = new Set<string>();

  private constructor(projectData: unknown) {
    this.collectIds(projectData);
  }

  /** Loads project data only once, on the first ID request. */
  private static getInstance(): Promise<IdGuard> {
    if (!this.instancePromise) {
      this.instancePromise = readGameSystemFiles().then((projectData) => new IdGuard(projectData));
    }

    return this.instancePromise;
  }

  /**
   * Creates an id like "a1b2-c3d4-e5f6-a7b8" from a key.
   *
   * The same key always gives the same id unless it is already used, in which case a
   * counter is added until a free id is found.
   */
   static async makeId(key: string): Promise<string> {
     const instance = await this.getInstance();
     return instance.createId(key);
   }

  private createId(key: string): string {
    let attempt = 0;

    while (true) {
      const keyWithAttempt = attempt === 0 ? key : `${key}#${attempt}`;
      const id = createHash("sha1")
        .update(keyWithAttempt)
        .digest("hex")
        .slice(0, 16)
        .match(/.{4}/g)!
        .join("-");

      if (!this.usedIds.has(id)) {
        this.usedIds.add(id);
        return id;
      }

      attempt++;
    }
  }

  private collectIds(value: unknown): void {
    if (Array.isArray(value)) {
      for (const item of value) {
        this.collectIds(item);
      }
      return;
    }

    if (value instanceof Map) {
      for (const [key, item] of value) {
        this.collectIds(key);
        this.collectIds(item);
      }
      return;
    }

    if (typeof value !== "object" || value === null) {
      return;
    }

    for (const [key, child] of Object.entries(value)) {
      if (key === "id" && typeof child === "string") {
        this.usedIds.add(child);
      } else {
        this.collectIds(child);
      }
    }
  }
}
