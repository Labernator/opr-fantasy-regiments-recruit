/**
 * extract-weapons.ts
 *
 * Reads every army API file (*.json) from the "armies" folder and writes the weapons
 * of all units and upgrades into one library file, "Weapons.json".
 *
 * Every weapon is an entry of the library with a profile of the type "Weapon":
 * range, attacks, AP and the special rules as a text ("Rending, Lacerate").
 *
 * The script can be run again at any time:
 *   - a weapon that is already in the library (same name) keeps its id and all other
 *     fields, and only its stats and special rules are updated
 *   - a weapon that is new is added
 *   - nothing is ever removed
 *
 * Special rules of a weapon:
 *   - they are always written into the "Special Rules" text of the weapon profile
 *   - they are also linked to the rule profile of the same name in the library,
 *     for example "Deadly(3)" or "Rending"
 *   - a rule that has no profile in the library yet is not linked, but it is reported
 *     at the end of the run, so that you know which profiles still have to be made
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { ApiRule, CharacteristicType, FoundWeapon, GameSystem, JsonRecord, Library, RuleGain, Stats, WeaponData, WeaponGain, WeaponTypes } from "../types";
import { asText, isRecord, isWeapon } from "../utils";
import { IdGuard } from "../utils/IdUtilities";
import { buildLabel, ruleLabel } from "../utils/WeaponUtils";


// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

const DEFAULT_ARMIES = "armies";
const DEFAULT_SYSTEM = "opr-recruit.json";
const DEFAULT_OUTPUT = "Weapons.json";

/** Names of the profile type and its characteristics in the game system. */
const PROFILE_TYPE = "Weapon";
const RANGE_TYPE = "Rng";
const ATTACKS_TYPE = "ATK";
const AP_TYPE = "AP";
const RULES_TYPE = "Special Rules";

/** AP has a characteristic of its own and is not a rule profile. */
const AP_RULE = "AP";


