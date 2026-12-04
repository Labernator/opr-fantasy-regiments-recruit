import type { INrUnitUpgrade } from "../types/nr.types";
import { asText, createProfileLinkEntry, extractGains, generateRuleName, isNonMountUpgrade, isRecord, isRule, normalize } from "../utils";
import { IdGuard } from "../utils/IdUtilities";
import { GameSystemFiles } from "../utils/FileUtilities";
import type { IOprArmyDoc } from "../types/opr.types";
import { Libraries } from "../const";
import { getItemLabel } from "../utils/UnitCollectionUtils";

async function collectUpgrades(armyDoc: IOprArmyDoc, existingUpgradeMap: Map<string, INrUnitUpgrade>): Promise<void> {
	const { specialRules } = await GameSystemFiles.getLibraryMaps();
	// Items come from upgrade options (with a label) and from the default items of units (without a label).
	const unitItems = armyDoc.units.flatMap((unit) => unit.items as unknown[]);
	for (const item of [...extractGains(armyDoc), ...unitItems]) {
		if (isNonMountUpgrade(item)) {
			const label = item.label || getItemLabel(item);
			const foundUpgrade = existingUpgradeMap.get(label);
			const upgrade: INrUnitUpgrade = {
				"name": label,
				"id": foundUpgrade?.id || await IdGuard.makeId(`mount:${normalize(asText(item.name))}:link:${normalize(item.name)}`),
				"hidden": false,
				"import": true,
				"type": "upgrade",
				"infoLinks": []
			};
			const content = item.content;
			for (const entry of content) {
				if (isRule(entry)) {
					const name = generateRuleName(entry);
					if (specialRules.has(name)) {
						const foundSpecialRule = specialRules.get(name);
						if (foundSpecialRule) {
							const rule = await createProfileLinkEntry(upgrade.name, name, foundSpecialRule.id);
							upgrade.infoLinks.push(rule);
						}
					} else {
						console.warn(`Warning: Rule "${name}" not found in Special_Rules.json.`);
					}
					if (name.includes("Aura") && name !== "Precision Shooter Aura") {
						const baseRuleName = name.substring(0, name.indexOf("Aura") - 1);
						if (specialRules.has(baseRuleName)) {
							const foundSpecialRule = specialRules.get(baseRuleName);
							if (foundSpecialRule) {
								const rule = await createProfileLinkEntry(upgrade.name, baseRuleName, foundSpecialRule.id);
								upgrade.infoLinks.push(rule);
							}
						} else {
							console.warn(`Warning: base Rule "${baseRuleName}" not found in Special_Rules.json.`);
						}
					}
				}
			}
			existingUpgradeMap.set(label, upgrade);
		}
	}
};

/** Runs the whole extraction: read, collect the weapons of every army, merge, write the library. */
async function main(): Promise<void> {

	const ArmyMap = await GameSystemFiles.getArmyMap();
	const { upgrades } = await GameSystemFiles.getLibraryMaps();
	for (const armyDoc of ArmyMap.values()) {

		if (!isRecord(armyDoc) || !asText(armyDoc.name)) {
			console.warn(`Skipping: no army name found.`);
			continue;
		}
		await collectUpgrades(armyDoc, upgrades);
	}
	const upgradeCatalogue = await GameSystemFiles.getLibraryCatalogue(Libraries.Upgrades);
	const newCatalogue = { catalogue: { ...upgradeCatalogue, sharedSelectionEntries: Array.from(upgrades.values()) } };
	await GameSystemFiles.writeLibrary(Libraries.Upgrades, newCatalogue);
}

main().catch((error: unknown) => {
	console.error("Failed to extract upgrades:", error instanceof Error ? error.message : error);
	process.exitCode = 1;
});
