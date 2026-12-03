import { asText, isRecord } from "../utils";
import { IdGuard } from "../utils/IdUtilities";
import { GameSystemFiles, writeBook } from "../utils/FileUtilities";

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
		
		const foundArmyCategoryEntry = categoryEntries.find((category) => category.name === `Faction: ${armyDoc.name}`)
		if (!foundArmyCategoryEntry) {
			categoryEntries.push({"name": `Faction: ${armyDoc.name}`, "id": await IdGuard.makeId(`Faction: ${armyDoc.name}`), "hidden": true});
		}
	}
	const newCatalogue = { ...gameSystem };
	await writeBook("opr-recruit.json", newCatalogue);
}

main().catch((error: unknown) => {
	console.error("Failed to extract army categories:", error instanceof Error ? error.message : error);
	process.exitCode = 1;
});
