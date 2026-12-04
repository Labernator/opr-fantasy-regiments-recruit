import { ConstraintTypes } from "../nr/constants";
import { createProfileLinkEntry } from "../nr/entries";
import { makeId } from "../nr/ids";
import type { INrUnitUpgrade } from "../nr/types";
import { extractGains, isMount, isRule, isWeapon } from "../opr/guards";
import { generateRuleName, generateWeaponName } from "../opr/labels";
import type { IOprArmyDoc } from "../opr/types";
import { Libraries } from "../project/config";
import { GameSystemFiles } from "../project/files";
import { asText, normalize } from "../project/json";

function collectMounts(armyDoc: IOprArmyDoc, existingMountsMap: Map<string, INrUnitUpgrade>): void {
	const { SpecialRules, Weapons } = GameSystemFiles.getLibraryMaps();
	for (const item of extractGains(armyDoc)) {

		if (!isMount(item)) {
			continue;
		}
		if (!item.label) {
			throw new Error(`Label missing for ${item.name}`);
		}
		const foundMount = existingMountsMap.get(item.label);
		const mount: INrUnitUpgrade = {
			"name": item.label || "",
			"id": foundMount?.id || makeId(`mount:${normalize(asText(item.name))}:link:${normalize(item.name)}`),
			"hidden": false,
			"import": true,
			"type": "upgrade",
			"infoLinks": []
		};
		const content = item.content;
		for (const entry of content) {
			if (isWeapon(entry)) {
				const name = generateWeaponName(entry);
				if (Weapons.has(name)) {
					const foundWeapon = Weapons.get(name);
					if (foundWeapon) {
						const weapon = createProfileLinkEntry(name, makeId(`mount:${normalize(mount.name)}:weapon:${normalize(name)}`), foundWeapon.id);
						weapon.constraints = [{ "id": makeId(`mount:${normalize(mount.name)}:weapon:${normalize(name)}:constraint:min`), "field": "selections", "includeChildSelections": false, "scope": "parent", "shared": true, "type": ConstraintTypes.Min, "value": 1 }];
						mount.entryLinks ??= [];
						mount.entryLinks.push(weapon);
					}
				}
			}
			if (isRule(entry)) {
				const name = generateRuleName(entry);
				if (SpecialRules.has(name)) {
					const foundSpecialRule = SpecialRules.get(name);
					if (foundSpecialRule) {
						const rule = createProfileLinkEntry(name, makeId(`mount:${normalize(mount.name)}:rule:${normalize(name)}`), foundSpecialRule.id);
						mount.infoLinks.push(rule);
					}
				} else {

					console.warn(`Warning: Rule "${name}" not found in Special_Rules.json.`);
				}
			}
		}
		existingMountsMap.set(item.label, mount);
	}
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

// Collects the mounts of every army and writes the Mounts library.
const { Mounts } = GameSystemFiles.getLibraryMaps();
for (const armyDoc of GameSystemFiles.getArmyMap().values()) {
	collectMounts(armyDoc, Mounts);
}
await GameSystemFiles.writeLibrary(Libraries.Mounts, {
	catalogue: { ...GameSystemFiles.getLibraryCatalogue(Libraries.Mounts), sharedSelectionEntries: [...Mounts.values()] },
});
