import { writeFile } from "node:fs/promises";
import { JsonRecord } from "../types";
import { asText, isRecord } from "../utils";
import { IdGuard } from "../utils/IdUtilities";
import { GameSystemFiles } from "../utils/FileUtilities";
import { ArmyBookRule, IArmyDoc } from "../types/opr.types";
import path from "path";
import { collectSpecialRulesInfoGroup, getItemLabel } from "../utils/UnitCollectionUtils";
import { getUnitCategory, isCore } from "../checks/checks";
import { generateSelectionEntryGroups } from "../units/UpgradeOptions";
import { IEnhancedUnit, INrSelectionEntryGroup, INrUnitStats } from "../types/nr.types";
import { createWeaponEntries, formatWeaponOptions } from "../units/Weapons";

export function generateRuleName(entry: ArmyBookRule): string {
  if (!entry.rating) {
    return entry.name;
  }
  if (entry.name === "Armor") {
    return `${entry.name} (${entry.rating}+)`;
  }
  return `${entry.name} (${entry.rating})`;
}

const generateUnitSharedProfile = (name: string, refId: string, stats: INrUnitStats) => {
  return {
    "name": name,
    "id": refId,
    "hidden": false,
    "typeId": "2b92-21f0-d11f-c379",
    "typeName": "Model",
    "characteristics": [
      { "name": "Qua", "$text": `${stats.qua}+`, "typeId": "a4b0-474d-784e-ef6d" },
      { "name": "Def", "$text": `${stats.def}+`, "typeId": "71cd-3fd6-1491-f35f" },
      { "name": "Tough", "$text": `${stats.tough}`, "typeId": "f189-96d1-49af-ec67" }
    ]
  }
}

