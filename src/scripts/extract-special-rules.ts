import * as fs from 'fs/promises';
import type { ApiRule, FormattedRule, SpecialRule, Stats } from '../types';
import path from 'path';
import { asText, getExistingSpecialRules, isRecord, normalize } from '../utils';
import { GameSystemFiles } from '../utils/FileUtilities';
import { INrSpecialRuleProfile, INrWeaponSpecialRuleProfile } from '../types/nr.types';
import { Libraries, ProfileTypes } from '../const';
import { IArmyDoc, IRawRule } from '../types/opr.types';
import { IdGuard } from '../utils/IdUtilities';

const TARGET_FILE = 'Special_Rules.json';
const TARGET_WEAPON_FILE = 'Weapon_Special_Rules.json';

const getOprRules = async (): Promise<ApiRule[]> => {
	const response = await fetch('https://army-forge.onepagerules.com/api/rules/common/6');
	if (!response.ok) {
		throw new Error(`Failed to fetch: ${response.status} ${response.statusText}`);
	}
	const data = await response.json() as { rules?: ApiRule[] };
	const apiRules = data.rules || [];
	return apiRules;
}
const collectSharedRules = async (oprRules: IRawRule[], existingSpecialRules: Map<string, INrSpecialRuleProfile>) => {
	for (const oprRule of oprRules) {
		const foundRule = existingSpecialRules.get(oprRule.name);
		existingSpecialRules.set(oprRule.name, {
			"name": oprRule.name,
			"id": foundRule?.id || await IdGuard.makeId(`specialRule:${normalize(asText(oprRule.name))}`),
			"hidden": false,
			"typeId": "3557-8ab4-304c-4f6a",
			"typeName": ProfileTypes.SpecialRule,
			"characteristics": [
				{
					"name": "Description",
					"$text": oprRule.description,
					"typeId": "1eb5-296a-bd06-a87a"
				}
			]
		});
	}
}


// const collectRules = (armyDoc: IArmyDoc, existingSpecialRulesMap: Map<string, INrSpecialRuleProfile>): void => {
// 	// Map existing rules by ID for quick lookup/upsert
// 	for (const rule of existingRules) {
// 		ruleMap.set(rule.name, rule);
// 	}
// 	for (const rule of existingWeaponRules) {
// 		weaponRuleMap.set(rule.name, rule);
// 	}
// 	// Process and upsert API rules
// 	for (const apiRule of apiRules) {
// 		if (apiRule.targetType === 1) {
// 			const typeId = '3557-8ab4-304c-4f6a'; // Special Rule type ID
// 			const characteristic: SpecialRule = {
// 				name: 'Description',
// 				$text: apiRule.description || '',
// 				typeId: '1eb5-296a-bd06-a87a',
// 			};

// 			if (ruleMap.has(apiRule.name)) {
// 				// Update existing rule while keeping the ID stable
// 				const existing = ruleMap.get(apiRule.name)!;
// 				existing.name = apiRule.name;
// 				existing.hidden = false;
// 				existing.typeId = typeId;
// 				existing.typeName = 'Special Rule';

// 				if (existing.characteristics && existing.characteristics.length > 0) {
// 					existing.characteristics[0].$text = apiRule.description || '';
// 				} else {
// 					existing.characteristics = [characteristic];
// 				}
// 			} else {
// 				// Insert new rule
// 				const newRule: FormattedRule = {
// 					name: apiRule.name,
// 					id: apiRule.id,
// 					hidden: false,
// 					typeId: typeId,
// 					typeName: 'Special Rule',
// 					characteristics: [characteristic],
// 				};
// 				ruleMap.set(apiRule.name, newRule);
// 			}
// 		} else if (apiRule.targetType === 2) {
// 			const characteristic: SpecialRule = {
// 				name: 'Description',
// 				$text: apiRule.description || '',
// 				typeId: '6fe7-c31b-ee10-2876',
// 			};
// 			const typeId = '16b9-5fbc-9708-1125'; // Special Weapon Rule type ID
// 			if (weaponRuleMap.has(apiRule.name)) {
// 				// Update existing rule while keeping the ID stable
// 				const existing = weaponRuleMap.get(apiRule.name)!;
// 				existing.name = apiRule.name;
// 				existing.hidden = false;
// 				existing.typeId = typeId;
// 				existing.typeName = 'Weapon Special Rule';

// 				if (existing.characteristics && existing.characteristics.length > 0) {
// 					existing.characteristics[0].$text = apiRule.description || '';
// 				} else {
// 					existing.characteristics = [characteristic];
// 				}
// 			} else {
// 				// Insert new rule
// 				const newRule: FormattedRule = {
// 					name: apiRule.name,
// 					id: apiRule.id,
// 					hidden: false,
// 					typeId: typeId,
// 					typeName: 'Weapon Special Rule',
// 					characteristics: [characteristic],
// 				};
// 				weaponRuleMap.set(apiRule.name, newRule);
// 			}
// 		}
// 	}
// }

