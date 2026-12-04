import { CharacteristicTypeIds, ConstraintTypes, CostTypeIds, ModifierTypes, NrTypes, ProfileTypeIds } from "../nr/constants";
import { createProfileLinkEntry, createUpgradeEntry } from "../nr/entries";
import { makeId } from "../nr/ids";
import type { INrEnhancedUnit, INrModifier } from "../nr/types";
import { isRule, isWeapon } from "../opr/guards";
import { buildLabel, generateRuleName, getItemLabel, getRatingLabel, normalizeName } from "../opr/labels";
import type { IOprItemGain, IOprUpgradeGain, IOprUpgradeOption, IOprUpgradeSection } from "../opr/types";
import { GameSystemFiles } from "../project/files";
import { normalize } from "../project/json";
import { collectSpellLinks } from "./unit-options";
import type { IOptionEntries } from "./unit-weapons";

/** An "Items" profile for an item ("Trample": "Impact(1)"), shown with the unit's profiles. */
export const generateItemProfile = (unitKey: string, item: IOprItemGain, modifiers: INrModifier[] = []) => ({
	"name": item.name,
	"id": makeId(`unit:${unitKey}:itemProfile:${normalize(item.name)}`),
	"hidden": false,
	"typeId": ProfileTypeIds.Items,
	"typeName": "Items",
	"characteristics": [
		{ "name": "Special Rules", "$text": item.content.map(getRatingLabel).join(", "), "typeId": CharacteristicTypeIds.ItemSpecialRules }
	],
	...(modifiers.length > 0 ? { "modifiers": modifiers } : {})
});

/** True when every target of a replace section is one of the unit's items ("Replace Cave Tribe"). */
export const isItemSection = (section: IOprUpgradeSection, itemNames: string[]): boolean =>
	section.targets.length > 0 && section.targets.every((target) => itemNames.some((name) => normalizeName(name) === normalizeName(target)));

/** The names of the items that an item section of the unit can replace: they get no fixed profile or rules on the unit. */
export const getReplaceableItemNames = (replaceSections: IOprUpgradeSection[], items: IOprItemGain[]): string[] => {
	const itemNames = items.map((item) => item.name);
	const targets = replaceSections.filter((section) => isItemSection(section, itemNames)).flatMap((section) => section.targets.map(normalizeName));
	return itemNames.filter((name) => targets.includes(normalizeName(name)));
};

/**
 * Hides an item of the unit (its profile, and the links to its rules) while an option is chosen that replaces it
 * together with weapons ("Replace all Lances and Tramples"): one modifier per entry of such an option. The weapon
 * part of these sections is a weapon group, whose entries are in optionEntries. Options that replace the item of
 * only one model ("Replace one Lance and Trample") leave it: the other models still have it.
 */
export const itemRemovalModifiers = (unit: INrEnhancedUnit, items: IOprItemGain[], optionEntries: IOptionEntries): Map<string, INrModifier[]> => {
	const itemNames = items.map((item) => item.name);
	const removals = new Map<string, INrModifier[]>();
	const mixedSections = unit.replaceOptions.filter((section) => !isItemSection(section, itemNames) && !(section.affects?.type === "exactly" && section.affects.value === 1));
	for (const section of mixedSections) {
		const replacedItems = itemNames.filter((name) => section.targets.some((target) => normalizeName(target) === normalizeName(name)));
		if (replacedItems.length === 0) {
			continue;
		}
		const modifiers = section.options.flatMap((option) => {
			const entries = optionEntries.get(option.uid);
			if (!entries) {
				throw new Error(`${unit.name}: no weapon entry found for "${option.label}", which replaces ${replacedItems.join(", ")}.`);
			}
			return entries.map((entry): INrModifier => ({
				"field": "hidden",
				"type": ModifierTypes.Set,
				"value": true,
				"conditions": [{ "childId": entry.id, "childName": entry.name, "field": "selections", "includeChildSelections": true, "scope": "parent", "shared": true, "type": ConstraintTypes.AtLeast, "value": 1 }]
			}));
		});
		for (const name of replacedItems) {
			removals.set(name, [...(removals.get(name) ?? []), ...modifiers]);
		}
	}
	return removals;
};

/**
 * An entry for what a choice gives: items get an "Items" profile and links to their rules, weapons (on their own or
 * carried by an item, like the bites of a mount) are linked from Weapons.json and always taken along.
 */
