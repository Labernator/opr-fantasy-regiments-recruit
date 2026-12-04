import path from "path";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { asText, isArmyDoc, isRecord } from "../utils";
import type { IJsonRecord } from "../utils";
import type { IOprArmyDoc } from "../types/opr.types";
import type { INrUnitUpgrade, INrCatalogue, INrGameSystem, INrLibrary, INrWeapon, INrGameSystemLibraries, INrSpellBook, INrSpecialRuleProfile, INrWeaponSpecialRuleProfile } from "../types/nr.types";
import { Armies, Libraries } from "../const";

/** Everything the scripts read at startup: the OPR army files and the New Recruit books. */
export interface IGameSystemData {
    GameSystem: INrGameSystem;
    SpecialRules: INrLibrary;
    Mounts: INrLibrary;
    WeaponSpecialRules: INrLibrary;
    Spells: INrLibrary;
    Weapons: INrLibrary;
    Upgrades: INrLibrary;
    ArmyMap: Map<string, IOprArmyDoc>;
    NewRecruitArmyMap: Map<string, IJsonRecord>;
}

/** The root of a book file: the "gameSystem" or the "catalogue" object, which holds the revision. */
const getBookRoot = (book: unknown): IJsonRecord | undefined => {
    if (!isRecord(book)) {
        return undefined;
    }
    const root = book.gameSystem ?? book.catalogue;
    return isRecord(root) ? root : undefined;
};

/** JSON with sorted keys, so that two books with the same content compare equal whatever their key order. */
const canonicalJson = (value: unknown): string => JSON.stringify(value, (_key, child: unknown) =>
    isRecord(child) && !Array.isArray(child)
        ? Object.fromEntries(Object.keys(child).sort().map((key) => [key, child[key]]))
        : child);

/**
 * Writes a game system or catalogue file, and increases its revision when its content changed.
 *
 * New Recruit uses the revision to tell whether a book changed, so every changed book needs a
 * higher one. A book whose content did not change is not written at all, and keeps its revision.
 */
export async function writeBook(filePath: string, content: IJsonRecord): Promise<void> {
    const newRoot = getBookRoot(content);
    if (!newRoot) {
        throw new Error(`${filePath}: not a book, it has no "gameSystem" or "catalogue" object.`);
    }

    let oldBook: unknown;
    try {
        oldBook = JSON.parse(await readFile(filePath, "utf8"));
    } catch {
        oldBook = undefined; // a new file
    }
    const oldRoot = getBookRoot(oldBook);
    const oldRevision = typeof oldRoot?.revision === "number" ? oldRoot.revision : 0;

    if (oldRoot) {
        newRoot.revision = oldRevision;
        if (canonicalJson(content) === canonicalJson(oldBook)) {
            console.log(`${filePath}: unchanged, revision ${oldRevision}`);
            return;
        }
    }

    newRoot.revision = oldRevision + 1;
    await writeFile(filePath, `${JSON.stringify(content, null, 2)}\n`, "utf8");
    console.log(`${filePath}: written, revision ${oldRevision} -> ${newRoot.revision}`);
}

