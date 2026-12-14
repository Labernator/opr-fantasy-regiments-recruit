import { createProfileLinkEntry } from "../nr/entries";
import { makeId } from "../nr/ids";
import type { INrUnitUpgrade } from "../nr/types";
import { extractGains, isNonMountUpgrade, isRule } from "../opr/guards";
import { generateRuleName, getItemLabel } from "../opr/labels";
import type { IOprArmyDoc } from "../opr/types";
import { Libraries } from "../project/config";
import { GameSystemFiles } from "../project/files";
import { normalize } from "../project/json";

/** Adds the upgrades of an army to upgrades. An upgrade is identified by its label: armies that share it share its entry. */
function collectUpgrades(armyDoc: IOprArmyDoc, upgrades: Map<string, INrUnitUpgrade>): void {
	const { SpecialRules } = GameSystemFiles.getLibraryMaps();
	for (const item of extractGains(armyDoc)) {
		if (isNonMountUpgrade(item)) {
			const label = item.label || getItemLabel(item);
			if (upgrades.has(label)) {
				continue;
			}
			const upgrade: INrUnitUpgrade = {
				"name": label,
				"id": makeId(`upgrade:${normalize(label)}`),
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
						} else if (SpecialRules.get(name)?.characteristics[0]?.$text.includes(baseRuleName)) {
							// an aura that names its base rule ("gets Furious") needs it; one that describes its effect ("Bravery Aura") does not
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
const upgrades = new Map<string, INrUnitUpgrade>();
for (const armyDoc of GameSystemFiles.getArmyMap().values()) {
	collectUpgrades(armyDoc, upgrades);
}
await GameSystemFiles.writeLibrary(Libraries.Upgrades, {
	catalogue: { ...GameSystemFiles.getLibraryCatalogue(Libraries.Upgrades), sharedSelectionEntries: [...upgrades.values()] },
});
