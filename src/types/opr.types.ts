export interface IOprItemGain {
	id?: string | null;
	name: string;
	type: "ArmyBookItem";
	bases: { round: string; square: string } | null;
	content: (IOprArmyBookRule | IOprWeaponGain)[];
	count: number;
	label?: string;
}

export interface IOprSpell {
	name: string;
	effect?: string;
	threshold?: string | number;
}

export interface IOprArmyBookRule {
	id: string;
	label?: string;
	name: string;
	type: "ArmyBookRule";
	rating?: number;
}

export interface IOprWeaponGain {
	id: string | null;
	name: string;
	type: "ArmyBookWeapon";
	count: number;
	range: number;
	attacks: number;
	weaponId: string;
	specialRules: IOprArmyBookRule[];
	attacksMultiplier: number;
	label?: string;
	bases?: never;
}

export type IOprUpgradeGain = IOprWeaponGain | IOprItemGain | IOprRuleGain;

export interface IOprUpgradeOption {
	uid: string;
	id?: string;
	type: "ArmyBookUpgradeOption";
	label: string;
	gains: IOprUpgradeGain[];
	costs: {
		cost?: number;
		unitId?: string;
	}[];
	
	parentSectionId?: string;
	parentSectionUid?: string;
	parentPackageUid?: string;
}

export interface IOprUpgradeSection {
	id: string;
	uid: string;
	label?: string;
	type: "ArmyBookUpgradeSection";
	variant: "replace" | "upgrade";
	options: IOprUpgradeOption[];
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

export interface IOprUpgradePackage {
	uid: string;
	hint: string;
	sections: IOprUpgradeSection[];
	calcErrors: boolean;
	calcErrorReason: number;
}

export interface IOprArmyDoc {
		name: string;
		units: IOprUnit[];
		upgradePackages: IOprUpgradePackage[];
		spells: IOprSpell[];
		specialRules: IOprArmyRule[];
}
export interface IOprUnit {
		id: string;
		name: string;
		size: number;
		cost: number;
		rules: IOprRuleGain[];
		quality: string;
		defense: string;
		upgrades: string[];
		weapons: IOprWeaponGain[];
		items: IOprRuleGain[];
}

export interface IOprRuleGain extends IOprArmyBookRule {
	label?: string;
	count?: number;
	bases?: never;
}


export interface IOprArmyRule {
	      "id": string;
      "name": string;
      "aliasedRuleId": string | null;
      "description": string;
      "hasRating":boolean;
      "coreType": string | null;
      "targetType": number;
}