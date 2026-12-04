import { CharacteristicTypeIds, ConstraintTypes, ProfileTypeIds, ProfileTypes } from "../nr/constants";
import { createProfileLinkEntry } from "../nr/entries";
import { makeId } from "../nr/ids";
import type { INrWeapon } from "../nr/types";
import { extractGains, isWeapon } from "../opr/guards";
import { buildLabel } from "../opr/labels";
import type { IOprArmyBookRule, IOprArmyDoc, IOprWeaponGain } from "../opr/types";
import { Libraries } from "../project/config";
import { GameSystemFiles } from "../project/files";
import { normalize } from "../project/json";

function collectArmyWeapons(armyDoc: IOprArmyDoc): IOprWeaponGain[] {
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

const getLabel = (weapon: IOprArmyBookRule): string => {
	if (weapon.label) {
		return weapon.label;
	}
	if (weapon.rating) {
		return `${weapon.name}(${weapon.rating})`;
	}
	return weapon.name;
};

function collectWeapons(armyDoc: IOprArmyDoc, weapons: Map<string, INrWeapon>): void {
	const { WeaponSpecialRules } = GameSystemFiles.getLibraryMaps();
	const armyWeapons = collectArmyWeapons(armyDoc);
	for (const weapon of armyWeapons) {
		// The full label ("Throw Rocks (12\", A2, Blast(3), Indirect)") is the key: the same
		// weapon name can come with different stats, and every variant needs its own entry.
		const label = buildLabel(weapon);
		const key = normalize(label);
		const foundWeapon = weapons.get(label);
		if (!foundWeapon) {
			const weaponId = makeId(`weapon:${key}`);
			const apRule = weapon.specialRules.find((rule) => rule.name === "AP");
			const otherRules = weapon.specialRules.filter((rule) => rule.name !== "AP");

			const armourPiercing = apRule?.rating ?? "-";

			const mappedSpecialRules = otherRules.map((rule) => {
				const ruleLabel = getLabel(rule);
				const foundRule = WeaponSpecialRules.get(ruleLabel);
				if (!foundRule) {
					throw new Error(`Weapon special rule "${ruleLabel}" not found in Weapon_Special_Rules.json.`);
				}
				return createProfileLinkEntry(rule.name, makeId(`weapon:${key}:specialRule:${normalize(ruleLabel)}`), foundRule.id);
			});
			weapons.set(label,
				{
					"name": label,
					"id": weaponId,
					"hidden": false,
					"import": true,
					"type": "upgrade",
					"constraints": [{ "id": makeId(`weapon:${key}:constraint:max`), "field": "selections", "scope": "parent", "shared": true, "type": ConstraintTypes.Max, "value": 1 }],
					"profiles": [
						{
							"name": weapon.name,
							"id": makeId(`weapon:${key}:profile`),
							"hidden": false,
							"typeId": ProfileTypeIds.Weapon,
							"typeName": ProfileTypes.Weapon,
							"characteristics": [
								{ "name": "Rng", "$text": `${weapon.range || "-"}`, "typeId": CharacteristicTypeIds.Rng },
								{ "name": "ATK", "$text": `${weapon.attacks}`, "typeId": CharacteristicTypeIds.Atk },
								{ "name": "AP", "$text": `${armourPiercing}`, "typeId": CharacteristicTypeIds.Ap },
								{ "name": "Special Rules", "$text": mappedSpecialRules.map((rule) => rule.name).join(", "), "typeId": CharacteristicTypeIds.SpecialRules }
							]
						}
					],
					...(mappedSpecialRules ? { "infoLinks": mappedSpecialRules } : {}),
				}
			);

		}
	}
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

// Collects the weapons of every army and writes the Weapons library.
const { Weapons } = GameSystemFiles.getLibraryMaps();
for (const armyDoc of GameSystemFiles.getArmyMap().values()) {
	collectWeapons(armyDoc, Weapons);
}
await GameSystemFiles.writeLibrary(Libraries.Weapons, {
	catalogue: { ...GameSystemFiles.getLibraryCatalogue(Libraries.Weapons), sharedSelectionEntries: [...Weapons.values()] },
});
