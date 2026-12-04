import type { ConstraintTypes, ProfileTypes, Types } from "../const";
import type { IJsonRecord } from "../utils";
import type { IOprRuleGain, IOprUpgradeSection, IOprWeaponGain } from "./opr.types";

export interface INrGameSystem {
	gameSystem: {
		id: string;
		profileTypes: INrProfileType[];
		categoryEntries: INrCategoryEntry[];
		sharedSelectionEntries: {
			"name": string;
			"id": string;
			"hidden": false,
			"import": true,
			"type": string;
			"constraints": [
				{
					"id": string;
					"field": string;
					"scope": string;
					"shared": true,
					"type": string;
					"value": 1
				}
			],
			"profiles": [
				{
					"name": string;
					"id": string;
					"hidden": false,
					"typeId": string;
					"typeName": "Special Rule",
					"characteristics": [
						{
							"name": string;
							"$text": string;
							"typeId": string;
						}
					]
				}
			]
		}[];
	}
}

export interface INrGameSystemLibraries {
	gameSystem: INrGameSystem;
	upgrades: Map<string, INrUnitUpgrade>;
	spells: Map<string, INrSpellBook>;
	weapons: Map<string, INrWeapon>;
	mounts: Map<string, INrUnitUpgrade>;
	specialRules: Map<string, INrSpecialRuleProfile>;
	weaponSpecialRules: Map<string, INrWeaponSpecialRuleProfile>;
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
	type: ConstraintTypes;
	value: number;
}

export interface INrOptionLink {
	"name": string;
	"id": string;
	"hidden": boolean;
	"import"?: boolean;
	"sortIndex": number;
	"targetId": string;
	"type": string;
	"costs": { "name": string; "typeId": string; "value": number; }[];
	"infoLinks"?: { "name": string; "id": string; "hidden": boolean; "targetId": string; "type": string; }[];
}

export interface INrModelModifier {
	"field": string;
	"type": string;
	"value": string;
	"conditions": [
		{
			"childId": string;
			"childName": string;
			"field": string;
			"includeChildSelections": boolean;
			"scope": string;
			"shared": boolean;
			"type": string;
			"value": number;
		}
	]
};

export interface INrCost { name: string; typeId: string; value: number; }

export interface INrEntryLink {
	name: string;
	id: string;
	hidden: boolean;
	import: boolean;
	sortIndex?: number;
	targetId: string;
	type: string;
	costs?: INrCost[];
	constraints?: INrConstraint[];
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
}

export interface INrSelectionEntryGroup {
	name: string;
	id: string;
	hidden: boolean;
	sortIndex: number;
	defaultSelectionEntryId?: string;
	constraints?: INrConstraint[];
	entryLinks: INrEntryLink[];
	selectionEntries?: INrSelectionEntry[];
}

export interface INrCondition {
	childId: string;
	field: "selections";
	scope: string;                       // "parent" | entry id
	shared: boolean;
	includeChildSelections: boolean;
	type: ConstraintTypes;
	value: number;
}

export interface INrModifier {
	type: "set";
	field: "hidden" | "name";
	value: boolean | string;
	conditions: INrCondition[];
}

export interface INrInfoLink {
	name: string;
	id: string;
	hidden: boolean;
	targetId: string;
	type: Types.Profile;
	modifiers?: INrModifier[];
}

export interface INrWeapon {
	"name": string;
	"id": string;
	"hidden": false;
	"import": true;
	"type": string;
	"constraints": INrConstraint[];
	"infoLinks"?: INrInfoLink[];
	"profiles": INrWeaponProfile[];
}

export interface INrProfile {
	"name": string;
	"id": string;
	"hidden": boolean,
	"typeId": string;
	"characteristics": INrWeaponCharacteristic[];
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

export interface INrWeaponCharacteristic {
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

/** A catalogue object of a book file, before its shape is checked. */
export interface INrCatalogue {
	[key: string]: unknown;
}

/** The library file as read from disk (or newly created). */
export interface INrLibrary {
	/** The whole JSON file. It is either { catalogue: ... } or the catalogue itself. */
	document: IJsonRecord;
	catalogue: INrCatalogue;
}

export interface INrUnitUpgrade {
	name: string;
	id: string;
	hidden: boolean;
	import: boolean;
	type: string;
	entryLinks?: INrProfileLink[];
	infoLinks: INrProfileLink[];
}

export interface INrProfileLink {
	name: string;
	id: string;
	hidden: boolean;
	targetId: string;
	type: string;
	typeId: string;
	typeName: string;
	constraints?: INrConstraint[]
}