const collectRatings = (node: unknown, ruleName: string, ratings = new Set<number>()): Set<number> => {
	if (Array.isArray(node)) {
		node.forEach((child) => collectRatings(child, ruleName, ratings));
	} else if (node && typeof node === 'object') {
		const obj = node as Record<string, unknown>;
		if (obj.name === ruleName && typeof obj.rating === 'number') {
			ratings.add(obj.rating);
		}
		Object.values(obj).forEach((child) => collectRatings(child, ruleName, ratings));
	}
	return ratings;
};

const describeWithRating = (description: string, rating: number): string =>
	description.replace(/\bX\b/g, String(rating));

const collectSpecialRules = async (armyDoc: IArmyDoc, existingSpecialRulesMap: Map<string, INrSpecialRuleProfile>): Promise<void> => {
	const armySpecialRules = (armyDoc.specialRules || []).filter((rule) => rule.targetType === 1); // Filter for special rules only
	for (const apiRule of armySpecialRules) {
		const foundSpecialRule = existingSpecialRulesMap.get(apiRule.name);
		existingSpecialRulesMap.set(apiRule.name, {
			"name": apiRule.name,
			"id": foundSpecialRule?.id || await IdGuard.makeId(`specialRule:${normalize(asText(apiRule.name))}`),
			"hidden": false,
			"typeId": '3557-8ab4-304c-4f6a',
			"typeName": ProfileTypes.SpecialRule,
			"characteristics": [{
				"name": "Description",
				"$text": apiRule.description,
				"typeId": '1eb5-296a-bd06-a87a',
			}]
		});

		if (apiRule.hasRating) {

			const ratingValues = [...collectRatings(armyDoc, apiRule.name)];

			for (const rating of ratingValues) {
				const nameWithRating = `${apiRule.name} (${rating}${apiRule.name === "Armor" ? "+" : ""})`;
				const foundSpecialRule = existingSpecialRulesMap.get(nameWithRating)
				existingSpecialRulesMap.set(`${nameWithRating}`, {
					"name": nameWithRating,
					"id": foundSpecialRule?.id || await IdGuard.makeId(`specialRule:${normalize(asText(nameWithRating))}`),
					"hidden": false,
					"typeId": '3557-8ab4-304c-4f6a',
					"typeName": ProfileTypes.SpecialRule,
					"characteristics": [{
						"name": "Description",
						"$text": describeWithRating(apiRule.description, rating),
						"typeId": '1eb5-296a-bd06-a87a',
					}]
				});
			}
		}
	};
}


const collectWeaponRules = async (armyDoc: IArmyDoc, existingSpecialRulesMap: Map<string, INrWeaponSpecialRuleProfile>): Promise<void> => {
	const armyWeaponRules = (armyDoc.specialRules || []).filter((rule) => rule.targetType === 2); // Filter for weapon special rules only
	for (const apiRule of armyWeaponRules) {
		const foundSpecialRule = existingSpecialRulesMap.get(apiRule.name);
		existingSpecialRulesMap.set(apiRule.name, {
			"name": apiRule.name,
			"id": foundSpecialRule?.id || await IdGuard.makeId(`weaponSpecialRule:${normalize(asText(apiRule.name))}`),
			"hidden": false,
			"typeId": '16b9-5fbc-9708-1125',
			"typeName": ProfileTypes.WeaponSpecialRule,
			"characteristics": [{
				"name": "Description",
				"$text": apiRule.description,
				"typeId": '6fe7-c31b-ee10-2876',
			}]
		});
	};
}

async function main(): Promise<void> {

	const ArmyMap = await GameSystemFiles.getArmyMap();
	const { specialRules, weaponSpecialRules } = await GameSystemFiles.getLibraryMaps();
	// const OprRules = await GameSystemFiles.getOprRules();
	// await collectSharedRules(OprRules, specialRules);
	for (const armyDoc of ArmyMap.values()) {

		if (!isRecord(armyDoc) || !asText(armyDoc.name)) {
			console.warn(`Skipping: no army name found.`);
			continue;
		}
		await collectSpecialRules(armyDoc, specialRules);
		await collectWeaponRules(armyDoc, weaponSpecialRules);
	}
	const rulesCatalogue = await GameSystemFiles.getLibraryCatalogue(Libraries.SpecialRules);
	const newCatalogue = { catalogue: { ...rulesCatalogue, sharedProfiles: Array.from(specialRules.values()) } };
	await GameSystemFiles.writeLibrary(Libraries.SpecialRules, newCatalogue);

	const weaponRulesCatalogue = await GameSystemFiles.getLibraryCatalogue(Libraries.WeaponSpecialRules);
	const newWeaponRulesCatalogue = { catalogue: { ...weaponRulesCatalogue, sharedProfiles: Array.from(weaponSpecialRules.values()) } };
	await GameSystemFiles.writeLibrary(Libraries.WeaponSpecialRules, newWeaponRulesCatalogue);
}

main().catch((error: unknown) => {
	console.error("Failed to extract special rules:", error instanceof Error ? error.message : error);
	process.exitCode = 1;
});
