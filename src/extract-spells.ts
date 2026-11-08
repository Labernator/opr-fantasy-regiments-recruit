/**
 * extract-spells.ts
 *
 * Reads every army API file (*.json) from the "armies" folder and writes the spells
 * of each army into one library file, "Spells.json".
 *
 * Every army gets one group in the library, named "<Army name> Spells". Every spell is
 * a profile of the type "Spells" inside that group, with two characteristics:
 * the spell tokens and the description.
 *
 * The script can be run again at any time:
 *   - a spell that is already in the library keeps its id, and only its text is updated
 *   - a spell that is new is added
 *   - nothing is ever removed
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import path, { normalize } from "node:path";
import type { CharacteristicType, GameSystem, JsonRecord, SpellInput, SpellTypes, SpellStats, Library } from "./types";
import { asText, isRecord } from "./utils";
import { IdGuard } from "./utils/IdUtilities";

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

const DEFAULT_ARMIES = "armies";
const DEFAULT_SYSTEM = "opr-recruit.json";
const DEFAULT_OUTPUT = "Spells.json";

/** Names of the profile type and its characteristics in the game system. */
const PROFILE_TYPE = "Spells";
const TOKENS_TYPE = "Spell Tokens";
const DESCRIPTION_TYPE = "Description";

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Reading the game system and the library
// ---------------------------------------------------------------------------

/** Reads the game system file and returns it as an object. */
async function loadGameSystem(systemPath: string): Promise<GameSystem> {
  const systemDoc: unknown = JSON.parse(await readFile(systemPath, "utf8"));

  if (!isRecord(systemDoc) || !isRecord(systemDoc.gameSystem)) {
    throw new Error(`Invalid game system file: ${systemPath}`);
  }

  return systemDoc.gameSystem as unknown as GameSystem;
}

/** Finds the profile type "Spells" and its two characteristics in the game system. */
function findSpellTypes(gameSystem: GameSystem): SpellTypes {
  const profileType = gameSystem.profileTypes?.find((item) => item.name === PROFILE_TYPE);

  if (!profileType) {
    throw new Error(`Game system has no profile type named "${PROFILE_TYPE}".`);
  }

  const tokensType = profileType.characteristicTypes?.find((item) => item.name === TOKENS_TYPE);
  const descriptionType = profileType.characteristicTypes?.find((item) => item.name === DESCRIPTION_TYPE);

  if (!tokensType || !descriptionType) {
    throw new Error(
      `Profile type "${PROFILE_TYPE}" must define "${TOKENS_TYPE}" and "${DESCRIPTION_TYPE}" characteristics.`,
    );
  }

  return { profileType, tokensType, descriptionType };
}

/**
 * Reads the existing library file. If there is none yet, an empty library is created
 * (the file is only written at the end of the run).
 */
async function loadOrCreateLibrary(outputPath: string, gameSystem: GameSystem): Promise<Library> {
  try {
    const parsed: unknown = JSON.parse(await readFile(outputPath, "utf8"));

    if (!isRecord(parsed)) {
      throw new Error("Output JSON root must be an object.");
    }

    // The catalogue is either inside { catalogue: ... } or the file itself.
    if (isRecord(parsed.catalogue)) {
      return { document: parsed, catalogue: parsed.catalogue };
    }

    return { document: parsed, catalogue: parsed };
  } catch (error) {
    const fileDoesNotExist = isRecord(error) && "code" in error && error.code === "ENOENT";

    if (!fileDoesNotExist) {
      throw error;
    }

    return {
      document: {},
      catalogue: {
        name: "Spells",
        id: "",
        battleScribeVersion: "2.03",
        gameSystemId: gameSystem.id,
        gameSystemRevision: 1,
        library: true,
        revision: 1,
        type: "catalogue",
      },
    };
  }
}

// ---------------------------------------------------------------------------
// Building the profiles
// ---------------------------------------------------------------------------

/**
 * Builds the profile of one spell.
 *
 * If the spell already exists, its id, its other fields and any extra characteristics
 * are kept, and only the name, the tokens and the description are updated. A spell
 * that does not exist yet gets a new id.
 */
async function mergeProfile(
  spell: SpellInput,
  existing: JsonRecord | undefined,
  groupKey: string,
  types: SpellTypes,
): Promise<JsonRecord> {
  const name = spell.name.trim();
  const id = asText(existing?.id) || await IdGuard.makeId(`spell:${groupKey}:${normalize(name)}`);

  const oldCharacteristics = Array.isArray(existing?.characteristics)
    ? existing.characteristics.filter(isRecord)
    : [];

  /** One characteristic: the old one (if any) with the new text. */
  const buildCharacteristic = (characteristicName: string, type: CharacteristicType, text: string): JsonRecord => {
    const old = oldCharacteristics.find((item) => item.name === characteristicName);

    return { ...(old ?? {}), name: characteristicName, $text: text, typeId: type.id };
  };

  // Characteristics that this script does not manage are kept at the end.
  const otherCharacteristics = oldCharacteristics.filter(
    (item) => item.name !== TOKENS_TYPE && item.name !== DESCRIPTION_TYPE,
  );

  return {
    ...(existing ?? {}),
    name,
    id,
    hidden: typeof existing?.hidden === "boolean" ? existing.hidden : false,
    typeId: types.profileType.id,
    typeName: types.profileType.name,
    characteristics: [
      buildCharacteristic(TOKENS_TYPE, types.tokensType, String(spell.threshold ?? "")),
      buildCharacteristic(DESCRIPTION_TYPE, types.descriptionType, asText(spell.effect)),
      ...otherCharacteristics,
    ],
  };
}

