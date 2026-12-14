import { ProfileTypes } from "../nr/constants";
import { makeId } from "../nr/ids";
import type { INrSpecialRuleProfile, INrWeaponSpecialRuleProfile } from "../nr/types";
import type { IOprArmyDoc } from "../opr/types";
import { Libraries } from "../project/config";
import { GameSystemFiles } from "../project/files";
import { asText, isRecord, normalize } from "../project/json";

/**
 * Collects the ratings a rule is used with by units and upgrades: rules of type "ArmyBookRule" and the entries of
 * a unit's "rules" list. Weapons ("AP(2)", "Blast(3)") and cost conditions are skipped: those are weapon rules.
 */
const collectRatings = (node: unknown, ruleName: string, ratings = new Set<number>(), key = ""): Set<number> => {
	if (Array.isArray(node)) {
		node.forEach((child) => collectRatings(child, ruleName, ratings, key));
	} else if (isRecord(node) && node.type !== "ArmyBookWeapon") {
		const isRule = node.type === "ArmyBookRule" || key === "rules";
		if (isRule && node.name === ruleName && typeof node.rating === "number") {
			ratings.add(node.rating);
		}
		Object.entries(node).forEach(([childKey, child]) => collectRatings(child, ruleName, ratings, childKey));
	}
	return ratings;
};

const describeWithRating = (description: string, rating: number): string =>
	description.replace(/\bX\b/g, String(rating));

const collectSpecialRules = (armyDoc: IOprArmyDoc, existingSpecialRulesMap: Map<string, INrSpecialRuleProfile>): void => {
	const armySpecialRules = (armyDoc.specialRules || []).filter((rule) => rule.targetType === 1); // Filter for special rules only
	for (const apiRule of armySpecialRules) {
		const foundSpecialRule = existingSpecialRulesMap.get(apiRule.name);
		existingSpecialRulesMap.set(apiRule.name, {
			"name": apiRule.name,
			"id": foundSpecialRule?.id || makeId(`specialRule:${normalize(asText(apiRule.name))}`),
			"hidden": false,
			"typeId": '3557-8ab4-304c-4f6a',
			"typeName": ProfileTypes.SpecialRule,
			"characteristics": [{
				"name": "Description",
				"$text": apiRule.description,
				"typeId": '1eb5-296a-bd06-a87a',
			}]
		});

	};
};


/**
 * Adds a rule with its rating ("Impact (2)") for every rating that any army uses, for every rule with an X in its
 * description. Ratings are looked up in all armies, because a rule is often used in armies that do not define it
 * (Impact) or is not defined in any army at all (Transport, kept in the library from earlier runs).
 */
const addRatedRules = (armyDocs: IOprArmyDoc[], existingSpecialRulesMap: Map<string, INrSpecialRuleProfile>): void => {
	const ratedBaseRules = [...existingSpecialRulesMap.values()].filter((rule) => /\bX\b/.test(rule.characteristics[0]?.$text ?? ""));
	for (const baseRule of ratedBaseRules) {
		const ratings = new Set<number>();
		armyDocs.forEach((armyDoc) => collectRatings(armyDoc, baseRule.name, ratings));
		for (const rating of [...ratings].toSorted((a, b) => a - b)) {
			const name = `${baseRule.name} (${rating}${baseRule.name === "Armor" ? "+" : ""})`;
			existingSpecialRulesMap.set(name, {
				"name": name,
				"id": makeId(`specialRule:${normalize(name)}`),
				"hidden": false,
				"typeId": '3557-8ab4-304c-4f6a',
				"typeName": ProfileTypes.SpecialRule,
				"characteristics": [{
					"name": "Description",
					"$text": describeWithRating(baseRule.characteristics[0].$text, rating),
					"typeId": '1eb5-296a-bd06-a87a',
				}]
			});
			if (baseRule.name === "Tough") {
				// what mounts and upgrades give: "Tough (+3)" adds to the model's Tough value
				const bonusName = `Tough (+${rating})`;
				existingSpecialRulesMap.set(bonusName, {
					"name": bonusName,
					"id": existingSpecialRulesMap.get(bonusName)?.id ?? makeId(`specialRule:${normalize(bonusName)}`),
					"hidden": false,
					"typeId": '3557-8ab4-304c-4f6a',
					"typeName": ProfileTypes.SpecialRule,
					"characteristics": [{
						"name": "Description",
						"$text": "Increases the Tough value by the number in the brackets",
						"typeId": '1eb5-296a-bd06-a87a',
					}]
				});
			}
		}
	}
};

/**
 * Adds the base rule of every "X in Melee Aura" / "X when Shooting Aura" that has none ("Rending in Melee").
 *
 * OPR has no entry of its own for most of these base rules: they just apply weapon rule X to melee or shooting
 * attacks. Upgrades link the base rule next to the aura, so it needs an entry here. Rules that OPR does define
 * ("Bane in Melee") are left as they are.
 */