/** Makes names comparable: removes extra spaces and ignores upper and lower case. */
function normalize(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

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

/** Finds the profile type "Weapon" and its four characteristics in the game system. */
function findWeaponTypes(gameSystem: GameSystem): WeaponTypes {
  const profileType = gameSystem.profileTypes?.find((item) => item.name === PROFILE_TYPE);

  if (!profileType) {
    throw new Error(`Game system has no profile type named "${PROFILE_TYPE}".`);
  }

  const find = (name: string): CharacteristicType | undefined => {
    return profileType.characteristicTypes?.find((item) => item.name === name);
  };

  const rangeType = find(RANGE_TYPE);
  const attacksType = find(ATTACKS_TYPE);
  const apType = find(AP_TYPE);
  const rulesType = find(RULES_TYPE);

  if (!rangeType || !attacksType || !apType || !rulesType) {
    throw new Error(
      `Profile type "${PROFILE_TYPE}" must define "${RANGE_TYPE}", "${ATTACKS_TYPE}", "${AP_TYPE}" and "${RULES_TYPE}" characteristics.`,
    );
  }

  return { profileType, rangeType, attacksType, apType, rulesType };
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
        name: "Weapons",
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
// Reading the weapons of an army
// ---------------------------------------------------------------------------


/** Turns a weapon from the army file into the values that are written into the library. */
function describeWeapon(weapon: WeaponGain): WeaponData {
  const allRules = weapon.specialRules ?? [];
  const apRule = allRules.find((rule) => rule.name === AP_RULE);
  const rules = allRules.filter((rule) => rule.name !== AP_RULE);
  const hasApRating = apRule !== undefined && apRule.rating !== undefined && apRule.rating !== null;

  return {
    label: buildLabel(weapon),
    name: weapon.name,
    range: weapon.range && weapon.range > 0 ? `${weapon.range}"` : "-",
    attacks: String(weapon.attacks ?? ""),
    ap: hasApRating ? String(apRule.rating) : "-",
    rules,
    rulesText: rules.map(ruleLabel).join(", "),
  };
}

/**
 * Finds every weapon of an army: the weapons of the units, the weapons that come with
 * a unit's items, the weapons that upgrades give, and the weapons of upgrade items such
 * as mounts.
 */
function collectArmyWeapons(armyDoc: JsonRecord): WeaponGain[] {
  const weapons: WeaponGain[] = [];

  /** Adds the weapons from a list that may also hold other things (rules, items). */
  const addWeapons = (list: unknown): void => {
    if (!Array.isArray(list)) {
      return;
    }

    for (const item of list) {
      if (isWeapon(item)) {
        weapons.push(item);
      }
    }
  };

  // The weapons of the units, and of the items of the units.
  const units = Array.isArray(armyDoc.units) ? armyDoc.units.filter(isRecord) : [];

  for (const unit of units) {
    addWeapons(unit.weapons);

    const items = Array.isArray(unit.items) ? unit.items.filter(isRecord) : [];

    for (const item of items) {
      addWeapons(item.content);
    }
  }

  // The weapons that upgrades give: as the gain itself or inside the content of an item.
  const packages = Array.isArray(armyDoc.upgradePackages) ? armyDoc.upgradePackages.filter(isRecord) : [];

  for (const upgradePackage of packages) {
    const sections = Array.isArray(upgradePackage.sections) ? upgradePackage.sections.filter(isRecord) : [];

    for (const section of sections) {
      const options = Array.isArray(section.options) ? section.options.filter(isRecord) : [];

      for (const option of options) {
        const gains = Array.isArray(option.gains) ? option.gains.filter(isRecord) : [];

        for (const gain of gains) {
          addWeapons([gain]);
          addWeapons(gain.content);
        }
      }
    }
  }

  return weapons;
}

// ---------------------------------------------------------------------------
// Special rules of the weapons
// ---------------------------------------------------------------------------

/** Rule profiles of the library by name, for example "deadly(3)" or "rending". */
async function indexRuleProfiles(path: string): Promise<Map<string, JsonRecord>> {
  const {catalogue} = JSON.parse(await readFile(path, "utf8"));
  const profiles: JsonRecord[] = Array.isArray(catalogue.sharedProfiles) ? catalogue.sharedProfiles.filter(isRecord) : [];

  return new Map(profiles.map((profile) => [normalize(asText(profile.name)), profile]));
}

/**
 * Finds the profile of a rule in the library. A rule with a rating is looked up with
 * and without a space: "Deadly(3)" and "Deadly (3)". A rule without a profile gives undefined.
 */
function findRuleProfile(rule: RuleGain, ruleProfiles: Map<string, JsonRecord>): JsonRecord | undefined {
  const hasRating = rule.rating !== undefined && rule.rating !== null;

  const candidates = hasRating
    ? [`${rule.name}(${rule.rating})`, `${rule.name} (${rule.rating})`]
    : [rule.name];

  for (const candidate of candidates) {
    const profile = ruleProfiles.get(normalize(candidate));

    if (profile) {
      return profile;
    }
  }

  return undefined;
}

/**
 * The links of a weapon to its rule profiles.
 *
 * Existing links to the same profile are kept as they are and stay in their order, links
 * for rules that are new on the weapon come after them. A rule without a profile gets no
 * link, and is added to "missingRules" with the weapon that uses it.
 */
async function buildRuleLinks(
  data: WeaponData,
  oldLinks: JsonRecord[],
  ruleProfiles: Map<string, JsonRecord>,
  missingRules: Map<string, Set<string>>,
): Promise<JsonRecord[]> {
  // The profiles this weapon needs, in the order of its rules.
  const neededProfiles: JsonRecord[] = [];

  for (const rule of data.rules) {
    const profile = findRuleProfile(rule, ruleProfiles);

    if (!profile) {
      // No profile yet: report it. The rule is still named in the "Special Rules" text.
      const users = missingRules.get(ruleLabel(rule)) ?? new Set<string>();
      users.add(data.label);
      missingRules.set(ruleLabel(rule), users);
      continue;
    }

    if (!neededProfiles.includes(profile)) {
      neededProfiles.push(profile);
    }
  }

  const neededIds = new Set(neededProfiles.map((profile) => asText(profile.id)));
  const nameOf = (profileId: string): string => {
    return asText(neededProfiles.find((profile) => profile.id === profileId)?.name);
  };

  // Old links that are still needed keep their place.
  const links: JsonRecord[] = [];
  const linkedIds = new Set<string>();

  for (const oldLink of oldLinks) {
    const targetId = asText(oldLink.targetId);

    if (neededIds.has(targetId) && !linkedIds.has(targetId)) {
      links.push({ ...oldLink, name: nameOf(targetId) });
      linkedIds.add(targetId);
    }
  }

  // New links come last.
  for (const profile of neededProfiles) {
    const profileId = asText(profile.id);

    if (linkedIds.has(profileId)) {
      continue;
    }

    links.push({
      name: asText(profile.name),
      id: await IdGuard.makeId(`weapon:${normalize(data.label)}:link:${normalize(asText(profile.name))}`),
      hidden: false,
      targetId: profileId,
      type: "profile",
    });
  }

  return links;
}

// ---------------------------------------------------------------------------
// Building the library entries
// ---------------------------------------------------------------------------

/** The Weapon profile of an entry, or undefined when it has none. */
function findWeaponProfile(entry: JsonRecord | undefined, types: WeaponTypes): JsonRecord | undefined {
  const profiles = Array.isArray(entry?.profiles) ? entry.profiles.filter(isRecord) : [];

  return profiles.find((profile) => profile.typeId === types.profileType.id || profile.typeName === types.profileType.name);
}

/**
 * Builds the Weapon profile of a weapon.
 *
 * If the weapon already has a profile, its id and other fields are kept and only the name
 * and the four characteristics are updated.
 */
async function buildWeaponProfile(
  data: WeaponData,
  oldProfile: JsonRecord | undefined,
  types: WeaponTypes,
): Promise<JsonRecord> {
  const oldCharacteristics = Array.isArray(oldProfile?.characteristics)
    ? oldProfile.characteristics.filter(isRecord)
    : [];

  /** One characteristic: the old one (if any) with the new text. */
  const buildCharacteristic = (characteristicName: string, type: CharacteristicType, text: string): JsonRecord => {
    const old = oldCharacteristics.find((item) => item.name === characteristicName);

    return { ...(old ?? {}), name: characteristicName, $text: text, typeId: type.id };
  };

  const managedNames = [RANGE_TYPE, ATTACKS_TYPE, AP_TYPE, RULES_TYPE];

  // Characteristics that this script does not manage are kept at the end.
  const otherCharacteristics = oldCharacteristics.filter((item) => !managedNames.includes(asText(item.name)));

  return {
    ...(oldProfile ?? {}),
    name: data.name,
    id: asText(oldProfile?.id) || await IdGuard.makeId(`weapon:${normalize(data.label)}:profile`),
    hidden: typeof oldProfile?.hidden === "boolean" ? oldProfile.hidden : false,
    typeId: types.profileType.id,
    typeName: types.profileType.name,
    characteristics: [
      buildCharacteristic(RANGE_TYPE, types.rangeType, data.range),
      buildCharacteristic(ATTACKS_TYPE, types.attacksType, data.attacks),
      buildCharacteristic(AP_TYPE, types.apType, data.ap),
      buildCharacteristic(RULES_TYPE, types.rulesType, data.rulesText),
      ...otherCharacteristics,
    ],
  };
}

/**
 * Builds the library entry of one weapon.
 *
 * If the weapon already exists, its id, its constraints, its costs and all other fields
 * are kept, and only the name, the rule links and the Weapon profile are updated.
 * A weapon that does not exist yet gets a new id and a "max 1" constraint.
 *
 * "keepName" is true when the weapon was found by its stats and not by its name: the
 * entry then keeps the name you gave it.
 */
async function mergeWeaponEntry(
  data: WeaponData,
  existing: JsonRecord | undefined,
  keepName: boolean,
  types: WeaponTypes,
  ruleProfiles: Map<string, JsonRecord>,
  missingRules: Map<string, Set<string>>,
): Promise<JsonRecord> {
  const key = normalize(data.label);

  // Links to rule profiles are replaced, links to anything else are kept.
  const ruleProfileIds = new Set([...ruleProfiles.values()].map((profile) => asText(profile.id)));
  const oldLinks = Array.isArray(existing?.infoLinks) ? existing.infoLinks.filter(isRecord) : [];
  const otherLinks = oldLinks.filter((link) => !ruleProfileIds.has(asText(link.targetId)));
  const oldRuleLinks = oldLinks.filter((link) => ruleProfileIds.has(asText(link.targetId)));
  const infoLinks = [...otherLinks, ...await buildRuleLinks(data, oldRuleLinks, ruleProfiles, missingRules)];

  // The Weapon profile is replaced in its place, other profiles are kept.
  const oldProfiles = Array.isArray(existing?.profiles) ? existing.profiles.filter(isRecord) : [];
  const oldWeaponProfile = findWeaponProfile(existing, types);
  const weaponProfile = await buildWeaponProfile(data, oldWeaponProfile, types);
  const profiles = oldWeaponProfile
    ? oldProfiles.map((profile) => (profile === oldWeaponProfile ? weaponProfile : profile))
    : [...oldProfiles, weaponProfile];

  if (existing) {
    const entry: JsonRecord = {
      ...existing,
      name: keepName ? asText(existing.name) : data.label,
      profiles,
    };

    // "infoLinks" is only there when there is something to link.
    if (infoLinks.length > 0) {
      entry.infoLinks = infoLinks;
    } else {
      delete entry.infoLinks;
    }

    return entry;
  }

  const entry: JsonRecord = {
    name: data.label,
    id: await IdGuard.makeId(`weapon:${key}`),
    hidden: false,
    import: true,
    type: "upgrade",
    constraints: [
      {
        id: await IdGuard.makeId(`weapon:${key}:max`),
        field: "selections",
        scope: "parent",
        shared: true,
        type: "max",
        value: 1,
      },
    ],
  };

  if (infoLinks.length > 0) {
    entry.infoLinks = infoLinks;
  }

  entry.profiles = profiles;

  return entry;
}

// ---------------------------------------------------------------------------
// Comparing the old and the new entry
// ---------------------------------------------------------------------------

/** The text of one characteristic of the Weapon profile of an entry. */
function characteristicText(entry: JsonRecord, name: string, types: WeaponTypes): string {
  const profile = findWeaponProfile(entry, types);
  const characteristics = Array.isArray(profile?.characteristics) ? profile.characteristics.filter(isRecord) : [];

  return asText(characteristics.find((item) => item.name === name)?.$text);
}

/** The ids of the rule profiles an entry is linked to, sorted. */
function linkedTargets(entry: JsonRecord): string {
  const links = Array.isArray(entry.infoLinks) ? entry.infoLinks.filter(isRecord) : [];

  return links.map((link) => asText(link.targetId)).sort().join(",");
}

/** Says what is different between the old and the new entry of a weapon, or nothing when it is the same. */
function describeChanges(before: JsonRecord, after: JsonRecord, types: WeaponTypes): string[] {
  const changes: string[] = [];

  if (asText(before.name) !== asText(after.name)) {
    changes.push(`name "${asText(before.name)}"`);
  }

  for (const name of [RANGE_TYPE, ATTACKS_TYPE, AP_TYPE, RULES_TYPE]) {
    const oldText = characteristicText(before, name, types);
    const newText = characteristicText(after, name, types);

    if (oldText !== newText) {
      changes.push(`${name} "${oldText}" -> "${newText}"`);
    }
  }

  if (linkedTargets(before) !== linkedTargets(after)) {
    changes.push("rule links");
  }

  // Anything else that differs, for example a new profile, shows up as a general change.
  if (changes.length === 0 && JSON.stringify(before) !== JSON.stringify(after)) {
    changes.push("other fields");
  }

  return changes;
}

// ---------------------------------------------------------------------------
// Finding the existing entry of a weapon
// ---------------------------------------------------------------------------

/** A rule name without its rating: "Deadly(3)" and "Deadly (3)" both give "deadly". */
function baseRuleName(text: string): string {
  return normalize(text.replace(/\s*\(.*\)\s*$/, ""));
}

/** The names of the special rules of an existing entry, read from its "Special Rules" text. */
function existingRuleNames(entry: JsonRecord, types: WeaponTypes): string[] {
  const profile = findWeaponProfile(entry, types);
  const characteristics = Array.isArray(profile?.characteristics) ? profile.characteristics.filter(isRecord) : [];
  const rulesCharacteristic = characteristics.find((item) => item.name === RULES_TYPE);

  // Older entries have no "Special Rules" text yet: use the names of their rule links.
  if (!rulesCharacteristic) {
    const links = Array.isArray(entry.infoLinks) ? entry.infoLinks.filter(isRecord) : [];

    return links.map((link) => baseRuleName(asText(link.name))).filter((name) => name !== "").sort();
  }

  const rulesText = asText(rulesCharacteristic.$text);

  return rulesText
    .split(/,\s*(?![^(]*\))/)
    .map(baseRuleName)
    .filter((name) => name !== "")
    .sort();
}

/** A text that is the same for weapons with the same name and stats, whatever the entry is called. */
function weaponSignature(profileName: string, range: string, attacks: string, ap: string, ruleNames: string[]): string {
  return [normalize(profileName), range, attacks, ap, [...ruleNames].sort().join("+")].join("|");
}

/** The signature of an existing entry, or undefined when it has no Weapon profile. */
function entrySignature(entry: JsonRecord, types: WeaponTypes): string | undefined {
  const profile = findWeaponProfile(entry, types);

  if (!profile) {
    return undefined;
  }

  const characteristics = Array.isArray(profile.characteristics) ? profile.characteristics.filter(isRecord) : [];
  const valueOf = (name: string): string => asText(characteristics.find((item) => item.name === name)?.$text);

  return weaponSignature(
    asText(profile.name),
    valueOf(RANGE_TYPE),
    valueOf(ATTACKS_TYPE),
    valueOf(AP_TYPE),
    existingRuleNames(entry, types),
  );
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

/** Runs the whole extraction: read, collect the weapons of every army, merge, write the library. */
async function main(): Promise<void> {
  const options = { armies: DEFAULT_ARMIES, system: DEFAULT_SYSTEM, out: DEFAULT_OUTPUT };
  const systemPath = path.resolve(options.system);
  const armiesDir = path.resolve(options.armies);
  const outputPath = path.resolve(options.out);
  const weaponSpecialRules = path.resolve("libraries/Weapon_Special_Rules.json");

  // 1. The game system tells us the ids of the Weapon profile type and its characteristics.
  const gameSystem = await loadGameSystem(systemPath);
  const types = findWeaponTypes(gameSystem);

  // 2. The existing library (or a new empty one).
  const library = await loadOrCreateLibrary(outputPath, gameSystem);
  const catalogue = library.catalogue;
  const entries = Array.isArray(catalogue.sharedSelectionEntries) ? catalogue.sharedSelectionEntries.filter(isRecord) : [];
  const ruleProfiles = await indexRuleProfiles(weaponSpecialRules);

  if (!asText(catalogue.id)) {
    catalogue.id = await IdGuard.makeId("catalogue:weapons");
  }

  // 4. Collect the weapons of every army file, in alphabetical order. The same weapon
  //    is often used by several armies, it is only handled once.
  const files = (await readdir(armiesDir)).filter((file) => file.toLowerCase().endsWith(".json")).sort();
  const found = new Map<string, FoundWeapon>();
  const stats: Stats = { armiesProcessed: 0, weaponsFound: 0, updated: 0, unchanged: 0, added: 0 };

  for (const file of files) {
    const armyDoc: unknown = JSON.parse(await readFile(path.join(armiesDir, file), "utf8"));

    if (!isRecord(armyDoc) || !asText(armyDoc.name)) {
      console.warn(`Skipping ${file}: no army name found.`);
      continue;
    }

    const weapons = collectArmyWeapons(armyDoc);

    for (const weapon of weapons) {
      const data = describeWeapon(weapon);
      const key = normalize(data.label);
      const known = found.get(key);

      if (known) {
        known.armies.add(asText(armyDoc.name));
      } else {
        found.set(key, { data, armies: new Set([asText(armyDoc.name)]) });
      }
    }

    console.log(`${file}: ${weapons.length} weapons`);
    stats.armiesProcessed++;
  }

  // 5. Merge every weapon into the library: update what exists, add what is new.
  const entriesByName = new Map(entries.map((entry) => [normalize(asText(entry.name)), entry]));
  const entriesBySignature = new Map<string, JsonRecord>();

  for (const entry of entries) {
    const signature = entrySignature(entry, types);

    if (signature && !entriesBySignature.has(signature)) {
      entriesBySignature.set(signature, entry);
    }
  }

  const missingRules = new Map<string, Set<string>>();
  const matchedByStats: string[] = [];
  const changedWeapons: string[] = [];
  const handled = new Set<JsonRecord>(); // the existing entries that were already used by a weapon
  const sortedWeapons = [...found.entries()].sort((a, b) => a[1].data.label.localeCompare(b[1].data.label));

  for (const [key, { data }] of sortedWeapons) {
    stats.weaponsFound++;

    // Found by its name first; if there is none, by its stats (the entry may be named differently).
    const signature = weaponSignature(data.name, data.range, data.attacks, data.ap, data.rules.map((rule) => baseRuleName(rule.name)));
    const byName = entriesByName.get(key);
    const bySignature = entriesBySignature.get(signature);
    const existing = byName ?? (bySignature && !handled.has(bySignature) ? bySignature : undefined);
    const keepName = byName === undefined && existing !== undefined;

    const merged = await mergeWeaponEntry(data, existing, keepName, types, ruleProfiles, missingRules);

    if (existing) {
      const changes = describeChanges(existing, merged, types);

      entries[entries.indexOf(existing)] = merged;
      handled.add(existing);

      if (changes.length > 0) {
        stats.updated++;
        changedWeapons.push(`${asText(existing.name)}: ${changes.join("; ")}`);
      } else {
        stats.unchanged++;
      }

      if (keepName) {
        matchedByStats.push(`"${data.label}" -> your entry "${asText(existing.name)}"`);
      }
    } else {
      entries.push(merged);
      stats.added++;
    }
  }

  // 6. Write the library.
  catalogue.sharedSelectionEntries = entries;

  let document = library.document;

  if ("catalogue" in document || Object.keys(document).length === 0) {
    document.catalogue = catalogue;
  } else {
    document = catalogue;
  }

  await writeFile(outputPath, `${JSON.stringify(document, null, 2)}\n`, "utf8");

  // 7. The summary.
  console.log(`Armies processed: ${stats.armiesProcessed}`);
  console.log(`Weapons found: ${stats.weaponsFound}`);
  console.log(`Existing weapons updated: ${stats.updated}`);
  console.log(`Existing weapons already up to date: ${stats.unchanged}`);
  console.log(`New weapons added: ${stats.added}`);
  console.log(`Output: ${outputPath}`);

  if (changedWeapons.length > 0) {
    console.log("\nChanged weapons:");

    for (const line of changedWeapons) {
      console.log(`  ~ ${line}`);
    }
  }

  if (matchedByStats.length > 0) {
    console.warn("\nFound by their stats, because no entry has their name (please check):");

    for (const line of matchedByStats) {
      console.warn(`  ~ ${line}`);
    }
  }

  if (missingRules.size > 0) {
    console.warn("\nWeapon special rules without a profile in the library (named in the weapon's \"Special Rules\" text, not linked):");

    for (const [rule, weapons] of [...missingRules.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      console.warn(`  - ${rule}   used by ${[...weapons].slice(0, 3).join("; ")}${weapons.size > 3 ? `; and ${weapons.size - 3} more` : ""}`);
    }
  }
}

main().catch((error: unknown) => {
  console.error("Failed to extract weapons:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});