import { CharacteristicTypeIds, CostTypeIds, EntryIds } from "../nr/constants";
import type { INrEnhancedUnit, INrEntryLink, INrModifier } from "../nr/types";
import type { IOprUpgradeSection } from "../opr/types";
import { asText, normalize } from "../project/json";
import { generateRuleName } from "../opr/labels";
import { makeId } from "../nr/ids";
import { GameSystemFiles } from "../project/files";

export const collectAuraUpgradeOptions = (unit: INrEnhancedUnit, auraOptions: (IOprUpgradeSection)[]) => {
    const { Upgrades: upgrades } = GameSystemFiles.getLibraryMaps();
    if (auraOptions.length === 0) {
        throw new Error("no auras to collect.");
    }
    const auraSelectionOptions = auraOptions[0].options;
    return auraSelectionOptions.toSorted((a, b) => (a.costs[0].cost || 0) - (b.costs[0].cost || 0)).map((option, idx) => {
        const foundUpgrade = upgrades.get(option.label);
        if (!foundUpgrade) {
            throw new Error(`${unit.name}: aura option "${option.label}" not found in Upgrades.`);
        }
        const spellMap = GameSystemFiles.getSpellsMap();
        const armySpells = spellMap.get(`${asText(unit.army)} Spells`);
        if (!armySpells) {
            throw new Error(`${unit.army} has no spells category`);
        }
        const optionEntry: INrEntryLink = {
            "name": option.label,
            "id": makeId(`unit:${unit.name}:option:${normalize(option.label)}`),
            "hidden": false,
            "targetId": foundUpgrade.id,
            "type": "selectionEntry",
            "sortIndex": idx + 1,
            "costs": [{ "name": "pts", "typeId": CostTypeIds.Pts, "value": option.costs[0].cost || 0 }],
            ...(unit.coreMultiplierId ? {
                "modifiers": [
                    {
                        "field": CostTypeIds.Pts,
                        "type": "multiply",
                        "value": 2,
                        "conditions": [{ "childId": unit.coreMultiplierId, "childName": `${unit.size * 2} ${unit.name}`, "field": "selections", "scope": "parent", "shared": true, "type": "atLeast", "value": 1 }]
                    }
                ]
            } : {})
        };
        if (option.label.includes("Caster(")) {
            optionEntry.infoLinks = [{ "name": armySpells.name, "id": makeId(`unit:${unit.name}:option:${normalize(option.label)}:spellsLink`), "hidden": false, "targetId": armySpells.id, "type": "infoGroup" }];
        }
        return optionEntry;
    });
};
export const generateCommandSection = (unitName: string, unitId: string, section: IOprUpgradeSection[]) => {
    const options = section[0].options;
    const sergeantCost = options.find((option) => option.label === "Sergeant")?.costs.find((costEntry) => costEntry.unitId === unitId)?.cost;
    const bannerCost = options.find((option) => option.label === "Banner")?.costs.find((costEntry) => costEntry.unitId === unitId)?.cost;
    const musicianCost = options.find((option) => option.label === "Musician")?.costs.find((costEntry) => costEntry.unitId === unitId)?.cost;
    return {
        "name": "Command",
        "id": makeId(`unit:${unitName}:command`),
        "hidden": false,
        "sortIndex": 2,
        "constraints": [{ "id": makeId(`unit:${unitName}:command:constraint`), "field": "selections", "scope": "parent", "shared": true, "type": "max", "value": 3 }],
        "entryLinks": [
            {
                "name": "Sergeant",
                "id": makeId(`unit:${unitName}:command:sergeant`),
                "hidden": false,
                "import": true,
                "sortIndex": 1,
                "targetId": EntryIds.Sergeant,
                "type": "selectionEntry",
                "costs": [{ "name": "pts", "typeId": CostTypeIds.Pts, "value": sergeantCost }]
            },
            {
                "name": "Musician",
                "id": makeId(`unit:${unitName}:command:musician`),
                "hidden": false,
                "import": true,
                "sortIndex": 2,
                "targetId": EntryIds.Musician,
                "type": "selectionEntry",
                "costs": [{ "name": "pts", "typeId": CostTypeIds.Pts, "value": musicianCost }]
            },
            {
                "name": "Banner",
                "id": makeId(`unit:${unitName}:command:banner`),
                "hidden": false,
                "import": true,
                "sortIndex": 3,
                "targetId": EntryIds.Banner,
                "type": "selectionEntry",
                "costs": [{ "name": "pts", "typeId": CostTypeIds.Pts, "value": bannerCost }]
            }
        ]
    };
};
export const collectionMountsAndAbilities = (unit: INrEnhancedUnit, mountOptions: (IOprUpgradeSection)[]) => {
    const { Upgrades: upgrades, Mounts: mounts, Weapons: weapons } = GameSystemFiles.getLibraryMaps();
    if (mountOptions.length < 1) {
        return [];
    }
    const mountSelectionOptions = mountOptions[0].options;
    return mountSelectionOptions.toSorted((a, b) => (a.costs[0].cost || 0) - (b.costs[0].cost || 0)).map((option, idx) => {
        // An option can give an upgrade, a mount or a weapon ("Throwing Axes (12\", A3, Assault)").
        const foundUpgrade = upgrades.get(option.label) ?? mounts.get(option.label) ?? weapons.get(option.label);
        if (!foundUpgrade) {
            throw new Error(`${unit.name}: option "${option.label}" not found in Upgrades, Mounts or Weapons.`);
        }
        const optionEntry: INrEntryLink = {
            "name": option.label,
            "id": makeId(`unit:${unit.name}:option:${normalize(option.label)}`),
            "hidden": false,
            "targetId": foundUpgrade.id,
            "type": "selectionEntry",
            "sortIndex": idx + 1,
            "costs": [{ "name": "pts", "typeId": CostTypeIds.Pts, "value": option.costs[0].cost || 0 }],
            ...(unit.coreMultiplierId ? {
                "modifiers": [
                    {
                        "field": CostTypeIds.Pts,
                        "type": "multiply",
                        "value": 2,
                        "conditions": [{ "childId": unit.coreMultiplierId, "childName": `${unit.size * 2} ${unit.name}`, "field": "selections", "scope": "parent", "shared": true, "type": "atLeast", "value": 1 }]
                    }
                ]
            } : {})
        };
        return optionEntry;
    });
};

