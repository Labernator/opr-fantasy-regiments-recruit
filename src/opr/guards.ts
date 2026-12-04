import { isRecord } from "../project/json";
import type { IOprArmyBookRule, IOprArmyDoc, IOprItemGain, IOprUpgradeGain, IOprWeaponGain } from "./types";

export function isArmyDoc(value: unknown): value is IOprArmyDoc {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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
