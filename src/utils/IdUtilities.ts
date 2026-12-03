import { createHash } from "node:crypto";

/**
 * Generates deterministic ids: the same key always gives the same id, in every run.
 *
 * Only ids handed out in the current run are avoided. Ids already stored in the project
 * files are not treated as taken, because most of them were generated from the same key
 * in an earlier run, and must come out identical again so that ids stay stable.
 */
export class IdGuard {
  private static readonly usedIds = new Set<string>();

  /**
   * Creates an id like "a1b2-c3d4-e5f6-a7b8" from a key.
   *
   * When the same key is used more than once in a run, a counter is added ("key#1",
   * "key#2", ...), so every call still gets a unique id, in a stable order.
   */
  static async makeId(key: string): Promise<string> {
    return this.createId(key);
  }

  private static createId(key: string): string {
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
}
