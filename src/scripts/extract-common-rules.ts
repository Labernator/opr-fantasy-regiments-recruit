import * as fs from 'fs/promises';
import type { ApiRule, FormattedRule, SpecialRule, Stats } from '../types';
import path from 'path';
import { asText, getExistingSpecialRules, isRecord } from '../utils';
import { GameSystemFiles } from '../utils/FileUtilities';
import { INrSpecialRuleProfile } from '../types/nr.types';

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

const extractRules = (existingRules: FormattedRule[], existingWeaponRules: FormattedRule[], apiRules: ApiRule[], ruleMap: Map<string, FormattedRule>, weaponRuleMap: Map<string, FormattedRule>): void => {
    // Map existing rules by ID for quick lookup/upsert
    for (const rule of existingRules) {
        ruleMap.set(rule.name, rule);
    }
    for (const rule of existingWeaponRules) {
        weaponRuleMap.set(rule.name, rule);
    }
    // Process and upsert API rules
    for (const apiRule of apiRules) {
        if (apiRule.targetType === 1) {
            const typeId = '3557-8ab4-304c-4f6a'; // Special Rule type ID
            const characteristic: SpecialRule = {
                name: 'Description',
                $text: apiRule.description || '',
                typeId: '1eb5-296a-bd06-a87a',
            };

            if (ruleMap.has(apiRule.name)) {
                // Update existing rule while keeping the ID stable
                const existing = ruleMap.get(apiRule.name)!;
                existing.name = apiRule.name;
                existing.hidden = false;
                existing.typeId = typeId;
                existing.typeName = 'Special Rule';

                if (existing.characteristics && existing.characteristics.length > 0) {
                    existing.characteristics[0].$text = apiRule.description || '';
                } else {
                    existing.characteristics = [characteristic];
                }
            } else {
                // Insert new rule
                const newRule: FormattedRule = {
                    name: apiRule.name,
                    id: apiRule.id,
                    hidden: false,
                    typeId: typeId,
                    typeName: 'Special Rule',
                    characteristics: [characteristic],
                };
                ruleMap.set(apiRule.name, newRule);
            }
        } else if (apiRule.targetType === 2) {
            const characteristic: SpecialRule = {
                name: 'Description',
                $text: apiRule.description || '',
                typeId: '6fe7-c31b-ee10-2876',
            };
            const typeId = '16b9-5fbc-9708-1125'; // Special Weapon Rule type ID
            if (weaponRuleMap.has(apiRule.name)) {
                // Update existing rule while keeping the ID stable
                const existing = weaponRuleMap.get(apiRule.name)!;
                existing.name = apiRule.name;
                existing.hidden = false;
                existing.typeId = typeId;
                existing.typeName = 'Weapon Special Rule';

                if (existing.characteristics && existing.characteristics.length > 0) {
                    existing.characteristics[0].$text = apiRule.description || '';
                } else {
                    existing.characteristics = [characteristic];
                }
            } else {
                // Insert new rule
                const newRule: FormattedRule = {
                    name: apiRule.name,
                    id: apiRule.id,
                    hidden: false,
                    typeId: typeId,
                    typeName: 'Weapon Special Rule',
                    characteristics: [characteristic],
                };
                weaponRuleMap.set(apiRule.name, newRule);
            }
        }
    }
}

async function main() {
    try {
        const apiRules = await getOprRules()
        const { specialRules } = await GameSystemFiles.getLibraryMaps();
        // Load existing file if it exists
        let existingRules: INrSpecialRuleProfile[] = [];
        let existingWeaponRules: INrSpecialRuleProfile[] = [];
        let specialRulesData: any = {};
        let weaponRulesData: any = {};
        try {
            const fileContent = await fs.readFile(TARGET_FILE, 'utf-8');
            specialRulesData = JSON.parse(fileContent);
            existingRules = specialRulesData.catalogue.sharedProfiles;
            const weaponRulesContent = await fs.readFile(TARGET_WEAPON_FILE, 'utf-8');
            weaponRulesData = JSON.parse(weaponRulesContent);
            existingWeaponRules = weaponRulesData.catalogue.sharedProfiles;
        } catch (err: any) {
            if (err.code !== 'ENOENT') {
                console.warn('Warning: Could not read existing Special_rules.json, starting fresh.');
            }
        }
        const ruleMap = await getExistingSpecialRules();
        const weaponRuleMap = new Map<string, INrSpecialRuleProfile>();
        extractRules(existingRules, existingWeaponRules, apiRules, ruleMap, weaponRuleMap);
        const armiesDir = path.resolve("opr-armies");
        const files = (await fs.readdir(armiesDir)).filter((file) => file.toLowerCase().endsWith(".json")).sort();

        for (const file of files) {
            const armyDoc: unknown = JSON.parse(await fs.readFile(path.join(armiesDir, file), "utf8"));
            if (!isRecord(armyDoc) || !asText(armyDoc.name)) {
                console.warn(`Skipping ${file}: no army name found.`);
                return;
            }
            const armySpecialRulesData = armyDoc.specialRules as ApiRule[] | undefined;
            if (armySpecialRulesData) {
                extractRules(existingRules, existingWeaponRules, armySpecialRulesData, ruleMap, weaponRuleMap);
            }
        }

        // Save back to target file
        const finalRules = Array.from(ruleMap.values());
        const finalWeaponRules = Array.from(weaponRuleMap.values());
        const finalContent = {
            ...specialRulesData,
            catalogue: {
                ...specialRulesData.catalogue,
                sharedProfiles: finalRules,
            },
        };
        await fs.writeFile(TARGET_FILE, JSON.stringify(finalContent, null, 2), 'utf-8');
        console.log(`Successfully updated ${TARGET_FILE} with ${finalRules.length} rules.`);

        const finalWeaponRulesContent = {
            ...weaponRulesData,
            catalogue: {
                ...weaponRulesData.catalogue,
                sharedProfiles: finalWeaponRules,
            },
        };
        await fs.writeFile(TARGET_WEAPON_FILE, JSON.stringify(finalWeaponRulesContent, null, 2), 'utf-8');
        console.log(`Successfully updated ${TARGET_WEAPON_FILE} with ${finalWeaponRules.length} rules.`);
    } catch (error) {
        console.error('Error updating special rules:', error);
        process.exit(1);
    }
}

main();