export const collectSpecialRulesInfoGroup = (unit: INrEnhancedUnit) => {
    const { SpecialRules: specialRules } = GameSystemFiles.getLibraryMaps();
    const foundRules = unit.rules.map((rule) => specialRules.get(generateRuleName(rule))).filter((rule) => rule !== undefined);
    // a rule can come from the unit and from one of its items: list it once
    const mappedRules = [...new Map(foundRules.map((rule) => [rule.id, rule])).values()];
    return [
        {
            "name": "Special Rules",
            "id": makeId(`unit:${unit.name}:specialRules`),
            "hidden": false,
            "infoLinks": mappedRules.map((rule) => (
                {
                    "name": rule.name,
                    "id": makeId(`unit:${unit.name}:rule:${rule.name}`),
                    "hidden": false,
                    "targetId": rule.id,
                    "type": "profile",
                })
            )
        }
    ];
};

export const getMountModifiers = (mountEntries: INrEntryLink[]): INrModifier[] => {

    const modifiers: INrModifier[] = [];
    for (const mount of mountEntries) {
        const mountName = mount.name;

        const tough = mountName.match(/Tough\((\d+)\)/);
        const armor = mountName.match(/Armor\((\d+)\)/);
        if (armor) {
            modifiers.push({
                "field": CharacteristicTypeIds.Def,
                "type": "set",
                "value": `${armor[1]}+`,
                "conditions": [
                    {
                        "childId": mount.targetId,
                        "childName": mountName,
                        "field": "selections",
                        "includeChildSelections": true,
                        "scope": "parent",
                        "shared": true,
                        "type": "atLeast",
                        "value": 1
                    }
                ]
            });
        }
        if (tough) {
            modifiers.push({
                "field": CharacteristicTypeIds.Tough,
                "type": "cumulative-add",
                "value": `${tough[1]}`,
                "conditions": [
                    {
                        "childId": mount.targetId,
                        "childName": mountName,
                        "field": "selections",
                        "includeChildSelections": true,
                        "scope": "parent",
                        "shared": true,
                        "type": "atLeast",
                        "value": 1
                    }
                ]
            });
        }
    }

    return modifiers;
};
/** A link to the spells of the unit's army, for units that are casters themselves (Caster(X) or Caster Group). */
export const collectSpellLinks = (unit: INrEnhancedUnit) => {
    if (!unit.rules.some((rule) => rule.name === "Caster" || rule.name === "Caster Group")) {
        return [];
    }
    const armySpells = GameSystemFiles.getSpellsMap().get(`${asText(unit.army)} Spells`);
    if (!armySpells) {
        throw new Error(`${unit.army} has no spells category`);
    }
    return [{ "name": armySpells.name, "id": makeId(`unit:${unit.name}:spellsLink`), "hidden": false, "targetId": armySpells.id, "type": "infoGroup" }];
};
