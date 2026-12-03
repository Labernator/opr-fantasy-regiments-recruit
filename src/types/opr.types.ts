import type { OptionNode } from "../utils/WeaponCollectionUtils";

export interface ItemGain {
	id?: string | null;
	name: string;
	type: "ArmyBookItem";
	bases: { round: string; square: string } | null;
	content: (ArmyBookRule | WeaponGain)[];
	count: number;
	label?: string;
}

export interface IOprSpell {
	name: string;
	effect?: string;
	threshold?: string | number;
}

export interface ArmyBookRule {
	id: string;
	label?: string;
	name: string;
	type: "ArmyBookRule";
	rating?: number;
}

export interface WeaponGain {
	id: string | null;
	name: string;
	type: "ArmyBookWeapon";
	count: number;
	range: number;
	attacks: number;
	weaponId: string;
	specialRules: ArmyBookRule[];
	attacksMultiplier: number;
	label?: string;
	bases?: never;
}

export type UpgradeGain = WeaponGain | ItemGain | RuleGain;

export interface UpgradeOption {
	uid: string;
	id?: string;
	type: "ArmyBookUpgradeOption";
	label: string;
	gains: UpgradeGain[];
	costs: {
		cost?: number;
		unitId?: string;
	}[];
	
	parentSectionId?: string;
	parentSectionUid?: string;
	parentPackageUid?: string;
}

export interface UpgradeSection {
	id: string;
	uid: string;
	label?: string;
	type: "ArmyBookUpgradeSection";
	variant: "replace" | "upgrade";
	options: UpgradeOption[];
	parentPackageUid?: string;
	affects?: {
		type: "all" | "up to" | "exactly";
		value?: number;
	};
	select?: {
		type: "exactly" | "any";
		value?: number;
	};
	targets: string[];
	model?: boolean;
	isLowPrio?: boolean;
	isHeroUpgrade?: boolean;
}

export interface UpgradePackage {
	uid: string;
	hint: string;
	sections: UpgradeSection[];
	calcErrors: boolean;
	calcErrorReason: number;
}

export interface IArmyDoc {
		name: string;
		units: IOprUnit[];
		upgradePackages: UpgradePackage[];
		spells: IOprSpell[];
		specialRules: IRawArmyRule[];
}
export interface IOprUnit {
		id: string;
		name: string;
		size: number;
		cost: number;
		rules: RuleGain[];
		quality: string;
		defense: string;
		upgrades: string[];
		weapons: WeaponGain[];
		items: RuleGain[];
}

export interface RuleGain extends ArmyBookRule {
	label?: string;
	count?: number;
	bases?: never;
}

export interface WeaponData {
	/** Full name with stats, for example: Heavy Spear (A3, AP(1), Counter) */
	label: string;
	/** Short name, for example: Heavy Spear */
	name: string;
	range: string;
	attacks: string;
	ap: string;
	/** All special rules except AP, which has a characteristic of its own. */
	rules: RuleGain[];
	/** The rules as a text, for example: Counter, Rending */
	rulesText: string;
}

export const norm = (s: string) => s.trim().toLowerCase().replace(/s$/, "");   // "Halberds" -> "halberd"

export type Affects = NonNullable<UpgradeSection["affects"]>;

export interface ReplaceSet {
	affects: Affects;
	options: OptionNode[];
}

export interface WeaponGroup {
	base: WeaponGain;
	sets: ReplaceSet[];          // replaces `options`
}


export interface IRawRule {
	"id": string;
      "name": string;
      "description": string;
      "enabledGameSystems": number[] | null;
      "coreType": number;
      "displayCoreRuleForSystem": boolean;
}

export interface IRawArmyRule {
	      "id": string;
      "name": string;
      "aliasedRuleId": string | null;
      "description": string;
      "hasRating":boolean;
      "coreType": string | null;
      "targetType": number;
}