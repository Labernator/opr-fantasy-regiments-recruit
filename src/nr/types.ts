import type { IOprRuleGain, IOprUpgradeSection, IOprWeaponGain } from "../opr/types";
import type { IJsonRecord } from "../project/json";
import type { ConstraintTypes, ModifierTypes, ProfileTypes } from "./constants";

export interface INrGameSystem {
	gameSystem: {
		id: string;
		profileTypes: INrProfileType[];
		categoryEntries: INrCategoryEntry[];
		sharedSelectionEntries: {
			name: string;
			id: string;
			hidden: boolean;
			import: boolean;
			type: string;
			constraints: INrConstraint[];
			profiles: INrSpecialRuleProfile[];
		}[];
	};
}

export interface INrGameSystemLibraries {
	GameSystem: INrGameSystem;
	Items: Map<string, INrUnitUpgrade>;
	Mounts: Map<string, INrUnitUpgrade>;
	SpecialRules: Map<string, INrSpecialRuleProfile>;
	Spells: Map<string, INrSpellBook>;
	Upgrades: Map<string, INrUnitUpgrade>;
	Weapons: Map<string, INrWeapon>;
	WeaponSpecialRules: Map<string, INrWeaponSpecialRuleProfile>;
	Armies: Map<string, IJsonRecord>;
}

export interface INrProfileType {
	id: string;
	name: string;
	characteristicTypes?: INrCharacteristicType[];
}

export interface INrCharacteristicType {
	id: string;
	name: string;
}

export interface INrCategoryEntry {
	id: string;
	name: string;
	hidden: boolean;
}

export interface INrConstraint {
	id: string;
	field: string;
	includeChildSelections?: boolean;
	scope: string;
	shared: boolean;
	type: `${ConstraintTypes}`;
	value: number;
}

export interface INrCost { name: string; typeId: string; value: number; }

/** What every link has. Used as it is for info links (to a profile or an info group). */
export interface INrLink {
	name: string;
	id: string;
	hidden: boolean;
	targetId: string;
	type: string;
	modifiers?: INrModifier[];
}

/** A link to a selection entry, with what a selection can carry: costs, constraints, its own info links. */
export interface INrEntryLink extends INrLink {
	import?: boolean;
	sortIndex?: number;
	costs?: INrCost[];
	constraints?: INrConstraint[];
	infoLinks?: INrLink[];
	entryLinks?: INrEntryLink[]; // entries that come with this one
}

export interface INrSelectionEntry {
	name: string;
	id: string;
	hidden: boolean;
	import: boolean;
	sortIndex: number;
	type: "upgrade";
	costs: INrCost[];
	entryLinks?: INrEntryLink[];
	selectionEntryGroups?: INrSelectionEntryGroup[];
	constraints?: INrConstraint[];
	modifiers?: INrModifier[];
}

export interface INrSelectionEntryGroup {
	name: string;
	id: string;
	hidden: boolean;
	sortIndex: number;
	defaultSelectionEntryId?: string;
	constraints?: INrConstraint[];
	entryLinks?: INrEntryLink[];
	selectionEntries?: INrSelectionEntry[];
}

export interface INrCondition {
	childId: string;
	childName?: string;
	field: string;
	scope: string;                       // "parent" | entry id
	shared: boolean;
	includeChildSelections?: boolean;
	type: `${ConstraintTypes}`;
	value: number;
}

/** Changes a field (a cost, a characteristic, a name, ...), always or only when its conditions are met. */
export interface INrModifier {
	type: `${ModifierTypes}`;
	field: string;
	value: string | number | boolean;
	affects?: string;
	repeats?: unknown[];
	conditions?: INrCondition[];
}

export interface INrWeapon {
	"name": string;
	"id": string;
	"hidden": false;
	"import": true;
	"type": string;
	"constraints": INrConstraint[];
	"infoLinks"?: INrLink[];
	"profiles": INrWeaponProfile[];
}

export interface INrProfile {
	"name": string;
	"id": string;
	"hidden": boolean,
	"typeId": string;
	"characteristics": INrCharacteristic[];
}

export interface INrWeaponProfile extends INrProfile {
	"typeName": ProfileTypes.Weapon;
}

export interface INrSpellProfile extends INrProfile {
	"typeName": ProfileTypes.Spell;
}

export interface INrSpecialRuleProfile extends INrProfile {
	"typeName": ProfileTypes.SpecialRule;
}

export interface INrWeaponSpecialRuleProfile extends INrProfile {
	"typeName": ProfileTypes.WeaponSpecialRule;
}
export interface INrSpellBook {
	"id": string;
	"name": string;
	"hidden": boolean;
	"profiles": INrSpellProfile[];
}

export interface INrCharacteristic {
	"name": string;
	"$text": string;
	"typeId": string;
}

export interface INrUnitStats {
	def: string;
	qua: string;
	tough: number;
}

export interface INrEnhancedUnit {
	name: string;
	/** "Army:Unit": unit names repeat between armies ("Champion"), so ids are made from this, not from the name. */
	key: string;
	cost: number;
	size: number;
	items: INrUnitUpgrade[];
	category: { displayName: string; id: string; };
	upgrades: IOprUpgradeSection[];
	replaceOptions: IOprUpgradeSection[];
	weapons: IOprWeaponGain[];
	rules: IOprRuleGain[];
	stats: INrUnitStats,
	oprId: string;
	refId: string;
	coreMultiplierId?: string;
	profileRefId: string;
	army: string;
}

/** A library file as read from disk: its catalogue, before its shape is checked. */
export interface INrLibrary {
	catalogue: IJsonRecord;
}

export interface INrUnitUpgrade {
	name: string;
	id: string;
	hidden: boolean;
	import: boolean;
	type: string;
	entryLinks?: INrEntryLink[];
	infoLinks: INrLink[];
}
