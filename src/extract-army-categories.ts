import { writeFile } from "node:fs/promises";
import { IUnitUpgrade, JsonRecord } from "./types";
import { asText, createProfileLinkEntry, extractGains, generateRuleName, isNonMountUpgrade, isRecord, isRule, normalize } from "./utils";
import { IdGuard } from "./utils/IdUtilities";
import { GameSystemFiles } from "./utils/FileUtilities";

/** Runs the whole extraction: read, collect the weapons of every army, merge, write the library. */
async function main(): Promise<void> {

  const ArmyMap = await GameSystemFiles.getArmyMap();
  const gameSystem = await GameSystemFiles.getGameSystem();
  const categoryEntries = gameSystem.gameSystem.categoryEntries;
  for (const armyDoc of ArmyMap.values()) {

    if (!isRecord(armyDoc) || !asText(armyDoc.name)) {
      console.warn(`Skipping: no army name found.`);
      continue;
    }
    
    const foundArmyCategoryEntry = categoryEntries.find((category) => category.name === `"Faction: "${armyDoc.name}`)
    if (!foundArmyCategoryEntry) {
      categoryEntries.push({"name": `"Faction: "${armyDoc.name}`, "id": await IdGuard.makeId(`"Faction: "${armyDoc.name}`), "hidden": true});
    }
  }
  const newCatalogue = { ...gameSystem };
  await writeFile("opr-recruit.json", `${JSON.stringify(newCatalogue, null, 2)}\n`, "utf8");
}

main().catch((error: unknown) => {
  console.error("Failed to extract upgrades:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