export async function readGameSystemFiles(): Promise<IGameSystemData> {
    // paths
    const gameSystem = path.resolve("opr-recruit.json");
    const rawArmiesDir = path.resolve("opr-armies");
    // All books are in the root folder: New Recruit only reads the top level of a GitHub repository.
    const mounts = path.resolve(Libraries.Mounts);
    const specialRules = path.resolve(Libraries.SpecialRules);
    const weaponSpecialRules = path.resolve(Libraries.WeaponSpecialRules);
    const spells = path.resolve(Libraries.Spells);
    const weapons = path.resolve(Libraries.Weapons);
    const upgrades = path.resolve(Libraries.Upgrades);
    // army directories read
    const rawArmyFiles = (await readdir(rawArmiesDir)).filter((file) => file.toLowerCase().endsWith(".json")).sort();
    // file reads
    const GameSystem = JSON.parse(await readFile(gameSystem, 'utf-8'));
    const SpecialRules = JSON.parse(await readFile(specialRules, 'utf-8'));
    const Mounts = JSON.parse(await readFile(mounts, 'utf-8'));
    const WeaponSpecialRules = JSON.parse(await readFile(weaponSpecialRules, 'utf-8'));
    const Spells = JSON.parse(await readFile(spells, 'utf-8'));
    const Weapons = JSON.parse(await readFile(weapons, 'utf-8'));
    const Upgrades = JSON.parse(await readFile(upgrades, 'utf-8'));
    
    const ArmyMap = new Map<string, IOprArmyDoc>();
    for (const file of rawArmyFiles) {
        const armyDoc: unknown = JSON.parse(await readFile(path.join(rawArmiesDir, file), "utf8"));
        if (!isArmyDoc(armyDoc) || !armyDoc.name) {
            console.warn(`Skipping ${file}: no army name found.`);
        } else {
            ArmyMap.set(asText(armyDoc.name), armyDoc);
        }
    }
    const NewRecruitArmyMap = new Map<string, IJsonRecord>();
    // The root folder also holds other JSON files (package.json, ...), so the armies are read from the list in const.ts.
    for (const { path: file } of Armies) {
        const armyDoc: unknown = JSON.parse(await readFile(path.resolve(file), "utf8")).catalogue;
        if (!isRecord(armyDoc) || !armyDoc.name) {
            console.warn(`Skipping ${file}: no army name found.`);
        } else {
            NewRecruitArmyMap.set(asText(armyDoc.name), armyDoc);
        }
    }
    return { GameSystem, SpecialRules, Mounts, WeaponSpecialRules, Spells, Weapons, Upgrades, ArmyMap, NewRecruitArmyMap };
}

export class GameSystemFiles {
    private static instancePromise: Promise<GameSystemFiles> | undefined;
    private pData: IGameSystemData;
    private constructor(private readonly projectData: IGameSystemData) {
        this.pData = projectData;
    }

    /** Loads all project files once and shares the result across static accessors. */
    private static getInstance(): Promise<GameSystemFiles> {
        if (!this.instancePromise) {
            this.instancePromise = readGameSystemFiles().then((projectData) => new GameSystemFiles(projectData));
        }

        return this.instancePromise;
    }

    static async getGameSystem(): Promise<IGameSystemData["GameSystem"]> {
        const gameSystemData = (await this.getInstance()).pData.GameSystem;
        return gameSystemData;
    }

    static async getSpecialRules(): Promise<INrSpecialRuleProfile[]> {
        const specialRulesData = (await this.getInstance()).pData.SpecialRules;
        return specialRulesData.catalogue.sharedProfiles as INrSpecialRuleProfile[];
    }

    private static async getSpecialRulesMap(): Promise<Map<string, INrSpecialRuleProfile>> {
        const specialRules = await this.getSpecialRules();
        const specialRulesMap = new Map<string, INrSpecialRuleProfile>();
        for (const rule of specialRules) {
            specialRulesMap.set(rule.name, rule);
        }
        return specialRulesMap;
    }
    static async getMountsCatalogue(): Promise<INrCatalogue> {
        const mounts = (await this.getInstance()).pData.Mounts;
        return mounts.catalogue;
    }

    static async getMounts(): Promise<INrUnitUpgrade[]> {
        const mounts = (await this.getMountsCatalogue()).sharedSelectionEntries || [];
        return mounts as INrUnitUpgrade[];
    }

    static async getMountsMap(): Promise<Map<string, INrUnitUpgrade>> {
        const mounts = await this.getMounts();
        const mountsMap = new Map<string, INrUnitUpgrade>();
        for (const mount of mounts) {
            mountsMap.set(mount.name, mount);
        }
        return mountsMap;
    }

    static async getUpgradesCatalogue(): Promise<INrCatalogue> {
        const upgrades = (await this.getInstance()).pData.Upgrades;
        return upgrades.catalogue;
    }

    static async getUpgrades(): Promise<INrUnitUpgrade[]> {
        const upgrades = (await this.getUpgradesCatalogue()).sharedSelectionEntries || [];
        return upgrades as INrUnitUpgrade[];
    }

