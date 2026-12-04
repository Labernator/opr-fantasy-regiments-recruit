import { CharacteristicTypeIds, ConstraintTypes, CostTypeIds, EntryIds, ModifierTypes, NrTypes } from "../nr/constants";
import { createProfileLinkEntry, createSelectionEntryLink } from "../nr/entries";
import { makeId } from "../nr/ids";
import type { INrEnhancedUnit, INrEntryLink, INrModifier } from "../nr/types";
import { isRule } from "../opr/guards";
import { generateRuleName } from "../opr/labels";
import type { IOprItemGain, IOprUpgradeOption, IOprUpgradeSection } from "../opr/types";
import { GameSystemFiles } from "../project/files";
import { asText, normalize } from "../project/json";

/** The rules an option gives: its own, and those of the items it gives ("Apprentice Sorcerer": Caster(1)). */
const getGrantedRules = (option: IOprUpgradeOption) => [
    ...option.gains,
    ...option.gains.filter((gain): gain is IOprItemGain => gain.type === "ArmyBookItem").flatMap((item) => item.content)
].filter(isRule);

/**
 * A link to the army's spells for an option that makes the unit a caster: the linked library entry is shared by all
 * armies, so the link is added here. Units that are casters themselves already link the spells.
 */
const optionSpellLinks = (unit: INrEnhancedUnit, option: IOprUpgradeOption) =>
    isCasterUnit(unit) ? [] : collectSpellLinks(unit, getGrantedRules(option), `unit:${unit.key}:option:${normalize(option.label)}:spellsLink`);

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
        const optionEntry: INrEntryLink = {
            "name": option.label,
            "id": makeId(`unit:${unit.key}:option:${normalize(option.label)}`),
            "hidden": false,
            "targetId": foundUpgrade.id,
            "type": NrTypes.SelectionEntry,
            "sortIndex": idx + 1,
            "costs": [{ "name": "pts", "typeId": CostTypeIds.Pts, "value": option.costs[0].cost || 0 }],
            ...(unit.coreMultiplierId ? {
                "modifiers": [
                    {
                        "field": CostTypeIds.Pts,
                        "type": ModifierTypes.Multiply,
                        "value": 2,
                        "conditions": [{ "childId": unit.coreMultiplierId, "childName": `${unit.size * 2} ${unit.name}`, "field": "selections", "scope": "parent", "shared": true, "type": "atLeast", "value": 1 }]
                    }
                ]
            } : {})
        };
        const spellLinks = optionSpellLinks(unit, option);
        if (spellLinks.length > 0) {
            optionEntry.infoLinks = spellLinks;
        }
        return optionEntry;
    });
};
export const generateCommandSection = (unitKey: string, unitId: string, section: IOprUpgradeSection[]) => {
    const options = section[0].options;
    const sergeantCost = options.find((option) => option.label === "Sergeant")?.costs.find((costEntry) => costEntry.unitId === unitId)?.cost;
    const bannerCost = options.find((option) => option.label === "Banner")?.costs.find((costEntry) => costEntry.unitId === unitId)?.cost;
    const musicianCost = options.find((option) => option.label === "Musician")?.costs.find((costEntry) => costEntry.unitId === unitId)?.cost;
    return {
        "name": "Command",
        "id": makeId(`unit:${unitKey}:command`),
        "hidden": false,
        "sortIndex": 2,
        "constraints": [{ "id": makeId(`unit:${unitKey}:command:constraint`), "field": "selections", "scope": "parent", "shared": true, "type": "max", "value": 3 }],
        "entryLinks": [
            createSelectionEntryLink("Sergeant", makeId(`unit:${unitKey}:command:sergeant`), EntryIds.Sergeant, sergeantCost),
            createSelectionEntryLink("Musician", makeId(`unit:${unitKey}:command:musician`), EntryIds.Musician, musicianCost, 2),
            createSelectionEntryLink("Banner", makeId(`unit:${unitKey}:command:banner`), EntryIds.Banner, bannerCost, 3)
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
            "id": makeId(`unit:${unit.key}:option:${normalize(option.label)}`),
            "hidden": false,
            "targetId": foundUpgrade.id,
            "type": "selectionEntry",
            "sortIndex": idx + 1,
            "costs": [{ "name": "pts", "typeId": CostTypeIds.Pts, "value": option.costs[0].cost || 0 }],
            ...(unit.coreMultiplierId ? {
                "modifiers": [
                    {
                        "field": CostTypeIds.Pts,
                        "type": ModifierTypes.Multiply,
                        "value": 2,
                        "conditions": [{ "childId": unit.coreMultiplierId, "childName": `${unit.size * 2} ${unit.name}`, "field": "selections", "scope": "parent", "shared": true, "type": "atLeast", "value": 1 }]
                    }
                ]
            } : {})
        };
        const spellLinks = optionSpellLinks(unit, option);
        if (spellLinks.length > 0) {
            optionEntry.infoLinks = spellLinks;
        }
        return optionEntry;
    });
};

