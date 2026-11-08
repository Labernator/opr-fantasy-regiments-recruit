import { writeFile } from "node:fs/promises";
import { IProfileLinkEntry, IUnitUpgrade } from "./types";
import { asText, createProfileLinkEntry, extractGains, generateRuleName, isNonMountUpgrade, isRecord, isRule, normalize } from "./utils";
import { IdGuard } from "./utils/IdUtilities";
import { GameSystemFiles } from "./utils/FileUtilities";
import { IArmyDoc } from "./types/opr.types";

async function collectUpgrades(armyDoc: IArmyDoc, existingUpgradeMap: Map<string, IUnitUpgrade>): Promise<void> {
  const existingSpecialRulesMap = await GameSystemFiles.getSpecialRulesMap();
  const spellGroups = await GameSystemFiles.getSpells();
  for (const item of extractGains(armyDoc)) {
    if (!item.label) {
      throw new Error(`Label missing for ${item.name}`);
    }
    if (isNonMountUpgrade(item)) {
      const foundUpgrade = existingUpgradeMap.get(item.label);
      const upgrade: IUnitUpgrade = {
        "name": item.label || "",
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
          if (existingSpecialRulesMap.has(name)) {
            const foundSpecialRule = existingSpecialRulesMap.get(name);
            if (foundSpecialRule) {
              const rule = await createProfileLinkEntry(upgrade.name, name, foundSpecialRule.id);
              upgrade.infoLinks.push(rule);
            }
          } else {
            console.warn(`Warning: Rule "${name}" not found in Special_Rules.json.`);
          }
          if (name.includes("Aura") && name !== "Precision Shooter Aura") {
            const baseRuleName = name.substring(0, name.indexOf("Aura") - 1);
            if (existingSpecialRulesMap.has(baseRuleName)) {
              const foundSpecialRule = existingSpecialRulesMap.get(baseRuleName);
              if (foundSpecialRule) {
                const rule = await createProfileLinkEntry(upgrade.name, baseRuleName, foundSpecialRule.id);
                upgrade.infoLinks.push(rule);
              }
            } else {
              console.warn(`Warning: bsae Rule "${baseRuleName}" not found in Special_Rules.json.`);
            }
          }
          // if (name.includes("Caster (")) {
          //   const foundSpellGroup = spellGroups.find((spellGroup) => spellGroup.name === `${armyDoc.name} Spells`)
          //   if (foundSpellGroup) {
          //     const spellGroup = await createProfileLinkEntry(upgrade.name, name, foundSpellGroup.id);
          //     upgrade.infoLinks.push(spellGroup);
          //   }
          // }
        }
      }
      existingUpgradeMap.set(item.label, upgrade);
    }
  }
};

/** Runs the whole extraction: read, collect the weapons of every army, merge, write the library. */
async function main(): Promise<void> {

  const ArmyMap = await GameSystemFiles.getArmyMap();
  const allUpgrades = await GameSystemFiles.getUpgradesMap();
  for (const armyDoc of ArmyMap.values()) {

    if (!isRecord(armyDoc) || !asText(armyDoc.name)) {
      console.warn(`Skipping: no army name found.`);
      continue;
    }
    await collectUpgrades(armyDoc, allUpgrades);
  }
  const upgradeCatalogue = await GameSystemFiles.getUpgradesCatalogue();
  const newCatalogue = { catalogue: { ...upgradeCatalogue, sharedSelectionEntries: Array.from(allUpgrades.values()) } };
  await writeFile("libraries/Upgrades.json", `${JSON.stringify(newCatalogue, null, 2)}\n`, "utf8");
}

main().catch((error: unknown) => {
  console.error("Failed to extract upgrades:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
