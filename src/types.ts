import type { ProfileType, CharacteristicType, GameSystem, IConstraint } from "./types/nr.types";
import type { IArmyDoc, IRawRule, WeaponData } from "./types/opr.types";

export interface Army {
  name: string;
  uuid: string;
  path: string;
}

export interface Spell {
  name: string;
  effect: string;
  threshold: number;
}

export interface Model {
  Qua: string;
  Def: string;
  Tough: string;
}

export interface Weapon {
  Rng: string;
  ATK: string;
  AP: string;
  "Special Rules": string;
}

export interface ApiRule {
  id: string;
  name: string;
  description: string;
  [key: string]: any;
}

export interface FormattedRule {
  name: string;
  id: string;
  hidden: boolean;
  typeId: string;
  typeName: string;
  characteristics: SpecialRule[];
}
export interface SpecialRule {
  name: string;
  $text: string;
  typeId: string;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type JsonRecord = Record<string, unknown>;

/** A spell as it appears in the "spells" list of an army API file. */
export interface SpellInput {
  name: string;
  effect?: string;
  threshold?: string | number;
}

export interface Catalogue {
  [key: string]: unknown;
}

/** The profile type "Spells" with the two characteristic types we fill in. */
export interface SpellTypes {
  profileType: ProfileType;
  tokensType: CharacteristicType;
  descriptionType: CharacteristicType;
}

/** The library file as read from disk (or newly created). */
export interface Library {
  /** The whole JSON file. It is either { catalogue: ... } or the catalogue itself. */
  document: JsonRecord;
  catalogue: Catalogue;
}

// /** A weapon as it appears in an army API file. */
// export interface ApiWeapon {
//   name: string;
//   label?: string;
//   range?: number;
//   attacks?: number | string;
//   specialRules?: ApiRule[];
// }

/** The profile type "Weapon" with the four characteristics we fill in. */
export interface WeaponTypes {
  profileType: ProfileType;
  rangeType: CharacteristicType;
  attacksType: CharacteristicType;
  apType: CharacteristicType;
  rulesType: CharacteristicType;
}

/** One weapon, ready to be written: the values for the profile. */


/** A weapon found in an army file, and where it was found. */
export interface FoundWeapon {
  data: WeaponData;
  /** Armies that use this weapon, for the report. */
  armies: Set<string>;
}

/** What the run did, for the summary at the end. */
export interface Stats {
  armiesProcessed: number;
  weaponsFound: number;
  /** Existing weapons whose values changed. */
  updated: number;
  /** Existing weapons that were already up to date. */
  unchanged: number;
  added: number;
}

/** What the spell extraction run did, for the summary at the end. */
export interface SpellStats {
  armiesProcessed: number;
  spellsProcessed: number;
  updated: number;
  added: number;
}

export interface IUnitUpgrade {
  name: string;
  id: string;
  hidden: boolean;
  import: boolean;
  type: string;
  entryLinks?: IProfileLinkEntry[];
  infoLinks: IProfileLinkEntry[];
}

export interface IProfileLinkEntry {
  name: string;
  id: string;
  hidden: boolean;
  targetId: string;
  type: string;
  typeId: string;
  typeName: string;
  constraints?: IConstraint[]
}

export interface IGameSystem {
  GameSystem: GameSystem;
  SpecialRules: Library;
  Mounts: Library;
  WeaponSpecialRules: Library;
  Spells: Library;
  Weapons: Library;
  Upgrades: Library;
  ArmyMap: Map<string, IArmyDoc>;
  NewRecruitArmyMap: Map<string, JsonRecord>;
  OprRules: {
    rules: IRawRule[];
    traits: any[];
  };
}


export interface StoredEntry {
  id: string;
  name: string;
}
