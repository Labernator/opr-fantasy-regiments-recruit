import path from "path";
import { collectSpecialRulesInfoGroup, collectSpellLinks } from "../convert/unit-options";
import { createItemGroups, generateItemProfile, getReplaceableItemNames, itemRemovalModifiers } from "../convert/unit-items";
import { generateSelectionEntryGroups } from "../convert/unit-upgrades";
import type { IOptionEntries } from "../convert/unit-weapons";
import { createFixedWeaponLinks, createWeaponEntries, formatWeaponOptions } from "../convert/unit-weapons";
import { CategoryIds, CharacteristicTypeIds, ProfileTypeIds } from "../nr/constants";
import { makeId } from "../nr/ids";
import type { INrEnhancedUnit, INrModifier, INrSelectionEntryGroup, INrUnitStats } from "../nr/types";
import { isRule } from "../opr/guards";
import { generateRuleName, getItemLabel } from "../opr/labels";
import type { IOprArmyDoc } from "../opr/types";
import { getUnitCategory, isCore } from "../opr/unit-checks";
import { Armies } from "../project/config";
import { GameSystemFiles, writeBooks } from "../project/files";
import type { IJsonRecord } from "../project/json";
import { asText, isRecord, normalize } from "../project/json";

const generateUnitSharedProfile = (name: string, refId: string, stats: INrUnitStats) => {
	return {
		"name": name,
		"id": refId,
		"hidden": false,
		"typeId": ProfileTypeIds.Model,
		"typeName": "Model",
		"characteristics": [
			{ "name": "Qua", "$text": `${stats.qua}+`, "typeId": CharacteristicTypeIds.Qua },
			{ "name": "Def", "$text": `${stats.def}+`, "typeId": CharacteristicTypeIds.Def },
			{ "name": "Tough", "$text": `${stats.tough}`, "typeId": CharacteristicTypeIds.Tough }
		]
	};
};

