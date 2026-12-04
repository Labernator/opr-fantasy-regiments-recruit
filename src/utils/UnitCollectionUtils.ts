import type { INrEnhancedUnit, INrOptionLink, INrModelModifier } from "../types/nr.types";
import type { IOprUpgradeSection } from "../types/opr.types";
import { asText, generateRuleName, normalize } from "../utils";
import { IdGuard } from "./IdUtilities";
import { GameSystemFiles } from "./FileUtilities";

export const getRatingLabel = (rule: any) => (rule.rating != null ? `${rule.name}(${rule.rating})` : rule.name);
export const getItemLabel = (item: any): string => {
    const content = (item.content ?? []).map(getRatingLabel).join(", ");
    return content ? `${item.name} (${content})` : item.name;
};

export const collectAuraUpgradeOptions = async (unit: INrEnhancedUnit, auraOptions: (IOprUpgradeSection)[]) => {
    const { upgrades } = await GameSystemFiles.getLibraryMaps()
    if (auraOptions.length === 0) {
        throw new Error("no auras to collect.")
    }
    const auraSelectionOptions = auraOptions[0].options;
    return Promise.all(auraSelectionOptions?.sort((a, b) => (a.costs[0].cost || 0) - (b.costs[0].cost || 0)).map(async (option, idx) => {
        const foundUpgrade = upgrades.get(option.label);
        if (!foundUpgrade) {
            throw new Error(`${unit.name}: aura option "${option.label}" not found in Upgrades.`);
        }
        const spellMap = await GameSystemFiles.getSpellsMap();
        const armySpells = spellMap.get(`${asText(unit.army)} Spells`);
        if (!armySpells) {
            throw new Error(`${unit.army} has no spells category`);
        }
        const optionEntry: INrOptionLink = {
            "name": option.label,
            "id": await IdGuard.makeId(`unit:${unit.name}:option:${normalize(option.label)}`),
            "hidden": false,
            "targetId": foundUpgrade.id,
            "type": "selectionEntry",
            "sortIndex": idx + 1,
            "costs": [{ "name": "pts", "typeId": "f61f-dea7-5994-4a92", "value": option.costs[0].cost || 0 }],
            ...(unit.coreMultiplierId ? {
                "modifiers": [
                    {
                        "field": "f61f-dea7-5994-4a92",
                        "type": "multiply",
                        "value": 2,
                        "conditions": [{ "childId": unit.coreMultiplierId, "childName": `${unit.size * 2} ${unit.name}`, "field": "selections", "scope": "parent", "shared": true, "type": "atLeast", "value": 1 }]
                    }
                ]
            } : {})
        }
        if (option.label.includes("Caster(")) {
            optionEntry.infoLinks = [{ "name": armySpells.name, "id": await IdGuard.makeId(`unit:${unit.name}:option:${normalize(option.label)}:spellsLink`), "hidden": false, "targetId": armySpells.id, "type": "infoGroup" }];
        }
        return optionEntry;
    }))
};
export const generateCommandSection = async (unitName: string, unitId: string, section: IOprUpgradeSection[]) => {
    const options = section[0].options;
    const sergeantCost = options.find((option) => option.label === "Sergeant")?.costs.find((costEntry) => costEntry.unitId === unitId)?.cost;
    const bannerCost = options.find((option) => option.label === "Banner")?.costs.find((costEntry) => costEntry.unitId === unitId)?.cost;
    const musicianCost = options.find((option) => option.label === "Musician")?.costs.find((costEntry) => costEntry.unitId === unitId)?.cost;
    return {
        "name": "Command",
        "id": await IdGuard.makeId(`unit:${unitName}:command`),
        "hidden": false,
        "sortIndex": 2,
        "constraints": [{ "id": await IdGuard.makeId(`unit:${unitName}:command:constraint`), "field": "selections", "scope": "parent", "shared": true, "type": "max", "value": 3 }],
        "entryLinks": [
            {
                "name": "Sergeant",
                "id": await IdGuard.makeId(`unit:${unitName}:command:sergeant`),
                "hidden": false,
                "import": true,
                "sortIndex": 1,
                "targetId": "570b-0153-36f4-cc56",
                "type": "selectionEntry",
                "costs": [{ "name": "pts", "typeId": "f61f-dea7-5994-4a92", "value": sergeantCost }]
            },
            {
                "name": "Musician",
                "id": await IdGuard.makeId(`unit:${unitName}:command:musician`),
                "hidden": false,
                "import": true,
                "sortIndex": 2,
                "targetId": "92ce-43a9-4f82-639b",
                "type": "selectionEntry",
                "costs": [{ "name": "pts", "typeId": "f61f-dea7-5994-4a92", "value": musicianCost }]
            },
            {
                "name": "Banner",
                "id": await IdGuard.makeId(`unit:${unitName}:command:banner`),
                "hidden": false,
                "import": true,
                "sortIndex": 3,
                "targetId": "ae85-f5fc-8220-4ce4",
                "type": "selectionEntry",
                "costs": [{ "name": "pts", "typeId": "f61f-dea7-5994-4a92", "value": bannerCost }]
            }
        ]
    };
}
export const collectionMountsAndAbilities = async (unit: INrEnhancedUnit, mountOptions: (IOprUpgradeSection)[]) => {
    const { upgrades, mounts, weapons } = await GameSystemFiles.getLibraryMaps()
    if (mountOptions.length < 1) {
        return [];
    }
    const mountSelectionOptions = mountOptions[0].options;
    return Promise.all(mountSelectionOptions?.sort((a, b) => (a.costs[0].cost || 0) - (b.costs[0].cost || 0)).map(async (option, idx) => {
        // An option can give an upgrade, a mount or a weapon ("Throwing Axes (12\", A3, Assault)").
        const foundUpgrade = upgrades.get(option.label) ?? mounts.get(option.label) ?? weapons.get(option.label);
        if (!foundUpgrade) {
            throw new Error(`${unit.name}: option "${option.label}" not found in Upgrades, Mounts or Weapons.`);
        }
        const optionEntry: INrOptionLink = {
            "name": option.label,
            "id": await IdGuard.makeId(`unit:${unit.name}:option:${normalize(option.label)}`),
            "hidden": false,
            "targetId": foundUpgrade.id,
            "type": "selectionEntry",
            "sortIndex": idx + 1,
            "costs": [{ "name": "pts", "typeId": "f61f-dea7-5994-4a92", "value": option.costs[0].cost || 0 }],
                        ...(unit.coreMultiplierId ? {
                "modifiers": [
                    {
                        "field": "f61f-dea7-5994-4a92",
                        "type": "multiply",
                        "value": 2,
                        "conditions": [{ "childId": unit.coreMultiplierId, "childName": `${unit.size * 2} ${unit.name}`, "field": "selections", "scope": "parent", "shared": true, "type": "atLeast", "value": 1 }]
                    }
                ]
            } : {})
        }
        return optionEntry;
    }))
}

