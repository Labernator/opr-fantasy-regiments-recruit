import type { IOprArmyBookRule, IOprItemGain, IOprWeaponGain, IOprRuleGain } from "./types";

const AP_RULE = "AP";

/** How a rule is written in a weapon name and in the rules text, for example "Deadly(3)". */
export function ruleLabel(rule: IOprRuleGain): string {
  if (rule.rating !== undefined && rule.rating !== null) {
    return `${rule.name}(${rule.rating})`;
  }

  return rule.name;
}

/**
 * The full name of a weapon, with its stats: "Heavy Spear (A3, AP(1), Counter)".
 *
 * The army file usually has this name ready. If it does not, it is built the same way:
 * range, attacks, then AP first and the other rules in alphabetical order.
 */
export function buildLabel(weapon: IOprWeaponGain): string {
  if (weapon.label) {
    return weapon.label;
  }

  const rules = [...(weapon.specialRules ?? [])].toSorted((a, b) => {
    if (a.name === AP_RULE) {
      return -1;
    }

    if (b.name === AP_RULE) {
      return 1;
    }

    return ruleLabel(a).localeCompare(ruleLabel(b));
  });

  const parts: string[] = [];

  if (weapon.range && weapon.range > 0) {
    parts.push(`${weapon.range}"`);
  }

  parts.push(`A${weapon.attacks}`);

  for (const rule of rules) {
    parts.push(ruleLabel(rule));
  }

  return `${weapon.name} (${parts.join(", ")})`;
}

export function generateRuleName(entry: IOprArmyBookRule): string {
  if (!entry.rating) {
    return entry.name;
  }
  if (entry.name === "Tough") {
    return `${entry.name} (+${entry.rating})`;
  }
  if (entry.name === "Armor") {
    return `${entry.name} (${entry.rating}+)`;
  }
  return `${entry.name} (${entry.rating})`;
}

export function generateWeaponSpecialRuleName(entry: IOprArmyBookRule): string {
  if (!entry.rating) {
    return entry.name;
  }
  return `${entry.name}(${entry.rating})`;
}

export function generateWeaponName(entry: IOprWeaponGain): string {
  if (entry.specialRules.length > 0) {
    const specialRules = entry.specialRules.map(generateWeaponSpecialRuleName).join(", ");
    const rng = entry.range ? entry.range + "\", " : "";
    return `${entry.name} (${rng}A${entry.attacks}, ${specialRules})`;
  }
  return `${entry.name} (A${entry.attacks})`;
}

// rating can be null in the OPR data, although the type only says optional
export const getRatingLabel = (rule: { name: string; rating?: number | null; }): string =>
  rule.rating !== null && rule.rating !== undefined ? `${rule.name}(${rule.rating})` : rule.name;

export const getItemLabel = (item: IOprItemGain): string => {
  const content = (item.content ?? []).map(getRatingLabel).join(", ");
  return content ? `${item.name} (${content})` : item.name;
};

/**
 * Normalizes a weapon or item name for comparing it with the targets of a replace section, which use the plural for
 * units of several models ("Replace all Spider Clans" for the item "Spider Clan").
 */
export const normalizeName = (name: string) =>
  name.toLowerCase()
    .trim()
    .split(/\s+/)
    .map((word) => (word.length > 3 && !word.endsWith("ss") ? word.replace(/s$/, "") : word))
    .join(" ");