async function collectUnits(armyDoc: IArmyDoc, newRecruitArmyDoc: JsonRecord): Promise<void> {
  const gamesSystem = await GameSystemFiles.getGameSystem();

  const armyFactionCategory = gamesSystem.gameSystem.categoryEntries.find((entry) => entry.name === `Faction: ${armyDoc.name}`);
  if (!armyFactionCategory) {
    throw new Error(`${armyDoc.name} has no faction category`);
  }
  const units = armyDoc.units;
  const sharedProfiles = []
  const sharedSelectionEntries = [];
  const entryLinks = [];
  for (const unit of units) {
    const unitInfo: IEnhancedUnit = {
      name: unit.name,
      cost: unit.cost,
      size: unit.size,
      oprId: unit.id,
      items: await Promise.all(unit.items.map(async (item) => {
        const { upgrades } = await GameSystemFiles.getLibraryMaps();
        const itemLabel = getItemLabel(item);
        const libraryItem = upgrades.get(itemLabel);
        if (!libraryItem) {
          throw new Error(`Item with label ${itemLabel} not found.`);
        }
        return libraryItem;
      })),
      category: getUnitCategory(unit),
      upgrades: unit.upgrades.map((upg) => armyDoc.upgradePackages.find((upg2) => upg2.uid === upg)).flatMap((group) => group?.sections.filter((section) => section.variant === "upgrade")).filter((group) => group !== undefined),
      replaceOptions: unit.upgrades.map((upg) => armyDoc.upgradePackages.find((upg2) => upg2.uid === upg)).flatMap((group) => group?.sections.filter((section) => section.variant === "replace")).filter((group) => group !== undefined),
      weapons: unit.weapons,
      rules: unit.rules,
      stats: {
        def: unit.defense,
        qua: unit.quality,
        tough: unit.rules.find((rule) => rule.name === "Tough")?.rating || 1
      },
      refId: await IdGuard.makeId(`unit:${unit.name}:unitReferenceId`),
      coreMultiplierId: isCore(unit.size) ? await IdGuard.makeId(`unit:${unit.name}:unitSizeSelectionEntry:size2`) : undefined,
      profileRefId: await IdGuard.makeId(`unit:${unit.name}:unitProfileId`),
      army: armyDoc.name
    }
    let weaponEntries: INrSelectionEntryGroup[];
    const something = await formatWeaponOptions(unitInfo)
    weaponEntries = await createWeaponEntries(unitInfo, something);
    const selectionGroupEntries = await generateSelectionEntryGroups(unitInfo, weaponEntries);
    const entryLink = { "name": unitInfo.name, "id": await IdGuard.makeId(`unit:${unitInfo.name}:entryLink`), "hidden": false, "targetId": unitInfo.refId, "type": "selectionEntry" };
    const unitSharedSelectionEntries = {
      "name": unitInfo.name,
      "id": unitInfo.refId,
      "hidden": false,
      "import": true,
      "sortIndex": 1,
      "type": "unit",
      "categoryLinks": [
        { "name": armyFactionCategory.name, "id": await IdGuard.makeId(`unit:${unitInfo.name}:armyFactionCategory`), "hidden": false, "primary": false, "targetId": armyFactionCategory.id },
        { "name": unitInfo.category.displayName, "id": await IdGuard.makeId(`unit:${unitInfo.name}:categoryType`), "hidden": false, "primary": true, "targetId": unitInfo.category.id },
        { "name": "Units: 1 per 150 pts", "id": await IdGuard.makeId(`unit:${unitInfo.name}:unitper150Category`), "hidden": false, "primary": false, "targetId": "9ab5-461a-e290-bb99" },
        ...(unitInfo.category.displayName === "Heroes" ? [{ "name": "Heroes: 1 per 375 pts", "id": await IdGuard.makeId(`unit:${unitInfo.name}:sharedSelectionEntries`), "hidden": false, "primary": false, "targetId": "9ab5-461a-e290-bb98" }] : [])
      ],
      "infoGroups": await collectSpecialRulesInfoGroup(unitInfo),
      "constraints": [
        {
          "id": await IdGuard.makeId(`unit:${unitInfo.name}:unitConstraint:max2`),
          "field": "selections",
          "includeChildForces": true,
          "includeChildSelections": true,
          "scope": "roster",
          "shared": true,
          "type": "max",
          "value": 2
        },
        {
          "id": await IdGuard.makeId(`unit:${unitInfo.name}:unitConstraint:max35percent`),
          "field": "limit::f61f-dea7-5994-4a92",
          "includeChildSelections": true,
          "percentValue": true,
          "scope": "self",
          "shared": true,
          "type": "max",
          "value": 35
        }
      ],
      "profiles": [
        {
          "name": unitInfo.name,
          "id": await IdGuard.makeId(`unit:${unitInfo.name}:unitSizeProfile`),
          "hidden": false,
          "typeId": "f839-edd9-126a-4c7c",
          "typeName": "Unit",
          "characteristics": [{ "name": "Unit Size", "$text": `${unitInfo.size}`, "typeId": "708d-4f8f-54c2-9e2b" }],
          ...(isCore(unitInfo.size) ? {
            "modifiers": [
              {
                "field": "708d-4f8f-54c2-9e2b",
                "type": "multiply",
                "value": "2",
                "conditions": [
                  {
                    "childId": unitInfo.coreMultiplierId,
                    "childName": `${unitInfo.size * 2} ${unitInfo.name}`,
                    "field": "selections",
                    "includeChildSelections": true,
                    "scope": "parent",
                    "shared": true,
                    "type": "atLeast",
                    "value": 1
                  }
                ]
              }
            ]
          } : {})
        }
      ],
      "selectionEntryGroups": selectionGroupEntries
    }
    sharedProfiles.push(generateUnitSharedProfile(unitInfo.name, unitInfo.profileRefId, unitInfo.stats));
    sharedSelectionEntries.push(unitSharedSelectionEntries);
    entryLinks.push(entryLink);

  }
  newRecruitArmyDoc.entryLinks = entryLinks;
  newRecruitArmyDoc.sharedProfiles = sharedProfiles;
  newRecruitArmyDoc.sharedSelectionEntries = sharedSelectionEntries;
};

/** Runs the whole extraction: read, collect the weapons of every army, merge, write the library. */
async function main(): Promise<void> {

  const armyDoc = await GameSystemFiles.getRawArmy("Dark Elves");
  const newRecruitArmyDoc = await GameSystemFiles.getNewRecruitArmy("Dark Elves");

  if (!armyDoc || !newRecruitArmyDoc || !isRecord(armyDoc) || !asText(armyDoc.name)) {
    console.warn(`Skipping: no army name found.`);
    return;
  }
  const allArmies = await GameSystemFiles.getArmyMap();
  for (const army of allArmies.values()) {
    const newRecruitArmy = await GameSystemFiles.getNewRecruitArmy(army.name);
    if (!army || !newRecruitArmy || !isRecord(army) || !asText(army.name)) {
      console.warn(`Skipping: no army name found.`);
      return;
    }
    await collectUnits(army, newRecruitArmy);
    const newCatalogue = { catalogue: { ...newRecruitArmy } };
    //  await writeFile(path.resolve("mapped-armies/DarkElves.json"), `${JSON.stringify(newCatalogue, null, 2)}\n`, "utf8");
  }

  await collectUnits(armyDoc, newRecruitArmyDoc);
  const newCatalogue = { catalogue: { ...newRecruitArmyDoc } };
  await writeFile(path.resolve("mapped-armies/DarkElves.json"), `${JSON.stringify(newCatalogue, null, 2)}\n`, "utf8");
}

main().catch((error: unknown) => {
  console.error("Failed to extract upgrades:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
