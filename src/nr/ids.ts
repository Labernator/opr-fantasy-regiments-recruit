import { createHash } from "node:crypto";

/** Ids handed out in this run. Module scope: shared by every importer, empty at the start of each script run. */
const usedIds = new Set<string>();

/**
 * Creates a deterministic id like "a1b2-c3d4-e5f6-a7b8" from a key: the same key gives the same id in every run.
 *
 * When the same key is used more than once in a run, a counter is added ("key#1", "key#2", ...), so every call
 * still gets a unique id, in a stable order. Clashes with ids in other books are caught by writeBook.
 */
export function makeId(key: string): string {
  let attempt = 0;

  while (true) {
    const keyWithAttempt = attempt === 0 ? key : `${key}#${attempt}`;
    const id = createHash("sha1")
      .update(keyWithAttempt)
      .digest("hex")
      .slice(0, 16)
      .match(/.{4}/g)!
      .join("-");

    if (!usedIds.has(id)) {
      usedIds.add(id);
      return id;
    }

    attempt++;
  }
}