export const collectSpecialRulesInfoGroup = async (unit: INrEnhancedUnit) => {
    const { specialRules } = await GameSystemFiles.getLibraryMaps();
    const mappedRules = unit.rules.map((rule) => specialRules.get(generateRuleName(rule))).filter((rule) => rule !== undefined);
    return [
        {
            "name": "Special Rules",
            "id": await IdGuard.makeId(`unit:${unit.name}:specialRules`),
            "hidden": false,
            "infoLinks": await Promise.all(mappedRules.map(async (rule) => (
                {
                    "name": rule.name,
                    "id": await IdGuard.makeId(`unit:${unit.name}:rule:${rule.name}`),
                    "hidden": false,
                    "targetId": rule.id,
                    "type": "profile",
                })
            ))
        }
    ];
};

export const getMountModifiers = async (mountEntries: INrOptionLink[]): Promise<INrModelModifier[]> => {

    const modifiers: INrModelModifier[] = [];
    for (const mount of mountEntries) {
        const mountName = mount.name;

        const tough = mountName.match(/Tough\((\d+)\)/);
        const armor = mountName.match(/Armor\((\d+)\)/);
        if (armor) {
            modifiers.push({
                "field": "71cd-3fd6-1491-f35f",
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
            })
        }
        if (tough) {
            modifiers.push({
                "field": "f189-96d1-49af-ec67",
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
            })
        }
    }

    return modifiers;
}