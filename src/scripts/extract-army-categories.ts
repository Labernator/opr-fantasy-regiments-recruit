import { makeId } from "../nr/ids";
import { GameSystemFiles, writeBook } from "../project/files";

// Adds a hidden "Faction: <army>" category to the game system for every army that has none yet.
const gameSystem = GameSystemFiles.getGameSystem();
const { categoryEntries } = gameSystem.gameSystem;
for (const armyDoc of GameSystemFiles.getArmyMap().values()) {
	const name = `Faction: ${armyDoc.name}`;
	if (!categoryEntries.some((category) => category.name === name)) {
		categoryEntries.push({ name, id: makeId(name), hidden: true });
	}
}
await writeBook("opr-recruit.json", { ...gameSystem });
