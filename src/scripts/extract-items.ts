import { createProfileLinkEntry } from "../nr/entries";
import { makeId } from "../nr/ids";
import type { INrUnitUpgrade } from "../nr/types";
import { isRule } from "../opr/guards";
import { generateRuleName, getItemLabel } from "../opr/labels";
import type { IOprArmyDoc } from "../opr/types";
import { Libraries } from "../project/config";
import { GameSystemFiles } from "../project/files";
import { asText, normalize } from "../project/json";

function collectItems(armyDoc: IOprArmyDoc, existingItemsMap: Map<string, INrUnitUpgrade>): void {
	const { SpecialRules } = GameSystemFiles.getLibraryMaps();
	// Items are the default items of units. Some are also upgrade options, so they exist in Upgrades.json too:
	// the "item:" key prefix keeps their ids apart from the upgrade ids.
	const unitItems = armyDoc.units.flatMap((unit) => unit.items);
	for (const item of unitItems) {
		const label = item.label || getItemLabel(item);
		const upgrade: INrUnitUpgrade = {
			"name": label,
			"id": makeId(`item:${normalize(asText(item.name))}:link:${normalize(item.name)}`),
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
						const rule = createProfileLinkEntry(name, makeId(`item:${normalize(asText(item.name))}:rule:${normalize(name)}`), foundSpecialRule.id);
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
							const rule = createProfileLinkEntry(baseRuleName, makeId(`item:${normalize(asText(item.name))}:rule:${normalize(baseRuleName)}`), foundSpecialRule.id);
							upgrade.infoLinks.push(rule);
						}
					} else if (SpecialRules.get(name)?.characteristics[0]?.$text.includes(baseRuleName)) {
						// an aura that names its base rule ("gets Furious") needs it; one that describes its effect ("Bravery Aura") does not
						console.warn(`Warning: base Rule "${baseRuleName}" not found in Special_Rules.json.`);
					}
				}
			}
		}
		existingItemsMap.set(label, upgrade);
	}
};

// Collects the default items of every army's units and writes the Items library.
const { Items } = GameSystemFiles.getLibraryMaps();
for (const armyDoc of GameSystemFiles.getArmyMap().values()) {
	collectItems(armyDoc, Items);
}
await GameSystemFiles.writeLibrary(Libraries.Items, {
	catalogue: { ...GameSystemFiles.getLibraryCatalogue(Libraries.Items), sharedSelectionEntries: [...Items.values()] },
});
