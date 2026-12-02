import { IUnitUpgrade, JsonRecord } from "../types";
import { asText, createProfileLinkEntry, extractGains, generateRuleName, generateWeaponName, isMount, isRecord, isRule, isWeapon, normalize } from "../utils";
import { IdGuard } from "../utils/IdUtilities";
import { GameSystemFiles } from "../utils/FileUtilities";
import { IArmyDoc } from "../types/opr.types";
import { Libraries } from "../const";

async function collectMounts(armyDoc: IArmyDoc, existingMountsMap: Map<string, IUnitUpgrade>): Promise<void> {
  const { specialRules, weapons } = await GameSystemFiles.getLibraryMaps();
  for (const item of extractGains(armyDoc)) {

    if (!isMount(item)) {
      continue;
    }
    if (!item.label) {
      throw new Error(`Label missing for ${item.name}`);
    }
    const foundMount = existingMountsMap.get(item.label);
    const mount: IUnitUpgrade = {
      "name": item.label || "",
      "id": foundMount?.id || await IdGuard.makeId(`mount:${normalize(asText(item.name))}:link:${normalize(item.name)}`),
      "hidden": false,
      "import": true,
      "type": "upgrade",
      "infoLinks": []
    };
    const content = item.content;
    for (const entry of content) {
      if (isWeapon(entry)) {
        const name = generateWeaponName(entry as any);
        if (weapons.has(name)) {
          const foundWeapon = weapons.get(name);
          if (foundWeapon) {
            const weapon = await createProfileLinkEntry(mount.name, name, foundWeapon.id)
            weapon.constraints = [{"id": "75bf-95f3-f8ec-a241", "field": "selections", "includeChildSelections": false, "scope": "parent", "shared": true, "type": "min", "value": 1}];
            !mount.entryLinks ? mount.entryLinks = [weapon] : mount.entryLinks.push(weapon);
          }
        }
      }
      if (isRule(entry)) {
        const name = generateRuleName(entry);
        if (specialRules.has(name)) {
          const foundSpecialRule = specialRules.get(name);
          if (foundSpecialRule) {
            const rule = await createProfileLinkEntry(mount.name, name, foundSpecialRule.id)
            mount.infoLinks.push(rule);
          }
        } else {

          console.warn(`Warning: Rule "${name}" not found in Special_Rules.json.`);
        }
      }
    }
    existingMountsMap.set(item.label, mount);
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {

  const ArmyMap = await GameSystemFiles.getArmyMap();
  const { mounts } = await GameSystemFiles.getLibraryMaps();
  for (const armyDoc of ArmyMap.values()) {

    if (!isRecord(armyDoc) || !asText(armyDoc.name)) {
      console.warn(`Skipping: no army name found.`);
      continue;
    }
    await collectMounts(armyDoc, mounts);
  }
  const mountCatalogue = await GameSystemFiles.getLibraryCatalogue(Libraries.Mounts);
  const newCatalogue = { catalogue: { ...mountCatalogue, sharedSelectionEntries: Array.from(mounts.values()) } };
  await GameSystemFiles.writeLibrary(Libraries.Mounts, newCatalogue);
}

main().catch((error: unknown) => {
  console.error("Failed to extract mounts:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});