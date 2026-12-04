import { CostTypeIds } from "../nr/constants";
import { isAuraUpgradeOption, isMountUpgradeOption, isCommandGroupUpgradeOption, isCore } from "../opr/unit-checks";
import type { INrEnhancedUnit, INrSelectionEntryGroup } from "../nr/types";
import { makeId } from "../nr/ids";
import { GameSystemFiles } from "../project/files";
import { generateCommandSection, collectAuraUpgradeOptions, collectionMountsAndAbilities, getMountModifiers } from "./unit-options";

/**
 * "Caster Group": the unit has Caster(X), X being its number of models. Each unit size entry links its own
 * Caster(X), so the rule follows the size that is chosen.
 */
const casterGroupLinks = (unit: INrEnhancedUnit, models: number) => {
    if (!unit.rules.some((rule) => rule.name === "Caster Group")) {
        return [];
    }
    const ruleName = `Caster (${models})`;
    const casterRule = GameSystemFiles.getLibraryMaps().SpecialRules.get(ruleName);
    if (!casterRule) {
        throw new Error(`${unit.name}: "${ruleName}" for Caster Group not found in Special_Rules.json.`);
    }
    return [{ "name": ruleName, "id": makeId(`unit:${unit.name}:casterGroup:${models}`), "hidden": false, "targetId": casterRule.id, "type": "profile" }];
};

export const generateSelectionEntryGroups = (unit: INrEnhancedUnit, weaponEntries: INrSelectionEntryGroup[]) => {
    const auraOptions = unit.upgrades.filter((section) => isAuraUpgradeOption(section)).filter((section) => section !== undefined);
    const mountOptions = unit.upgrades.filter((section) => isMountUpgradeOption(section)).filter((section) => section !== undefined);
    const otherOptions = unit.upgrades.filter((section) => !isAuraUpgradeOption(section) && !isMountUpgradeOption(section) && !isCommandGroupUpgradeOption(section)).filter((section) => section !== undefined);
    const commandOptions = unit.upgrades.filter((section) => isCommandGroupUpgradeOption(section)).filter((section) => section !== undefined);
    const mountsAndAbilities = collectionMountsAndAbilities(unit, mountOptions);
    const modifiers = getMountModifiers(mountsAndAbilities);
    return [
        {
            "name": "Unit Size",
            "id": makeId(`unit:${unit.name}:unitSizeSelectionGroup`),
            "hidden": false,
            "sortIndex": 0,
            ...(isCore(unit.size) ? {
                "constraints": [
                    { "id": makeId(`unit:${unit.name}:unitSizeSelectionGroup:constraint:min1`), "field": "selections", "scope": "parent", "shared": true, "type": "min", "value": 1 },
                    { "id": makeId(`unit:${unit.name}:unitSizeSelectionGroup:constraint:max1`), "field": "selections", "scope": "parent", "shared": true, "type": "max", "value": 1 }
                ]
            } : {}),
            "selectionEntries": [
                {
                    "name": `${unit.size} ${unit.name}`,
                    "id": makeId(`unit:${unit.name}:unitSizeSelectionEntry`),
                    "hidden": false,
                    "import": true,
                    "type": "upgrade",
                    ...(!isCore(unit.size) ? {"constraints": [
                        { "id": makeId(`unit:${unit.name}:unitSizeSelectionEntry:constraint:min1`), "field": "selections", "scope": "parent", "shared": true, "type": "min", "value": 1 },
                        { "id": makeId(`unit:${unit.name}:unitSizeSelectionEntry:constraint:max1`), "field": "selections", "scope": "parent", "shared": true, "type": "max", "value": 1 }
                    ]}: {}),
                    "infoLinks": [{ "name": unit.name, "id": makeId(`unit:${unit.name}:profileLink`), "hidden": false, "targetId": unit.profileRefId, "type": "profile", ...(modifiers.length > 0 ? { modifiers } : {}) }, ...casterGroupLinks(unit, unit.size)],
                    "costs": [{ "name": "pts", "typeId": CostTypeIds.Pts, "value": unit.cost }, { "name": "unit", "typeId": CostTypeIds.Unit, "value": 1 }],
                },
                ...( isCore(unit.size) ? [{
                    "name": `${unit.size * 2} ${unit.name}`,
                    "id": unit.coreMultiplierId,
                    "hidden": false,
                    "import": true,
                    "type": "upgrade",
                    ...(!isCore(unit.size) ? {"constraints": [
                        { "id": makeId(`unit:${unit.name}:unitSizeSelectionEntry2:constraint:min1`), "field": "selections", "scope": "parent", "shared": true, "type": "min", "value": 1 },
                        { "id": makeId(`unit:${unit.name}:unitSizeSelectionEntry2:constraint:max1`), "field": "selections", "scope": "parent", "shared": true, "type": "max", "value": 1 }
                    ]}: {}),
                    "infoLinks": [{ "name": unit.name, "id": makeId(`unit:${unit.name}:profileLink2`), "hidden": false, "targetId": unit.profileRefId, "type": "profile", ...(modifiers.length > 0 ? { modifiers } : {}) }, ...casterGroupLinks(unit, unit.size * 2)],
                    "costs": [{ "name": "pts", "typeId": CostTypeIds.Pts, "value": unit.cost * 2}, { "name": "unit", "typeId": CostTypeIds.Unit, "value": 1 }],
        }] : [])
            ]
        },
        ...weaponEntries,
        ...(commandOptions && commandOptions.length > 0 ? [generateCommandSection(unit.name, unit.oprId, commandOptions)] : []),
        ...(auraOptions.length > 0 ? [{
            name: "Auras",
            id: makeId(`unit:${unit.name}:auras`),
            hidden: false,
            sortIndex: 2,
            constraints: [{ id: makeId(`unit:${unit.name}:aura:constraint`), field: "selections", scope: "parent", shared: true, type: "max", value: 1 }],
            entryLinks: collectAuraUpgradeOptions(unit, auraOptions)
        }] : []),
        ...(mountOptions.length > 0 ? [{
            "name": "Abilities & Mounts",
            "id": makeId(`unit:${unit.name}:mounts:abilities`),
            "hidden": false,
            "sortIndex": 3,
            "constraints": [{ "id": makeId(`unit:${unit.name}:mounts:constraint`), "field": "selections", "scope": "parent", "shared": true, "type": "max", "value": 1 }],
            "entryLinks": collectionMountsAndAbilities(unit, mountOptions)
        }] : []),
        ...(otherOptions.length > 0 ? [{
            "name": "Upgrades",
            "id": makeId(`unit:${unit.name}:mounts:abilities`),
            "hidden": false,
            "sortIndex": 4,
            "constraints": [{ "id": makeId(`unit:${unit.name}:upgrades:constraint`), "field": "selections", "scope": "parent", "shared": true, "type": "max", "value": 1 }],
            "entryLinks": collectionMountsAndAbilities(unit, otherOptions)
        }] : []),
    ]
}