// ---------------------------------------------------------------------------
// Adding the spells of one army
// ---------------------------------------------------------------------------

/**
 * Writes the spells of one army into its group "<Army name> Spells".
 *
 * The group is updated in place when it already exists and appended to the list of
 * groups when it is new. An army without a name or without spells is skipped.
 * The counters in "stats" are updated as spells are added or changed.
 */
async function addArmySpells(
  file: string,
  armiesDir: string,
  groups: JsonRecord[],
  groupsByName: Map<string, JsonRecord>,
  types: SpellTypes,
  stats: SpellStats,
): Promise<void> {
  const armyDoc: unknown = JSON.parse(await readFile(path.join(armiesDir, file), "utf8"));

  if (!isRecord(armyDoc) || !asText(armyDoc.name)) {
    console.warn(`Skipping ${file}: no army name found.`);
    return;
  }

  const spells = Array.isArray(armyDoc.spells) ? (armyDoc.spells as SpellInput[]) : [];

  if (spells.length === 0) {
    return;
  }

  // The group of this army, and the profiles it already has.
  const groupName = `${asText(armyDoc.name)} Spells`;
  const groupKey = normalize(groupName);
  const oldGroup = groupsByName.get(groupKey);
  const oldProfiles = Array.isArray(oldGroup?.profiles) ? oldGroup.profiles.filter(isRecord) : [];
  const profilesByName = new Map(oldProfiles.map((profile) => [normalize(asText(profile.name)), profile]));
  const mergedProfiles = [...oldProfiles];

  for (const spell of spells) {
    const hasName = spell && typeof spell.name === "string" && spell.name.trim() !== "";

    if (!hasName) {
      console.warn(`Skipping unnamed spell in ${file}.`);
      continue;
    }

    const key = normalize(spell.name);
    const oldProfile = profilesByName.get(key);
    const merged = await mergeProfile(spell, oldProfile, groupKey, types);

    if (oldProfile) {
      // The spell is already in the library: replace the old profile in the same place.
      mergedProfiles[mergedProfiles.indexOf(oldProfile)] = merged;
      stats.updated++;
    } else {
      // A new spell: add it at the end.
      mergedProfiles.push(merged);
      profilesByName.set(key, merged);
      stats.added++;
    }

    stats.spellsProcessed++;
  }

  const group: JsonRecord = {
    ...(oldGroup ?? {}),
    name: groupName,
    id: asText(oldGroup?.id) || await IdGuard.makeId(`spell-group:${groupKey}`),
    hidden: typeof oldGroup?.hidden === "boolean" ? oldGroup.hidden : false,
    profiles: mergedProfiles,
  };

  if (oldGroup) {
    groups[groups.indexOf(oldGroup)] = group;
  } else {
    groups.push(group);
  }

  groupsByName.set(groupKey, group);
  stats.armiesProcessed++;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

/** Runs the whole extraction: read, add the spells of every army, write the library. */
async function main(): Promise<void> {
  const options = { armies: DEFAULT_ARMIES, system: DEFAULT_SYSTEM, out: DEFAULT_OUTPUT };
  const systemPath = path.resolve(options.system);
  const armiesDir = path.resolve(options.armies);
  const outputPath = path.resolve(options.out);

  // 1. The game system tells us the ids of the profile type and its characteristics.
  const gameSystem = await loadGameSystem(systemPath);
  const types = findSpellTypes(gameSystem);

  // 2. The existing library (or a new empty one).
  const library = await loadOrCreateLibrary(outputPath, gameSystem);
  const catalogue = library.catalogue;

  const groups = Array.isArray(catalogue.sharedInfoGroups) ? catalogue.sharedInfoGroups.filter(isRecord) : [];

  if (!asText(catalogue.id)) {
    catalogue.id = await IdGuard.makeId("catalogue:spells");
  }

  // 4. Go through every army file, in alphabetical order.
  const groupsByName = new Map(groups.map((group) => [normalize(asText(group.name)), group]));
  const files = (await readdir(armiesDir)).filter((file) => file.toLowerCase().endsWith(".json")).sort();
  const stats: SpellStats = { armiesProcessed: 0, spellsProcessed: 0, updated: 0, added: 0 };

  for (const file of files) {
    await addArmySpells(file, armiesDir, groups, groupsByName, types, stats);
  }

  // 5. Write the library.
  catalogue.sharedInfoGroups = groups;

  let document = library.document;

  if ("catalogue" in document || Object.keys(document).length === 0) {
    document.catalogue = catalogue;
  } else {
    document = catalogue;
  }

  await writeFile(outputPath, `${JSON.stringify(document, null, 2)}\n`, "utf8");

  console.log(`Armies processed: ${stats.armiesProcessed}`);
  console.log(`Spells processed: ${stats.spellsProcessed}`);
  console.log(`Existing profiles updated: ${stats.updated}`);
  console.log(`New profiles added: ${stats.added}`);
  console.log(`Output: ${outputPath}`);
}

main().catch((error: unknown) => {
  console.error("Failed to extract spells:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