/** The Special Rules of a unit. Rules in hiddenWhen (by rule name) get those modifiers, to hide them while replaced. */
export const collectSpecialRulesInfoGroup = (unit: INrEnhancedUnit, hiddenWhen: Map<string, INrModifier[]> = new Map()) => {
    const { SpecialRules: specialRules } = GameSystemFiles.getLibraryMaps();
    const foundRules = unit.rules.map((rule) => specialRules.get(generateRuleName(rule))).filter((rule) => rule !== undefined);
    // a rule can come from the unit and from one of its items: list it once
    const mappedRules = [...new Map(foundRules.map((rule) => [rule.id, rule])).values()];
    return [
        {
            "name": "Special Rules",
            "id": makeId(`unit:${unit.key}:specialRules`),
            "hidden": false,
            "infoLinks": mappedRules.map((rule) => createProfileLinkEntry(rule.name, makeId(`unit:${unit.key}:rule:${normalize(rule.name)}`), rule.id, hiddenWhen.get(rule.name)))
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
                "type": ModifierTypes.Set,
                "value": `${armor[1]}+`,
                "conditions": [
                    {
                        "childId": mount.targetId,
                        "childName": mountName,
                        "field": "selections",
                        "includeChildSelections": true,
                        "scope": "parent",
                        "shared": true,
                        "type": ConstraintTypes.AtLeast,
                        "value": 1
                    }
                ]
            });
        }
        if (tough) {
            modifiers.push({
                "field": CharacteristicTypeIds.Tough,
                "type": ModifierTypes.CumulativeAdd,
                "value": `${tough[1]}`,
                "conditions": [
                    {
                        "childId": mount.targetId,
                        "childName": mountName,
                        "field": "selections",
                        "includeChildSelections": true,
                        "scope": "parent",
                        "shared": true,
                        "type": ConstraintTypes.AtLeast,
                        "value": 1
                    }
                ]
            });
        }
    }

    return modifiers;
};
/**
 * A link to the spells of the unit's army when the rules make a caster (Caster(X) or Caster Group): for units that are
 * casters themselves, and for options that make them one ("Shaman (Caster(2))"). The link id is built from key.
 */
const isCasterUnit = (unit: INrEnhancedUnit) => unit.rules.some((rule) => rule.name === "Caster" || rule.name === "Caster Group");

export const collectSpellLinks = (unit: INrEnhancedUnit, rules: { name: string; }[] = unit.rules, key = `unit:${unit.key}:spellsLink`, modifiers: INrModifier[] = []) => {
    if (!rules.some((rule) => rule.name === "Caster" || rule.name === "Caster Group")) {
        return [];
    }
    const armySpells = GameSystemFiles.getSpellsMap().get(`${asText(unit.army)} Spells`);
    if (!armySpells) {
        throw new Error(`${unit.army} has no spells category`);
    }
    return [{ "name": armySpells.name, "id": makeId(key), "hidden": false, "targetId": armySpells.id, "type": "infoGroup", ...(modifiers.length > 0 ? { "modifiers": modifiers } : {}) }];
};