function collectUnits(armyDoc: IOprArmyDoc, newRecruitArmyDoc: IJsonRecord): void {
	const gamesSystem = GameSystemFiles.getGameSystem();

	const armyFactionCategory = gamesSystem.gameSystem.categoryEntries.find((entry) => entry.name === `Faction: ${armyDoc.name}`);
	if (!armyFactionCategory) {
		throw new Error(`${armyDoc.name} has no faction category`);
	}
	const units = armyDoc.units;
	const sharedProfiles = [];
	const sharedSelectionEntries = [];
	const entryLinks = [];
	for (const unit of units) {
		const replaceSections = unit.upgrades.map((upg) => armyDoc.upgradePackages.find((upg2) => upg2.uid === upg)).flatMap((group) => group?.sections.filter((section) => section.variant === "replace")).filter((group) => group !== undefined);
		// items that can be replaced get their profile and rules from the entry chosen in their "Items" group
		const replaceableItems = new Set(getReplaceableItemNames(replaceSections, unit.items));
		const fixedItems = unit.items.filter((item) => !replaceableItems.has(item.name));
		// unit names repeat between armies ("Champion"), so the ids of a unit are made from army and name
		const unitKey = `${armyDoc.name}:${unit.name}`;
		const unitInfo: INrEnhancedUnit = {
			name: unit.name,
			key: unitKey,
			cost: unit.cost,
			size: unit.size,
			oprId: unit.id,
			items: unit.items.map((item) => {
				const { Items } = GameSystemFiles.getLibraryMaps();
				const itemLabel = getItemLabel(item);
				const libraryItem = Items.get(itemLabel);
				if (!libraryItem) {
					throw new Error(`Item with label ${itemLabel} not found.`);
				}
				return libraryItem;
			}),
			category: getUnitCategory(unit),
			upgrades: unit.upgrades.map((upg) => armyDoc.upgradePackages.find((upg2) => upg2.uid === upg)).flatMap((group) => group?.sections.filter((section) => section.variant === "upgrade")).filter((group) => group !== undefined),
			replaceOptions: replaceSections,
			weapons: unit.weapons,
			// The rules of the unit's default items are listed with the unit's own rules, so they show up in printouts.
			rules: [...unit.rules, ...fixedItems.flatMap((item) => item.content.filter(isRule))],
			stats: {
				def: unit.defense,
				qua: unit.quality,
				tough: unit.rules.find((rule) => rule.name === "Tough")?.rating || 1
			},
			refId: makeId(`unit:${unitKey}:unitReferenceId`),
			coreMultiplierId: isCore(unit.size) ? makeId(`unit:${unitKey}:unitSizeSelectionEntry:size2`) : undefined,
			profileRefId: makeId(`unit:${unitKey}:unitProfileId`),
			army: armyDoc.name
		};
		let weaponEntries: INrSelectionEntryGroup[];
		const something = formatWeaponOptions(unitInfo);
		const optionEntries: IOptionEntries = new Map();
		weaponEntries = createWeaponEntries(unitInfo, something, sharedSelectionEntries, optionEntries);
		// items replaced together with weapons ("Replace all Lances and Tramples") are hidden while such an option is chosen
		const itemRemovals = itemRemovalModifiers(unitInfo, unit.items, optionEntries);
		const keptRuleNames = new Set([...unit.rules, ...fixedItems.filter((item) => !itemRemovals.has(item.name)).flatMap((item) => item.content.filter(isRule))].map(generateRuleName));
		const ruleRemovals = new Map<string, INrModifier[]>();
		for (const item of fixedItems) {
			for (const rule of item.content.filter(isRule)) {
				const ruleName = generateRuleName(rule);
				if (itemRemovals.has(item.name) && !keptRuleNames.has(ruleName)) {
					ruleRemovals.set(ruleName, [...(ruleRemovals.get(ruleName) ?? []), ...(itemRemovals.get(item.name) ?? [])]);
				}
			}
		}
		// a unit that is a caster only through such an item loses its spells with it
		const casterRuleNames = unitInfo.rules.filter((rule) => rule.name === "Caster" || rule.name === "Caster Group").map(generateRuleName);
		const spellRemovals = casterRuleNames.length > 0 && casterRuleNames.every((name) => ruleRemovals.has(name)) ? casterRuleNames.flatMap((name) => ruleRemovals.get(name) ?? []) : [];
		const selectionGroupEntries = generateSelectionEntryGroups(unitInfo, weaponEntries);
		const fixedWeapons = createFixedWeaponLinks(unitInfo);
		const spellLinks = collectSpellLinks(unitInfo, undefined, undefined, spellRemovals);
		const entryLink = { "name": unitInfo.name, "id": makeId(`unit:${unitInfo.key}:entryLink`), "hidden": false, "targetId": unitInfo.refId, "type": "selectionEntry" };
		const unitSharedSelectionEntries = {
			"name": unitInfo.name,
			"id": unitInfo.refId,
			"hidden": false,
			"import": true,
			"sortIndex": 1,
			"type": "unit",
			"categoryLinks": [
				{ "name": armyFactionCategory.name, "id": makeId(`unit:${unitInfo.key}:armyFactionCategory`), "hidden": false, "primary": false, "targetId": armyFactionCategory.id },
				{ "name": unitInfo.category.displayName, "id": makeId(`unit:${unitInfo.key}:categoryType`), "hidden": false, "primary": true, "targetId": unitInfo.category.id },
				{ "name": "Units: 1 per 150 pts", "id": makeId(`unit:${unitInfo.key}:unitper150Category`), "hidden": false, "primary": false, "targetId": CategoryIds.UnitsPer150Pts },
				...(unitInfo.category.displayName === "Heroes" ? [{ "name": "Heroes: 1 per 375 pts", "id": makeId(`unit:${unitInfo.key}:sharedSelectionEntries`), "hidden": false, "primary": false, "targetId": CategoryIds.HeroesPer375Pts }] : [])
			],
			"infoGroups": collectSpecialRulesInfoGroup(unitInfo, ruleRemovals),
			...(spellLinks.length > 0 ? { "infoLinks": spellLinks } : {}),
			// weapons that cannot be replaced are always taken; the others are chosen in the weapon groups
			...(fixedWeapons.length > 0 ? { "entryLinks": fixedWeapons } : {}),
			"constraints": [
				{
					"id": makeId(`unit:${unitInfo.key}:unitConstraint:max2`),
					"field": "selections",
					"includeChildForces": true,
					"includeChildSelections": true,
					"scope": "roster",
					"shared": true,
					"type": "max",
					"value": 2
				},
				{
					"id": makeId(`unit:${unitInfo.key}:unitConstraint:max35percent`),
					"field": "limit::f61f-dea7-5994-4a92",
					"includeChildSelections": true,
					"percentValue": true,
					"scope": "self",
					"shared": true,
					"type": "max",
					"value": 35
				}
			],
			"profiles": [
				{
					"name": unitInfo.name,
					"id": makeId(`unit:${unitInfo.key}:unitSizeProfile`),
					"hidden": false,
					"typeId": ProfileTypeIds.Unit,
					"typeName": "Unit",
					"characteristics": [{ "name": "Unit Size", "$text": `${unitInfo.size}`, "typeId": CharacteristicTypeIds.UnitSize }],
					...(isCore(unitInfo.size) ? {
						"modifiers": [
							{
								"field": CharacteristicTypeIds.UnitSize,
								"type": "multiply",
								"value": "2",
								"conditions": [
									{
										"childId": unitInfo.coreMultiplierId,
										"childName": `${unitInfo.size * 2} ${unitInfo.name}`,
										"field": "selections",
										"includeChildSelections": true,
										"scope": "parent",
										"shared": true,
										"type": "atLeast",
										"value": 1
									}
								]
							}
						]
					} : {})
				},
				...fixedItems.map((item) => generateItemProfile(unitInfo.key, item, itemRemovals.get(item.name)))
			],
			"selectionEntryGroups": [...selectionGroupEntries, ...createItemGroups(unitInfo, unit.items)]
		};
		sharedProfiles.push(generateUnitSharedProfile(unitInfo.name, unitInfo.profileRefId, unitInfo.stats));
		sharedSelectionEntries.push(unitSharedSelectionEntries);
		entryLinks.push(entryLink);

	}
	newRecruitArmyDoc.entryLinks = entryLinks;
	newRecruitArmyDoc.sharedProfiles = sharedProfiles;
	newRecruitArmyDoc.sharedSelectionEntries = sharedSelectionEntries;
};

// Generates the units of every army, then writes all army catalogues together.
const armyBooks: { filePath: string; content: IJsonRecord }[] = [];
for (const army of GameSystemFiles.getArmyMap().values()) {
	const newRecruitArmy = GameSystemFiles.getNewRecruitArmy(army.name);
	if (!newRecruitArmy) {
		console.warn(`Skipping ${army.name}: no New Recruit catalogue found.`);
		continue;
	}
	collectUnits(army, newRecruitArmy);
	// Every catalogue link needs an id of its own: they were copied between armies, and so shared ids.
	const catalogueLinks = Array.isArray(newRecruitArmy.catalogueLinks) ? newRecruitArmy.catalogueLinks.filter(isRecord) : [];
	for (const link of catalogueLinks) {
		link.id = makeId(`army:${normalize(army.name)}:catalogueLink:${asText(link.targetId)}`);
	}
	const targetArmy = Armies.find((a) => a.name === army.name);
	if (!targetArmy) {
		console.warn(`Skipping ${army.name}: no target path found.`);
		continue;
	}
	armyBooks.push({ filePath: path.resolve(targetArmy.path), content: { catalogue: { ...newRecruitArmy } } });
}
await writeBooks(armyBooks);
