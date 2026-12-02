import { normalize } from "path";
import { INrSpellBook, INrSpellProfile } from "../types/nr.types";
import { IArmyDoc, IOprSpell } from "../types/opr.types";
import { isRecord, asText } from "../utils";
import { GameSystemFiles } from "../utils/FileUtilities";
import { IdGuard } from "../utils/IdUtilities";
import { Libraries, ProfileTypes } from "../const";

const collectSpells = async (armyDoc: IArmyDoc, spells: Map<string, INrSpellBook>) => {
  const spellBookName = `${armyDoc.name} Spells`;
  const oprSpells = Array.isArray(armyDoc.spells) ? (armyDoc.spells as IOprSpell[]) : [];
  if (oprSpells.length === 0) {
    return;
  }
  let armySpells = spells.get(`${armyDoc.name} Spells`);
  const newSpellBook = !!armySpells;
  if (!armySpells) {
    armySpells = {
        "id": await IdGuard.makeId(`army:${normalize(armyDoc.name)}:spells`),
        "name": spellBookName,
        "hidden": false,
        "profiles": []
    }
    spells.set(spellBookName, armySpells);
  }
  const newProfiles: INrSpellProfile[] = [];
  for (const newSpell of oprSpells) {
    const spellName = newSpell.name.trim();
    const oldSpell = armySpells.profiles.find((profile) => profile.name === spellName);
    newProfiles.push({
      "name": spellName,
      "id": oldSpell ? oldSpell.id : await IdGuard.makeId(`army:${normalize(armyDoc.name)}:spell:${normalize(spellName)}`),
      "hidden": false,
      "typeId": "1499-0c6d-eb35-8779",
      "typeName": ProfileTypes.Spell,
      "characteristics": [
        {
          "name": "Spell Tokens",
          "$text": String(newSpell.threshold),
          "typeId": "3956-f433-3f2e-4074"
        },
        {
          "name": "Description",
          "$text": String(newSpell.effect),
          "typeId": "f357-4082-566a-1f31"
        }
      ]
    });
  }
  armySpells.profiles = newProfiles;
  if (newSpellBook) {
    spells.set(spellBookName, armySpells);
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

/** Runs the whole extraction: read, add the spells of every army, write the library. */
async function main(): Promise<void> {

  const ArmyMap = await GameSystemFiles.getArmyMap();
  const { spells } = await GameSystemFiles.getLibraryMaps();
  for (const armyDoc of ArmyMap.values()) {

    if (!isRecord(armyDoc) || !asText(armyDoc.name)) {
      console.warn(`Skipping: no army name found.`);
      continue;
    }
    await collectSpells(armyDoc, spells);
  }
  const spellsCatalogue = await GameSystemFiles.getLibraryCatalogue(Libraries.Spells);
  const newCatalogue = { catalogue: { ...spellsCatalogue, sharedInfoGroups: Array.from(spells.values()) } };
  await GameSystemFiles.writeLibrary(Libraries.Spells, newCatalogue);
}

main().catch((error: unknown) => {
  console.error("Failed to extract spells:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
