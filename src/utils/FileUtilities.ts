import path from "path";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { asText, isArmyDoc, isRecord } from "../utils";
import type { IUnitUpgrade, Catalogue, IGameSystem, JsonRecord, StoredEntry} from "../types";
import { FormattedRule, WeaponTypes, Spell, IProfileLinkEntry } from "../types";
import type { IArmyDoc, IRawRule } from "../types/opr.types";
import type { INrWeapon, GameSystemLibraries, INrSpellBook, INrSpecialRuleProfile, INrWeaponSpecialRuleProfile } from "../types/nr.types";
import { INrSpellProfile } from "../types/nr.types";
import { Armies, Libraries } from "../const";

/** The root of a book file: the "gameSystem" or the "catalogue" object, which holds the revision. */
const getBookRoot = (book: unknown): JsonRecord | undefined => {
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
export async function writeBook(filePath: string, content: JsonRecord): Promise<void> {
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

export async function readGameSystemFiles(): Promise<IGameSystem> {
    // paths
    const gameSystem = path.resolve("opr-recruit.json");
    const rawArmiesDir = path.resolve("opr-armies");
    const mappedArmiesDir = path.resolve("mapped-armies");
    const mounts = path.resolve("libraries/Mounts.json");
    const specialRules = path.resolve("libraries/Special_Rules.json");
    const weaponSpecialRules = path.resolve("libraries/Weapon_Special_Rules.json");
    const spells = path.resolve("libraries/Spells.json");
    const weapons = path.resolve("libraries/Weapons.json");
    const upgrades = path.resolve("libraries/Upgrades.json");
    const oprRulesPath = path.resolve("opr-libraries/opr-rules.json");
    // army directories read
    const rawArmyFiles = (await readdir(rawArmiesDir)).filter((file) => file.toLowerCase().endsWith(".json")).sort();
    const mappedArmyFiles = (await readdir(mappedArmiesDir)).filter((file) => file.toLowerCase().endsWith(".json")).sort();
    // file reads
    const GameSystem = JSON.parse(await readFile(gameSystem, 'utf-8'));
    const SpecialRules = JSON.parse(await readFile(specialRules, 'utf-8'));
    const Mounts = JSON.parse(await readFile(mounts, 'utf-8'));
    const WeaponSpecialRules = JSON.parse(await readFile(weaponSpecialRules, 'utf-8'));
    const OprRules = JSON.parse(await readFile(oprRulesPath, 'utf-8'));
    const Spells = JSON.parse(await readFile(spells, 'utf-8'));
    const Weapons = JSON.parse(await readFile(weapons, 'utf-8'));
    const Upgrades = JSON.parse(await readFile(upgrades, 'utf-8'));
    
    const ArmyMap = new Map<string, IArmyDoc>();
    for (const file of rawArmyFiles) {
        const armyDoc: unknown = JSON.parse(await readFile(path.join(rawArmiesDir, file), "utf8"));
        if (!isArmyDoc(armyDoc) || !armyDoc.name) {
            console.warn(`Skipping ${file}: no army name found.`);
        } else {
            ArmyMap.set(asText(armyDoc.name), armyDoc);
        }
    }
    const NewRecruitArmyMap = new Map<string, JsonRecord>();
    for (const file of mappedArmyFiles){
        const armyDoc: unknown = JSON.parse(await readFile(path.join(mappedArmiesDir, file), "utf8")).catalogue;
        if (!isRecord(armyDoc) || !armyDoc.name) {
            console.warn(`Skipping ${file}: no army name found.`);
        } else {
            NewRecruitArmyMap.set(asText(armyDoc.name), armyDoc);
        }
    }
    return { GameSystem, SpecialRules, Mounts, WeaponSpecialRules, Spells, Weapons, Upgrades, ArmyMap, NewRecruitArmyMap, OprRules };
}

export class GameSystemFiles {
    private static instancePromise: Promise<GameSystemFiles> | undefined;
    private pData: IGameSystem;
    private constructor(private readonly projectData: IGameSystem) {
        this.pData = projectData;
    }

    /** Loads all project files once and shares the result across static accessors. */
    private static getInstance(): Promise<GameSystemFiles> {
        if (!this.instancePromise) {
            this.instancePromise = readGameSystemFiles().then((projectData) => new GameSystemFiles(projectData));
        }

        return this.instancePromise;
    }

    static async getGameSystem(): Promise<IGameSystem["GameSystem"]> {
        const gameSystemData = (await this.getInstance()).pData.GameSystem;
        return gameSystemData;
    }

    static async getOprRules(): Promise<IRawRule[]> {
        const oprRulesData = (await this.getInstance()).pData.OprRules;
        return oprRulesData.rules;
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
    static async getMountsCatalogue(): Promise<Catalogue> {
        const mounts = (await this.getInstance()).pData.Mounts;
        return mounts.catalogue;
    }

    static async getMounts(): Promise<IUnitUpgrade[]> {
        const mounts = (await this.getMountsCatalogue()).sharedSelectionEntries || [];
        return mounts as IUnitUpgrade[];
    }

    static async getMountsMap(): Promise<Map<string, IUnitUpgrade>> {
        const mounts = await this.getMounts();
        const mountsMap = new Map<string, IUnitUpgrade>();
        for (const mount of mounts) {
            mountsMap.set(mount.name, mount);
        }
        return mountsMap;
    }

    static async getUpgradesCatalogue(): Promise<Catalogue> {
        const upgrades = (await this.getInstance()).pData.Upgrades;
        return upgrades.catalogue;
    }

    static async getUpgrades(): Promise<IUnitUpgrade[]> {
        const upgrades = (await this.getUpgradesCatalogue()).sharedSelectionEntries || [];
        return upgrades as IUnitUpgrade[];
    }

    private static async getUpgradesMap(): Promise<Map<string, IUnitUpgrade>> {
        const upgrades = await this.getUpgrades();
        const upgadesMap = new Map<string, IUnitUpgrade>();
        for (const upgrade of upgrades) {
            upgadesMap.set(upgrade.name, upgrade);
        }
        return upgadesMap;
    }

    static async getWeaponSpecialRulesCatalogue(): Promise<Catalogue> {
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

    static async getArmyMap(): Promise<IGameSystem["ArmyMap"]> {
        return (await this.getInstance()).pData.ArmyMap;
    }

    static async getRawArmy(name: string): Promise<IArmyDoc | undefined> {
        return (await this.getInstance()).pData.ArmyMap.get(name);
    }

    static async getNewRecruitArmy(name: string): Promise<JsonRecord | undefined> {
        return (await this.getInstance()).pData.NewRecruitArmyMap.get(name);
    }

    static async getLibraryMaps(): Promise<GameSystemLibraries> {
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
    static async getLibraryCatalogue(library: Libraries): Promise<Catalogue> {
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
    static async writeLibrary(library: Libraries, catalogueContent: JsonRecord): Promise<void> {
        await writeBook(library, catalogueContent);
    }
      
}