const addConditionalBaseRules = (existingSpecialRulesMap: Map<string, INrSpecialRuleProfile>): void => {
	for (const auraName of existingSpecialRulesMap.keys()) {
		const match = auraName.match(/^(.+) (in Melee|when Shooting) Aura$/);
		if (!match) {
			continue;
		}
		const [, weaponRule, condition] = match;
		const name = `${weaponRule} ${condition}`;
		if (existingSpecialRulesMap.has(name)) {
			continue;
		}
		existingSpecialRulesMap.set(name, {
			"name": name,
			"id": makeId(`specialRule:${normalize(name)}`),
			"hidden": false,
			"typeId": '3557-8ab4-304c-4f6a',
			"typeName": ProfileTypes.SpecialRule,
			"characteristics": [{
				"name": "Description",
				"$text": `This model gets ${weaponRule} on its weapons ${condition.toLowerCase()}.`,
				"typeId": '1eb5-296a-bd06-a87a',
			}]
		});
	}
};

/** Collects the ratings a weapon rule is used with ("Parry(6)"): the special rules of every weapon of the army files. */
const collectWeaponRatings = (node: unknown, ruleName: string, ratings = new Set<number>()): Set<number> => {
	if (Array.isArray(node)) {
		node.forEach((child) => collectWeaponRatings(child, ruleName, ratings));
	} else if (isRecord(node)) {
		if (node.type === "ArmyBookWeapon" && Array.isArray(node.specialRules)) {
			for (const rule of node.specialRules.filter(isRecord)) {
				if (rule.name === ruleName && typeof rule.rating === "number") {
					ratings.add(rule.rating);
				}
			}
		}
		Object.values(node).forEach((child) => collectWeaponRatings(child, ruleName, ratings));
	}
	return ratings;
};

/**
 * Adds a weapon rule with its rating ("Parry(6)") for every rating any weapon uses, for every rule with an X in its
 * description. Named like the rules in weapon labels, without a space. Existing entries keep their id.
 * Some rules that weapons use are unit rules in OPR (Parry): their description is taken from the special rules.
 */
const addRatedWeaponRules = (armyDocs: IOprArmyDoc[], existingWeaponRulesMap: Map<string, INrWeaponSpecialRuleProfile>, specialRulesMap: Map<string, INrSpecialRuleProfile>): void => {
	const baseRules = [
		...existingWeaponRulesMap.values(),
		...[...specialRulesMap.values()].filter((rule) => !existingWeaponRulesMap.has(rule.name))
	];
	const ratedBaseRules = baseRules.filter((rule) => /\bX\b/.test(rule.characteristics[0]?.$text ?? ""));
	for (const baseRule of ratedBaseRules) {
		const ratings = new Set<number>();
		armyDocs.forEach((armyDoc) => collectWeaponRatings(armyDoc, baseRule.name, ratings));
		for (const rating of [...ratings].toSorted((a, b) => a - b)) {
			const name = `${baseRule.name}(${rating})`;
			existingWeaponRulesMap.set(name, {
				"name": name,
				"id": existingWeaponRulesMap.get(name)?.id ?? makeId(`weaponSpecialRule:${normalize(name)}`),
				"hidden": false,
				"typeId": '16b9-5fbc-9708-1125',
				"typeName": ProfileTypes.WeaponSpecialRule,
				"characteristics": [{
					"name": "Description",
					"$text": describeWithRating(baseRule.characteristics[0].$text, rating),
					"typeId": '6fe7-c31b-ee10-2876',
				}]
			});
		}
	}
};

const collectWeaponRules = (armyDoc: IOprArmyDoc, existingSpecialRulesMap: Map<string, INrWeaponSpecialRuleProfile>): void => {
	const armyWeaponRules = (armyDoc.specialRules || []).filter((rule) => rule.targetType === 2); // Filter for weapon special rules only
	for (const apiRule of armyWeaponRules) {
		const foundSpecialRule = existingSpecialRulesMap.get(apiRule.name);
		existingSpecialRulesMap.set(apiRule.name, {
			"name": apiRule.name,
			"id": foundSpecialRule?.id || makeId(`weaponSpecialRule:${normalize(asText(apiRule.name))}`),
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
};

// Collects the special rules and weapon special rules of every army and writes both libraries.
const { SpecialRules, WeaponSpecialRules } = GameSystemFiles.getLibraryMaps();
const armyDocs = [...GameSystemFiles.getArmyMap().values()];
for (const armyDoc of armyDocs) {
	collectSpecialRules(armyDoc, SpecialRules);
	collectWeaponRules(armyDoc, WeaponSpecialRules);
}
addRatedRules(armyDocs, SpecialRules);
addRatedWeaponRules(armyDocs, WeaponSpecialRules, SpecialRules);
addConditionalBaseRules(SpecialRules);
await GameSystemFiles.writeLibrary(Libraries.SpecialRules, {
	catalogue: { ...GameSystemFiles.getLibraryCatalogue(Libraries.SpecialRules), sharedProfiles: [...SpecialRules.values()] },
});
await GameSystemFiles.writeLibrary(Libraries.WeaponSpecialRules, {
	catalogue: { ...GameSystemFiles.getLibraryCatalogue(Libraries.WeaponSpecialRules), sharedProfiles: [...WeaponSpecialRules.values()] },
});
