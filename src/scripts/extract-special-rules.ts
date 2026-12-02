import * as fs from 'fs/promises';
import type { ApiRule, FormattedRule, SpecialRule, Stats } from '../types';
import path from 'path';
import { asText, getExistingSpecialRules, isRecord, normalize } from '../utils';
import { GameSystemFiles } from '../utils/FileUtilities';
import { INrSpecialRuleProfile } from '../types/nr.types';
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
const collectSharedRules = async(oprRules: IRawRule[], existingSpecialRules: Map<string, INrSpecialRuleProfile>) => {
	for (const oprRule of oprRules) {
		const foundRule = existingSpecialRules.get(oprRule.name);
		existingSpecialRules.set(oprRule.name,
		      {
        "name": oprRule.name,
        "id": foundRule?.id ||  await IdGuard.makeId(`specialRule:${normalize(asText(oprRule.name))}`),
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


async function main(): Promise<void> {

	const ArmyMap = await GameSystemFiles.getArmyMap();
	const { specialRules } = await GameSystemFiles.getLibraryMaps();
	const OprRules = await GameSystemFiles.getOprRules();
	await collectSharedRules(OprRules, specialRules);
	// for (const armyDoc of ArmyMap.values()) {

	// 	if (!isRecord(armyDoc) || !asText(armyDoc.name)) {
	// 		console.warn(`Skipping: no army name found.`);
	// 		continue;
	// 	}
	// 	await collectRules(armyDoc, specialRules);
	// }
	const rulesCatalogue = await GameSystemFiles.getLibraryCatalogue(Libraries.SpecialRules);
	const newCatalogue = { catalogue: { ...rulesCatalogue, sharedSelectionEntries: Array.from(specialRules.values()) } };
	await GameSystemFiles.writeLibrary(Libraries.SpecialRules, newCatalogue);
}

main();