    private static async getUpgradesMap(): Promise<Map<string, INrUnitUpgrade>> {
        const upgrades = await this.getUpgrades();
        const upgadesMap = new Map<string, INrUnitUpgrade>();
        for (const upgrade of upgrades) {
            upgadesMap.set(upgrade.name, upgrade);
        }
        return upgadesMap;
    }

    static async getWeaponSpecialRulesCatalogue(): Promise<INrCatalogue> {
        const weaponRules = (await this.getInstance()).pData.WeaponSpecialRules;
        return weaponRules.catalogue;
    }

    static async getWeaponSpecialRules(): Promise<INrWeaponSpecialRuleProfile[]> {
        const weaponRules = (await this.getWeaponSpecialRulesCatalogue()).sharedProfiles || [];
        return weaponRules as INrWeaponSpecialRuleProfile[];
    }

    private static async getWeaponSpecialRulesMap(): Promise<Map<string, INrWeaponSpecialRuleProfile>> {
        const weaponRules = await this.getWeaponSpecialRules();
        const weaponRulesMap = new Map<string, INrWeaponSpecialRuleProfile>();
        for (const weaponRule of weaponRules) {
            weaponRulesMap.set(weaponRule.name, weaponRule);
        }
        return weaponRulesMap;
    }

    static async getSpells(): Promise<INrSpellBook[]> {
        const spellsData = (await this.getInstance()).pData.Spells;
        return spellsData.catalogue.sharedInfoGroups as INrSpellBook[];
    }

    static async getSpellsMap(): Promise<Map<string, INrSpellBook>> {
        const spells = await this.getSpells();
        const spellsMap = new Map<string, INrSpellBook>();
        for (const spell of spells) {
            spellsMap.set(spell.name, spell);
        }
        return spellsMap;
    }

    static async getWeapons(): Promise<INrWeapon[]> {
        const weaponsData = (await this.getInstance()).pData.Weapons;
        return weaponsData.catalogue.sharedSelectionEntries as INrWeapon[];
    }

    static async getWeaponsMap(): Promise<Map<string, INrWeapon>> {
        const weapons = await this.getWeapons();
        const weaponsMap = new Map<string, INrWeapon>();
        for (const weapon of weapons) {
            weaponsMap.set(weapon.name, weapon);
        }
        return weaponsMap;
    }

    static async getArmyMap(): Promise<IGameSystemData["ArmyMap"]> {
        return (await this.getInstance()).pData.ArmyMap;
    }

    static async getRawArmy(name: string): Promise<IOprArmyDoc | undefined> {
        return (await this.getInstance()).pData.ArmyMap.get(name);
    }

    static async getNewRecruitArmy(name: string): Promise<IJsonRecord | undefined> {
        return (await this.getInstance()).pData.NewRecruitArmyMap.get(name);
    }

    static async getLibraryMaps(): Promise<INrGameSystemLibraries> {
        return {
            gameSystem: await this.getGameSystem(),
            upgrades: await this.getUpgradesMap(),
            spells: await this.getSpellsMap(),
            weapons: await this.getWeaponsMap(),
            mounts: await this.getMountsMap(),
            specialRules: await this.getSpecialRulesMap(),
            weaponSpecialRules: await this.getWeaponSpecialRulesMap(),
        };
    }
    static async getLibraryCatalogue(library: Libraries): Promise<INrCatalogue> {
        const pData = (await this.getInstance()).pData;
        const libraryData = {
            [Libraries.Spells]: pData.Spells,
            [Libraries.Mounts]: pData.Mounts,
            [Libraries.Weapons]: pData.Weapons,
            [Libraries.Upgrades]: pData.Upgrades,
            [Libraries.SpecialRules]: pData.SpecialRules,
            [Libraries.WeaponSpecialRules]: pData.WeaponSpecialRules
        }[library];
        return libraryData.catalogue;
    }
    static async writeLibrary(library: Libraries, catalogueContent: IJsonRecord): Promise<void> {
        await writeBook(library, catalogueContent);
    }
      
}
