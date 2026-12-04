import type { IOprRuleGain, IOprWeaponGain } from "../types/opr.types";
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

  const rules = [...(weapon.specialRules ?? [])].sort((a, b) => {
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