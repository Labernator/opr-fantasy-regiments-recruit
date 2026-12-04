import { asText, isRecord, normalize } from '../utils';
import { GameSystemFiles } from '../utils/FileUtilities';
import { INrSpecialRuleProfile, INrWeaponSpecialRuleProfile } from '../types/nr.types';
import { Libraries, ProfileTypes } from '../const';
import { IOprArmyDoc } from '../types/opr.types';
import { IdGuard } from '../utils/IdUtilities';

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

const collectSpecialRules = async (armyDoc: IOprArmyDoc, existingSpecialRulesMap: Map<string, INrSpecialRuleProfile>): Promise<void> => {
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


const collectWeaponRules = async (armyDoc: IOprArmyDoc, existingSpecialRulesMap: Map<string, INrWeaponSpecialRuleProfile>): Promise<void> => {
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