const createGainsEntry = (unit: INrEnhancedUnit, key: string, name: string, gains: IOprUpgradeGain[], cost: number) => {
	const { SpecialRules, Weapons } = GameSystemFiles.getLibraryMaps();
	const items = gains.filter((gain): gain is IOprItemGain => gain.type === "ArmyBookItem");
	const content = [...gains.filter((gain) => gain.type !== "ArmyBookItem"), ...items.flatMap((item) => item.content)];

	const infoLinks = content.filter(isRule).map((rule) => {
		const ruleName = generateRuleName(rule);
		const foundRule = SpecialRules.get(ruleName);
		if (!foundRule) {
			throw new Error(`${unit.name}: rule "${ruleName}" of "${name}" not found in Special_Rules.json.`);
		}
		return createProfileLinkEntry(ruleName, makeId(`${key}:rule:${normalize(ruleName)}`), foundRule.id);
	});
	// an option that makes the unit a caster ("Shaman (Caster(2))") also links the army's spells
	infoLinks.push(...collectSpellLinks(unit, content.filter(isRule), `${key}:spellsLink`));
	const entryLinks = content.filter(isWeapon).map((weapon) => {
		const label = weapon.label || buildLabel(weapon);
		const foundWeapon = Weapons.get(label);
		if (!foundWeapon) {
			throw new Error(`${unit.name}: weapon "${label}" of "${name}" not found in Weapons.json.`);
		}
		return {
			"name": label,
			"id": makeId(`${key}:weapon:${normalize(label)}`),
			"hidden": false,
			"import": true,
			"targetId": foundWeapon.id,
			"type": NrTypes.SelectionEntry,
			"constraints": [
				{ "id": makeId(`${key}:weapon:${normalize(label)}:min`), "field": "selections", "scope": "parent", "shared": true, "type": ConstraintTypes.Min, "value": 1 },
				{ "id": makeId(`${key}:weapon:${normalize(label)}:max`), "field": "selections", "scope": "parent", "shared": true, "type": ConstraintTypes.Max, "value": 1 }
			]
		};
	});
	const costMultipier = unit.coreMultiplierId ? {
		"field": CostTypeIds.Pts,
		"type": ModifierTypes.Multiply,
		"value": 2,
		"conditions": [{ "childId": unit.coreMultiplierId, "childName": `${unit.size * 2} ${unit.name}`, "field": "selections", "scope": "parent", "shared": true, "type": ConstraintTypes.AtLeast, "value": 1 }]
	} : undefined;
	return createUpgradeEntry({
		name,
		id: makeId(key),
		profiles: items.map((item) => generateItemProfile(unit.key, item)),
		infoLinks,
		entryLinks,
		cost,
		modifiers: costMultipier ? [costMultipier] : undefined
	});
};

const getOptionCost = (unit: INrEnhancedUnit, option: IOprUpgradeOption): number =>
	option.costs.find((cost) => cost.unitId === unit.oprId)?.cost ?? option.costs[0]?.cost ?? 0;

/**
 * Creates an "Items" group for every replace section whose targets are only items ("Replace Cave Tribe"): the item
 * the unit comes with is chosen by default, the options of the section replace it.
 */
export const createItemGroups = (unit: INrEnhancedUnit, items: IOprItemGain[]) => {
	const itemNames = items.map((item) => item.name);
	return unit.replaceOptions.filter((section) => isItemSection(section, itemNames)).map((section) => {
		const groupKey = `unit:${unit.key}:items:${section.targets.map(normalize).join("+")}`;
		const targetItems = section.targets.map((target) => items.find((item) => normalizeName(item.name) === normalizeName(target))).filter((item) => item !== undefined);
		const defaultEntry = createGainsEntry(unit, `${groupKey}:default`, targetItems.map(getItemLabel).join(", "), targetItems, 0);
		const optionEntries = section.options.map((option) =>
			createGainsEntry(unit, `${groupKey}:option:${normalize(option.label)}`, option.label, option.gains, getOptionCost(unit, option)));
		return {
			"name": "Items",
			"id": makeId(groupKey),
			"hidden": false,
			"sortIndex": 2,
			"defaultSelectionEntryId": defaultEntry.id,
			"constraints": [
				{ "id": makeId(`${groupKey}:constraint:min`), "field": "selections", "scope": "parent", "shared": true, "type": ConstraintTypes.Min, "value": 1 },
				{ "id": makeId(`${groupKey}:constraint:max`), "field": "selections", "scope": "parent", "shared": true, "type": ConstraintTypes.Max, "value": 1 }
			],
			"selectionEntries": [defaultEntry, ...optionEntries]
		};
	});
};
