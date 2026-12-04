

/** Any JSON object, before its shape is known. */
export type IJsonRecord = Record<string, unknown>;

/** True when the value is a plain JSON object (not null and not a list). */
export function isRecord(value: unknown): value is IJsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Returns the value when it is a text, otherwise the fallback. */
export function asText(value: unknown, fallback = ""): string {
  if (typeof value === "string") {
    return value;
  }

  return fallback;
}

/** Makes names comparable: removes extra spaces and ignores upper and lower case. */
export function normalize(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}
