import { isAuraUpgadeOption, isMountUpgadeOption, isCommandGroupUpgradeOption, isCore } from "../checks/checks";
import type { IEnhancedUnit, INrSelectionEntryGroup } from "../types/nr.types";
import { GameSystemFiles } from "../utils/FileUtilities";
import { IdGuard } from "../utils/IdUtilities"
import { generateCommandSection, collectAuraUpgradeOptions, collectionMountsAndAbilities, collectItems, getMountModifiers } from "../utils/UnitCollectionUtils";

export const generateSelectionEntryGroups = async (unit: IEnhancedUnit, weaponEntries: INrSelectionEntryGroup[]) => {
    const {upgrades} = await GameSystemFiles.getLibraryMaps();
    const auraOptions = unit.upgrades.filter((section) => isAuraUpgadeOption(section)).filter((section) => section !== undefined);
    const mountOptions = unit.upgrades.filter((section) => isMountUpgadeOption(section)).filter((section) => section !== undefined);
    const otherOptions = unit.upgrades.filter((section) => !isAuraUpgadeOption(section) && !isMountUpgadeOption(section) && !isCommandGroupUpgradeOption(section)).filter((section) => section !== undefined);
    const commandOptions = unit.upgrades.filter((section) => isCommandGroupUpgradeOption(section)).filter((section) => section !== undefined);
    // const itemOptions = await collectItems(unit.name, unit.items, upgrades);
    const mountsAndAbilities = await collectionMountsAndAbilities(unit, mountOptions);
    const modifiers = await getMountModifiers(mountsAndAbilities);
    return [
        {
            "name": "Unit Size",
            "id": await IdGuard.makeId(`unit:${unit.name}:unitSizeSelectionGroup`),
            "hidden": false,
            "sortIndex": 0,
            ...(isCore(unit.size) ? {
                "constraints": [
                    { "id": await IdGuard.makeId(`unit:${unit.name}:unitSizeSelectionGroup:constraint:min1`), "field": "selections", "scope": "parent", "shared": true, "type": "min", "value": 1 },
                    { "id": await IdGuard.makeId(`unit:${unit.name}:unitSizeSelectionGroup:constraint:max1`), "field": "selections", "scope": "parent", "shared": true, "type": "max", "value": 1 }
                ]
            } : {}),
            "selectionEntries": [
                {
                    "name": `${unit.size} ${unit.name}`,
                    "id": await IdGuard.makeId(`unit:${unit.name}:unitSizeSelectionEntry`),
                    "hidden": false,
                    "import": true,
                    "type": "upgrade",
                    ...(!isCore(unit.size) ? {"constraints": [
                        { "id": await IdGuard.makeId(`unit:${unit.name}:unitSizeSelectionEntry:constraint:min1`), "field": "selections", "scope": "parent", "shared": true, "type": "min", "value": 1 },
                        { "id": await IdGuard.makeId(`unit:${unit.name}:unitSizeSelectionEntry:constraint:max1`), "field": "selections", "scope": "parent", "shared": true, "type": "max", "value": 1 }
                    ]}: {}),
                    "infoLinks": [{ "name": unit.name, "id": await IdGuard.makeId(`unit:${unit.name}:profileLink`), "hidden": false, "targetId": unit.profileRefId, "type": "profile", ...(modifiers.length > 0 ? { modifiers } : {}) }],
                    "costs": [{ "name": "pts", "typeId": "f61f-dea7-5994-4a92", "value": unit.cost }, { "name": "unit", "typeId": "ad3a-b975-a0ff-de12", "value": 1 }],
                },
                ...( isCore(unit.size) ? [{
                    "name": `${unit.size * 2} ${unit.name}`,
                    "id": unit.coreMultiplierId,
                    "hidden": false,
                    "import": true,
                    "type": "upgrade",
                    ...(!isCore(unit.size) ? {"constraints": [
                        { "id": await IdGuard.makeId(`unit:${unit.name}:unitSizeSelectionEntry2:constraint:min1`), "field": "selections", "scope": "parent", "shared": true, "type": "min", "value": 1 },
                        { "id": await IdGuard.makeId(`unit:${unit.name}:unitSizeSelectionEntry2:constraint:max1`), "field": "selections", "scope": "parent", "shared": true, "type": "max", "value": 1 }
                    ]}: {}),
                    "infoLinks": [{ "name": unit.name, "id": await IdGuard.makeId(`unit:${unit.name}:profileLink2`), "hidden": false, "targetId": unit.profileRefId, "type": "profile", ...(modifiers.length > 0 ? { modifiers } : {}) }],
                    "costs": [{ "name": "pts", "typeId": "f61f-dea7-5994-4a92", "value": unit.cost * 2}, { "name": "unit", "typeId": "ad3a-b975-a0ff-de12", "value": 1 }],
        }] : [])
            ]
        },
        ...weaponEntries,
        ...(commandOptions && commandOptions.length > 0 ? [await generateCommandSection(unit.name, unit.oprId, commandOptions)] : []),
        ...(auraOptions.length > 0 ? [{
            name: "Auras",
            id: await IdGuard.makeId(`unit:${unit.name}:auras`),
            hidden: false,
            sortIndex: 2,
            constraints: [{ id: await IdGuard.makeId(`unit:${unit.name}:aura:constraint`), field: "selections", scope: "parent", shared: true, type: "max", value: 1 }],
            entryLinks: await collectAuraUpgradeOptions(unit, auraOptions)
        }] : []),
        ...(mountOptions.length > 0 ? [{
            "name": "Abilities & Mounts",
            "id": await IdGuard.makeId(`unit:${unit.name}:mounts:abilities`),
            "hidden": false,
            "sortIndex": 3,
            "constraints": [{ "id": await IdGuard.makeId(`unit:${unit.name}:mounts:constraint`), "field": "selections", "scope": "parent", "shared": true, "type": "max", "value": 1 }],
            "entryLinks": await collectionMountsAndAbilities(unit, mountOptions)
        }] : []),
        ...(otherOptions.length > 0 ? [{
            "name": "Upgrades",
            "id": await IdGuard.makeId(`unit:${unit.name}:mounts:abilities`),
            "hidden": false,
            "sortIndex": 4,
            "constraints": [{ "id": await IdGuard.makeId(`unit:${unit.name}:upgrades:constraint`), "field": "selections", "scope": "parent", "shared": true, "type": "max", "value": 1 }],
            "entryLinks": await collectionMountsAndAbilities(unit, otherOptions)
        }] : []),
    ]
}