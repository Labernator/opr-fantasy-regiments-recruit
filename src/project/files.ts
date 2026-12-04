import { readdirSync, readFileSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "path";
import type { INrGameSystem, INrGameSystemLibraries, INrLibrary, INrSpecialRuleProfile, INrSpellBook, INrUnitUpgrade, INrWeapon, INrWeaponSpecialRuleProfile } from "../nr/types";
import { isArmyDoc } from "../opr/guards";
import type { IOprArmyDoc } from "../opr/types";
import { Armies, Libraries } from "./config";
import type { IJsonRecord } from "./json";
import { asText, isRecord } from "./json";

/** Everything the scripts read at startup: the OPR army files and the New Recruit books. */
export interface IGameSystemData {
    GameSystem: INrGameSystem;
    SpecialRules: INrLibrary;
    Mounts: INrLibrary;
    WeaponSpecialRules: INrLibrary;
    Items: INrLibrary;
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
        ? Object.fromEntries(Object.keys(child).toSorted().map((key) => [key, child[key]]))
        : child);

/** All "id" values in a JSON value, with how often each one occurs. */
const countIds = (value: unknown, counts = new Map<string, number>()): Map<string, number> => {
    if (Array.isArray(value)) {
        value.forEach((child) => countIds(child, counts));
    } else if (isRecord(value)) {
        for (const [key, child] of Object.entries(value)) {
            if (key === "id" && typeof child === "string") {
                counts.set(child, (counts.get(child) ?? 0) + 1);
            } else {
                countIds(child, counts);
            }
        }
    }
    return counts;
};

/** Every book of the project: the game system, the libraries and the army catalogues. */
const allBookPaths = (): string[] => ["opr-recruit.json", ...Object.values(Libraries), ...Armies.map((army) => army.path)];

/**
 * Throws when an id of the new book content is used twice in it, or is already used in another book.
 * The book's own file is left out: its old version holds the same ids, because ids are made from stable keys.
 * Books that are written in the same batch (newBooks) are compared by their new content, not by their old file.
 */
async function assertUniqueIds(filePath: string, content: IJsonRecord, newBooks = new Map<string, IJsonRecord>()): Promise<void> {
    const newIds = countIds(content);
    const clashes = [...newIds].filter(([, count]) => count > 1).map(([id]) => `${id} (twice in ${filePath})`);
    for (const otherPath of allBookPaths().filter((other) => path.resolve(other) !== path.resolve(filePath))) {
        const otherIds = countIds(newBooks.get(path.resolve(otherPath)) ?? JSON.parse(await readFile(otherPath, "utf8")));
        clashes.push(...[...newIds.keys()].filter((id) => otherIds.has(id)).map((id) => `${id} (also in ${otherPath})`));
    }
    if (clashes.length > 0) {
        throw new Error(`${filePath}: not written, ${clashes.length} id clash(es):\n  ${clashes.join("\n  ")}`);
    }
}

/**
 * Writes a game system or catalogue file, and increases its revision when its content changed.
 *
 * New Recruit uses the revision to tell whether a book changed, so every changed book needs a
 * higher one. A book whose content did not change is not written at all, and keeps its revision.
 * A changed book is only written when none of its ids is used twice or in another book.
 */
export async function writeBook(filePath: string, content: IJsonRecord, newBooks?: Map<string, IJsonRecord>): Promise<void> {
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

    await assertUniqueIds(filePath, content, newBooks);
    newRoot.revision = oldRevision + 1;
    await writeFile(filePath, `${JSON.stringify(content, null, 2)}\n`, "utf8");
    console.log(`${filePath}: written, revision ${oldRevision} -> ${newRoot.revision}`);
}

/** Reads all project files. Synchronous: the scripts can do nothing before the data is loaded anyway. */
/**
 * Writes several books that are generated together (the armies). Ids are checked against the new content of the
 * other books of the batch, so an id that moves from one book to another in this run is not reported as a clash.
 */
export async function writeBooks(books: { filePath: string; content: IJsonRecord }[]): Promise<void> {
    const newBooks = new Map(books.map((book) => [path.resolve(book.filePath), book.content]));
    for (const book of books) {
        await writeBook(book.filePath, book.content, newBooks);
    }
}

export function readGameSystemFiles(): IGameSystemData {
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
    const items = path.resolve(Libraries.Items);
    // army directories read
    const rawArmyFiles = readdirSync(rawArmiesDir).filter((file) => file.toLowerCase().endsWith(".json")).toSorted();
    // file reads
    const GameSystem = JSON.parse(readFileSync(gameSystem, "utf8"));
    const SpecialRules = JSON.parse(readFileSync(specialRules, "utf8"));
    const Mounts = JSON.parse(readFileSync(mounts, "utf8"));
    const WeaponSpecialRules = JSON.parse(readFileSync(weaponSpecialRules, "utf8"));
    const Spells = JSON.parse(readFileSync(spells, "utf8"));
    const Weapons = JSON.parse(readFileSync(weapons, "utf8"));
    const Upgrades = JSON.parse(readFileSync(upgrades, "utf8"));
    const Items = JSON.parse(readFileSync(items, "utf8"));

    const ArmyMap = new Map<string, IOprArmyDoc>();
    for (const file of rawArmyFiles) {
        const armyDoc: unknown = JSON.parse(readFileSync(path.join(rawArmiesDir, file), "utf8"));
        if (!isArmyDoc(armyDoc) || !armyDoc.name) {
            console.warn(`Skipping ${file}: no army name found.`);
        } else {
            ArmyMap.set(asText(armyDoc.name), armyDoc);
        }
    }
    const NewRecruitArmyMap = new Map<string, IJsonRecord>();
    // The root folder also holds other JSON files (package.json, ...), so the armies are read from the list in const.ts.
    for (const { path: file } of Armies) {
        const armyDoc: unknown = JSON.parse(readFileSync(path.resolve(file), "utf8")).catalogue;
        if (!isRecord(armyDoc) || !armyDoc.name) {
            console.warn(`Skipping ${file}: no army name found.`);
        } else {
            NewRecruitArmyMap.set(asText(armyDoc.name), armyDoc);
        }
    }
    return { GameSystem, SpecialRules, Mounts, WeaponSpecialRules, Spells, Weapons, Upgrades, Items, ArmyMap, NewRecruitArmyMap };
}

export class GameSystemFiles {
    private static instance: GameSystemFiles | undefined;
    private pData: IGameSystemData;
    private constructor(private readonly projectData: IGameSystemData) {
        this.pData = projectData;
    }

    /** Loads all project files once and shares the result across static accessors. */
    private static getInstance(): GameSystemFiles {
        this.instance ??= new GameSystemFiles(readGameSystemFiles());
        return this.instance;
    }

    static getGameSystem(): IGameSystemData["GameSystem"] {
        const gameSystemData = this.getInstance().pData.GameSystem;
        return gameSystemData;
    }

    static getSpecialRules(): INrSpecialRuleProfile[] {
        const specialRulesData = this.getInstance().pData.SpecialRules;
        return specialRulesData.catalogue.sharedProfiles as INrSpecialRuleProfile[];
    }

    private static getSpecialRulesMap(): Map<string, INrSpecialRuleProfile> {
        const specialRules = this.getSpecialRules();
        const specialRulesMap = new Map<string, INrSpecialRuleProfile>();
        for (const rule of specialRules) {
            specialRulesMap.set(rule.name, rule);
        }
        return specialRulesMap;
    }
    static getMountsCatalogue(): IJsonRecord {
        const mounts = this.getInstance().pData.Mounts;
        return mounts.catalogue;
    }

    static getMounts(): INrUnitUpgrade[] {
        const mounts = this.getMountsCatalogue().sharedSelectionEntries || [];
        return mounts as INrUnitUpgrade[];
    }

    static getMountsMap(): Map<string, INrUnitUpgrade> {
        const mounts = this.getMounts();
        const mountsMap = new Map<string, INrUnitUpgrade>();
        for (const mount of mounts) {
            mountsMap.set(mount.name, mount);
        }
        return mountsMap;
    }

    static getItemsCatalogue(): IJsonRecord {
        const items = this.getInstance().pData.Items;
        return items.catalogue;
    }

    static getItems(): INrUnitUpgrade[] {
        const items = this.getItemsCatalogue().sharedSelectionEntries || [];
        return items as INrUnitUpgrade[];
    }

    private static getItemsMap(): Map<string, INrUnitUpgrade> {
        const items = this.getItems();
        const itemsMap = new Map<string, INrUnitUpgrade>();
        for (const item of items) {
            itemsMap.set(item.name, item);
        }
        return itemsMap;
    }

    static getUpgradesCatalogue(): IJsonRecord {
        const upgrades = this.getInstance().pData.Upgrades;
        return upgrades.catalogue;
    }

    static getUpgrades(): INrUnitUpgrade[] {
        const upgrades = this.getUpgradesCatalogue().sharedSelectionEntries || [];
        return upgrades as INrUnitUpgrade[];
    }

    private static getUpgradesMap(): Map<string, INrUnitUpgrade> {
        const upgrades = this.getUpgrades();
        const upgadesMap = new Map<string, INrUnitUpgrade>();
        for (const upgrade of upgrades) {
            upgadesMap.set(upgrade.name, upgrade);
        }
        return upgadesMap;
    }

    static getWeaponSpecialRulesCatalogue(): IJsonRecord {
        const weaponRules = this.getInstance().pData.WeaponSpecialRules;
        return weaponRules.catalogue;
    }

    static getWeaponSpecialRules(): INrWeaponSpecialRuleProfile[] {
        const weaponRules = this.getWeaponSpecialRulesCatalogue().sharedProfiles || [];
        return weaponRules as INrWeaponSpecialRuleProfile[];
    }

    private static getWeaponSpecialRulesMap(): Map<string, INrWeaponSpecialRuleProfile> {
        const weaponRules = this.getWeaponSpecialRules();
        const weaponRulesMap = new Map<string, INrWeaponSpecialRuleProfile>();
        for (const weaponRule of weaponRules) {
            weaponRulesMap.set(weaponRule.name, weaponRule);
        }
        return weaponRulesMap;
    }

    static getSpells(): INrSpellBook[] {
        const spellsData = this.getInstance().pData.Spells;
        return spellsData.catalogue.sharedInfoGroups as INrSpellBook[];
    }

    static getSpellsMap(): Map<string, INrSpellBook> {
        const spells = this.getSpells();
        const spellsMap = new Map<string, INrSpellBook>();
        for (const spell of spells) {
            spellsMap.set(spell.name, spell);
        }
        return spellsMap;
    }

    static getWeapons(): INrWeapon[] {
        const weaponsData = this.getInstance().pData.Weapons;
        return weaponsData.catalogue.sharedSelectionEntries as INrWeapon[];
    }

    static getWeaponsMap(): Map<string, INrWeapon> {
        const weapons = this.getWeapons();
        const weaponsMap = new Map<string, INrWeapon>();
        for (const weapon of weapons) {
            weaponsMap.set(weapon.name, weapon);
        }
        return weaponsMap;
    }

    static getArmyMap(): IGameSystemData["ArmyMap"] {
        return this.getInstance().pData.ArmyMap;
    }

    static getRawArmy(name: string): IOprArmyDoc | undefined {
        return this.getInstance().pData.ArmyMap.get(name);
    }

    static getNewRecruitArmy(name: string): IJsonRecord | undefined {
        return this.getInstance().pData.NewRecruitArmyMap.get(name);
    }

    static getLibraryMaps(): INrGameSystemLibraries {
        return {
            GameSystem: this.getGameSystem(),
            Items: this.getItemsMap(),
            Mounts: this.getMountsMap(),
            SpecialRules: this.getSpecialRulesMap(),
            Spells: this.getSpellsMap(),
            Upgrades: this.getUpgradesMap(),
            Weapons: this.getWeaponsMap(),
            WeaponSpecialRules: this.getWeaponSpecialRulesMap(),
            Armies: this.getInstance().pData.NewRecruitArmyMap,
        };
    }
    static getLibraryCatalogue(library: Libraries): IJsonRecord {
        const pData = this.getInstance().pData;
        const libraryData = {
            [Libraries.Spells]: pData.Spells,
            [Libraries.Mounts]: pData.Mounts,
            [Libraries.Weapons]: pData.Weapons,
            [Libraries.Upgrades]: pData.Upgrades,
            [Libraries.Items]: pData.Items,
            [Libraries.SpecialRules]: pData.SpecialRules,
            [Libraries.WeaponSpecialRules]: pData.WeaponSpecialRules
        }[library];
        return libraryData.catalogue;
    }
    static async writeLibrary(library: Libraries, catalogueContent: IJsonRecord): Promise<void> {
        await writeBook(library, catalogueContent);
    }

}
