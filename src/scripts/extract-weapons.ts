import { asText, extractGains, isRecord, isWeapon, normalize } from "../utils";
import { IdGuard } from "../utils/IdUtilities";
import { GameSystemFiles } from "../utils/FileUtilities";
import type { ArmyBookRule, IArmyDoc, WeaponGain } from "../types/opr.types";
import { ConstraintTypes, Libraries, ProfileTypes, Types } from "../const";
import { INrWeapon } from "../types/nr.types";

function collectArmyWeapons(armyDoc: IArmyDoc): WeaponGain[] {
	const unitWeapons = armyDoc.units.flatMap((unit) => [
		...unit.weapons,
		...unit.items.flatMap((item) => ('content' in item && Array.isArray(item.content) ? item.content : [])),
	]);

	const upgradeWeapons = extractGains(armyDoc).flatMap((gain) => [
		gain,
		...('content' in gain && Array.isArray(gain.content) ? gain.content : []),
	]);

	return [...unitWeapons, ...upgradeWeapons].filter(isWeapon);
}

const getLabel = (weapon: ArmyBookRule): string => {
	if (weapon.label) {
		return weapon.label;
	}
	if (weapon.rating) {
		return `${weapon.name}(${weapon.rating})`;
	}
	return weapon.name;
}

async function collectWeapons(armyDoc: IArmyDoc, existingMountsMap: Map<string, INrWeapon>): Promise<void> {
	const { weaponSpecialRules, weapons } = await GameSystemFiles.getLibraryMaps();
	const armyWeapons = await collectArmyWeapons(armyDoc)
	for (const weapon of armyWeapons) {
		const foundWeapon = weapons.get(weapon.name);
		if (!foundWeapon) {
			const weaponId = await IdGuard.makeId(`weapon:${normalize(asText(weapon.name))}`);
			const apRule = weapon.specialRules.find((rule) => rule.name === "AP");
			const otherRules = weapon.specialRules.filter((rule) => rule.name !== "AP");

			const armourPiercing = apRule?.rating ?? "-";

			const mappedSpecialRules = await Promise.all(otherRules.map(async (rule) => {
				const ruleLabel = getLabel(rule);
				const foundRule = weaponSpecialRules.get(ruleLabel);
				if (!foundRule) {
					throw new Error(`Weapon special rule "${ruleLabel}" not found in Weapon_Special_Rules.json.`);
				}
				return { "name": rule.name, "id": await IdGuard.makeId(`weapon:${normalize(asText(weapon.name))}:specialRule:${normalize(ruleLabel)}`), "hidden": false, "targetId": foundRule.id, "type": Types.Profile };
			}));
			weapons.set(weapon.name,
				{
					"name": weapon.label || weapon.name,
					"id": weaponId,
					"hidden": false,
					"import": true,
					"type": "upgrade",
					"constraints": [{ "id": await IdGuard.makeId(`weapon:${normalize(asText(weapon.name))}:constraint:max`), "field": "selections", "scope": "parent", "shared": true, "type": ConstraintTypes.Max, "value": 1 }],
					"profiles": [
						{
							"name": weapon.name,
							"id": await IdGuard.makeId(`weapon:${normalize(asText(weapon.name))}:profileId:${normalize(weapon.name)}`),
							"hidden": false,
							"typeId": "6c87-d500-88a9-391e",
							"typeName": ProfileTypes.Weapon,
							"characteristics": [
								{ "name": "Rng", "$text": `${weapon.range || "-"}`, "typeId": "fab9-2a51-bdac-23c6" },
								{ "name": "ATK", "$text": `${weapon.attacks}`, "typeId": "75d2-2272-05fb-9ced" },
								{ "name": "AP", "$text": `${armourPiercing}`, "typeId": "0a60-e782-a04a-e6ce" },
								{ "name": "Special Rules", "$text": mappedSpecialRules.map((rule) => rule.name).join(", "), "typeId": "56a2-97e0-9760-25b7" }
							]
						}
					],
					...(mappedSpecialRules ? { "infoLinks": mappedSpecialRules } : {}),
				}
			)

		}
	}
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {

	const ArmyMap = await GameSystemFiles.getArmyMap();
	const { weapons } = await GameSystemFiles.getLibraryMaps();
	for (const armyDoc of ArmyMap.values()) {

		if (!isRecord(armyDoc) || !asText(armyDoc.name)) {
			console.warn(`Skipping: no army name found.`);
			continue;
		}
		await collectWeapons(armyDoc, weapons);
	}
	const weaponCatalogue = await GameSystemFiles.getLibraryCatalogue(Libraries.Weapons);
	const newCatalogue = { catalogue: { ...weaponCatalogue, sharedSelectionEntries: Array.from(weapons.values()) } };
	await GameSystemFiles.writeLibrary(Libraries.Weapons, newCatalogue);
}

main().catch((error: unknown) => {
	console.error("Failed to extract weapons:", error instanceof Error ? error.message : error);
	process.exitCode = 1;
});