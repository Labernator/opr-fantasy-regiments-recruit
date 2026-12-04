import { createProfileLinkEntry } from "../nr/entries";
import { makeId } from "../nr/ids";
import type { INrUnitUpgrade } from "../nr/types";
import { extractGains, isNonMountUpgrade, isRule } from "../opr/guards";
import { generateRuleName, getItemLabel } from "../opr/labels";
import type { IOprArmyDoc } from "../opr/types";
import { Libraries } from "../project/config";
import { GameSystemFiles } from "../project/files";
import { asText, normalize } from "../project/json";

/** Adds the upgrades of an army to upgrades. Ids come from this run first, then from the stored library, so they stay stable. */
function collectUpgrades(armyDoc: IOprArmyDoc, storedUpgrades: Map<string, INrUnitUpgrade>, upgrades: Map<string, INrUnitUpgrade>): void {
	const { SpecialRules } = GameSystemFiles.getLibraryMaps();
	for (const item of extractGains(armyDoc)) {
		if (isNonMountUpgrade(item)) {
			const label = item.label || getItemLabel(item);
			const foundUpgrade = upgrades.get(label) ?? storedUpgrades.get(label);
			const upgrade: INrUnitUpgrade = {
				"name": label,
				"id": foundUpgrade?.id || makeId(`mount:${normalize(asText(item.name))}:link:${normalize(item.name)}`),
				"hidden": false,
				"import": true,
				"type": "upgrade",
				"infoLinks": []
			};
			const content = item.content;
			for (const entry of content) {
				if (isRule(entry)) {
					const name = generateRuleName(entry);
					if (SpecialRules.has(name)) {
						const foundSpecialRule = SpecialRules.get(name);
						if (foundSpecialRule) {
							const rule = createProfileLinkEntry(name, makeId(`upgrade:${normalize(upgrade.name)}:rule:${normalize(name)}`), foundSpecialRule.id);
							upgrade.infoLinks.push(rule);
						}
					} else {
						console.warn(`Warning: Rule "${name}" not found in Special_Rules.json.`);
					}
					if (name.includes("Aura") && name !== "Precision Shooter Aura") {
						const baseRuleName = name.substring(0, name.indexOf("Aura") - 1);
						if (SpecialRules.has(baseRuleName)) {
							const foundSpecialRule = SpecialRules.get(baseRuleName);
							if (foundSpecialRule) {
								const rule = createProfileLinkEntry(baseRuleName, makeId(`upgrade:${normalize(upgrade.name)}:rule:${normalize(baseRuleName)}`), foundSpecialRule.id);
								upgrade.infoLinks.push(rule);
							}
						} else {
							console.warn(`Warning: base Rule "${baseRuleName}" not found in Special_Rules.json.`);
						}
					}
				}
			}
			upgrades.set(label, upgrade);
		}
	}
};

// Collects the upgrades of every army and writes the Upgrades library. Only what is collected here is written:
// entries that are no longer upgrade options (now in Items.json) drop out.
const { Upgrades: storedUpgrades } = GameSystemFiles.getLibraryMaps();
const upgrades = new Map<string, INrUnitUpgrade>();
for (const armyDoc of GameSystemFiles.getArmyMap().values()) {
	collectUpgrades(armyDoc, storedUpgrades, upgrades);
}
await GameSystemFiles.writeLibrary(Libraries.Upgrades, {
	catalogue: { ...GameSystemFiles.getLibraryCatalogue(Libraries.Upgrades), sharedSelectionEntries: [...upgrades.values()] },
});
