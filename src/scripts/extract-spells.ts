import { CharacteristicTypeIds, ProfileTypeIds, ProfileTypes } from "../nr/constants";
import { makeId } from "../nr/ids";
import type { INrSpellBook, INrSpellProfile } from "../nr/types";
import type { IOprArmyDoc, IOprSpell } from "../opr/types";
import { Libraries } from "../project/config";
import { GameSystemFiles } from "../project/files";
import { normalize } from "../project/json";

const collectSpells = (armyDoc: IOprArmyDoc, spells: Map<string, INrSpellBook>): void => {
	const spellBookName = `${armyDoc.name} Spells`;
	const oprSpells = Array.isArray(armyDoc.spells) ? (armyDoc.spells as IOprSpell[]) : [];
	if (oprSpells.length === 0) {
		return;
	}
	let armySpells = spells.get(`${armyDoc.name} Spells`);
	const newSpellBook = !!armySpells;
	if (!armySpells) {
		armySpells = {
			"id": makeId(`army:${normalize(armyDoc.name)}:spells`),
			"name": spellBookName,
			"hidden": false,
			"profiles": []
		};
		spells.set(spellBookName, armySpells);
	}
	const newProfiles: INrSpellProfile[] = [];
	for (const newSpell of oprSpells) {
		const spellName = newSpell.name.trim();
		const oldSpell = armySpells.profiles.find((profile) => profile.name === spellName);
		newProfiles.push({
			"name": spellName,
			"id": oldSpell ? oldSpell.id : makeId(`army:${normalize(armyDoc.name)}:spell:${normalize(spellName)}`),
			"hidden": false,
			"typeId": ProfileTypeIds.Spells,
			"typeName": ProfileTypes.Spell,
			"characteristics": [
				{
					"name": "Spell Tokens",
					"$text": String(newSpell.threshold),
					"typeId": CharacteristicTypeIds.SpellTokens
				},
				{
					"name": "Description",
					"$text": String(newSpell.effect),
					"typeId": CharacteristicTypeIds.Description
				}
			]
		});
	}
	armySpells.profiles = newProfiles;
	if (newSpellBook) {
		spells.set(spellBookName, armySpells);
	}
};

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

// Collects the spells of every army and writes the Spells library.
const { Spells } = GameSystemFiles.getLibraryMaps();
for (const armyDoc of GameSystemFiles.getArmyMap().values()) {
	collectSpells(armyDoc, Spells);
}
await GameSystemFiles.writeLibrary(Libraries.Spells, {
	catalogue: { ...GameSystemFiles.getLibraryCatalogue(Libraries.Spells), sharedInfoGroups: [...Spells.values()] },
});
