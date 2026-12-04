import type { INrProfileLink } from "./types/nr.types";
import { IdGuard } from "./utils/IdUtilities";
import type { IOprArmyBookRule, IOprArmyDoc, IOprItemGain, IOprUpgradeGain, IOprWeaponGain } from "./types/opr.types";

/** Any JSON object, before its shape is known. */
export type IJsonRecord = Record<string, unknown>;

/** True when the value is a plain JSON object (not null and not a list). */
export function isRecord(value: unknown): value is IJsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isArmyDoc(value: unknown): value is IOprArmyDoc {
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

/** True when the value is a weapon of the army file (they all have the type "ArmyBookWeapon"). */
export function isWeapon(value: unknown): value is IOprWeaponGain {
  return isRecord(value) && value.type === "ArmyBookWeapon" && typeof value.name === "string";
}

/** True when the value is a mount of the army file (they all have the type "ArmyBookItem" and a bases property). */
export function isMount(value: unknown): value is IOprItemGain {
  return isRecord(value)
    && value.type === "ArmyBookItem"
    && isRecord(value.bases)
    && typeof value.name === "string";
}
/** True when the value is a non-mount upgrade of the army file (they all have the type "ArmyBookItem" and no bases property). */
export function isNonMountUpgrade(value: unknown): value is IOprItemGain {
  return isRecord(value)
    && value.type === "ArmyBookItem"
    && !isRecord(value.bases)
    && typeof value.name === "string";
}
/** True when the value is a rule of the army file (they all have the type "ArmyBookRule"). */
export function isRule(value: unknown): value is IOprArmyBookRule {
  return isRecord(value)
    && value.type === "ArmyBookRule"
    && typeof value.name === "string";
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

export function extractGains(armyDoc: IOprArmyDoc): IOprUpgradeGain[] {
  const packages = Array.isArray(armyDoc.upgradePackages) ? armyDoc.upgradePackages.filter(isRecord) : [];
  const gains: IOprUpgradeGain[] = [];

  for (const upgradePackage of packages) {
    const sections = Array.isArray(upgradePackage.sections) ? upgradePackage.sections.filter(isRecord) : [];

    for (const section of sections) {
      const options = Array.isArray(section.options) ? section.options.filter(isRecord) : [];

      for (const option of options) {
        gains.push(...(Array.isArray(option.gains) ? option.gains.filter(isRecord) : []));
      }
    }
  }
  return gains;
}

export const createProfileLinkEntry = async (parentName: string, name: string, targetId: string): Promise<INrProfileLink> => ({
    "name": name,
    "id": await IdGuard.makeId(`mount:${normalize(asText(parentName))}:link:${normalize(name)}`),
    "hidden": false,
    "targetId": targetId,
    "type": "profile"
  });