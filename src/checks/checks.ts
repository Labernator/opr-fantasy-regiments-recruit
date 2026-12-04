import type { IOprUnit, IOprUpgradeSection } from "../types/opr.types"

export const isAuraUpgadeOption = (upgradeSection: IOprUpgradeSection | undefined) => {
    return upgradeSection && upgradeSection.options.some((option) => option.label.includes("Aura"))
}

export const isMountUpgadeOption = (upgradeSection: IOprUpgradeSection | undefined) => {
    return upgradeSection && upgradeSection.options.some((option) => option.gains.find((gain) => gain.bases !== null && gain.bases !== undefined));
}

export const isCommandGroupUpgradeOption = (upgradeSection: IOprUpgradeSection | undefined) => {
    return upgradeSection && upgradeSection.options.every((option) => option.label==="Sergeant" || option.label === "Banner" || option.label === "Musician");
}

export const isHero = (unit: Pick<IOprUnit, "rules">) => !!unit.rules.find((rule) => rule.label === "Hero");
export const isArtillery = (unit: IOprUnit) => !!unit.rules.find((rule) => rule.label === "Artillery");
export const isCore = (size: number) => size > 1;
export const isLight = (unit: IOprUnit) => !isHero(unit) && !isArtillery(unit) && !isCore(unit.size) && (unit.rules.find((rule) => rule.name === "Tough")?.rating || 100) < 7;
export const isHeavy = (unit: IOprUnit) => !isHero(unit) && !isArtillery(unit) && !isCore(unit.size) && (unit.rules.find((rule) => rule.name === "Tough")?.rating || 0) > 6;

export const UnitCategory = {
    "Heroes": {displayName: "Heroes", id: "f2ae-b443-c942-7f64"},
    "Artillery": {displayName: "Artillery", id: "5332-8d00-ce6c-e97f"},
    "Core": {displayName: "Core Units", id: "8fa9-66b7-8347-6a5f"},
    "Light": { displayName: "Light Vehicles / Small Monsters", id: "a368-e6d7-5986-0bde"},
    "Heavy": { displayName: "Vehicles / Monsters", id: "a395-b6d2-a116-4cdb"}
}

export const getUnitCategory = (unit: IOprUnit) => {
    switch (true) {
        case isHero(unit):
            return UnitCategory.Heroes;
        case isArtillery(unit):
            return UnitCategory.Artillery;
        case isCore(unit.size):
            return UnitCategory.Core;
        case isLight(unit):
            return UnitCategory.Light;
        case isHeavy(unit):
            return UnitCategory.Heavy;
        default:
            throw new Error("Unknown unit category");
    }
}