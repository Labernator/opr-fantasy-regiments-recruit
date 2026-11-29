import { ProfileTypes } from "../const";
import { IProfileLinkEntry, IUnitUpgrade, StoredEntry } from "../types";
import { RuleGain, UpgradeSection, WeaponGain } from "./opr.types";

export interface GameSystem {
  gameSystem: {
    id: string;
    profileTypes: ProfileType[];
    categoryEntries: CategoryEntry[];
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

export interface GameSystemLibraries {
  gameSystem: GameSystem;
  upgrades: Map<string, IUnitUpgrade>;
  spells: Map<string, INrSpellBook>;
  weapons: Map<string, INrWeapon>;
  mounts: Map<string, IUnitUpgrade>;
  specialRules: Map<string, StoredEntry>;
}

export interface ProfileType {
  id: string;
  name: string;
  characteristicTypes?: CharacteristicType[];
}

export interface CharacteristicType {
  id: string;
  name: string;
}

export interface CategoryEntry {
  id: string;
  name: string;
  hidden: boolean;
}

export interface IConstraint {
  id: string;
  field: string;
  includeChildSelections: boolean;
  scope: string;
  shared: boolean;
  type: string;
  value: number;
}

export interface IEntryLink {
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

export interface IModelModifier {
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

export interface INrConstraint {
  id: string;
  field: string;
  scope: string;
  shared: boolean;
  type: string;
  value: number;
}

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
  type: "equalTo" | "atLeast";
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
  type: "profile";
  modifiers?: INrModifier[];
}

export interface INrWeapon {
  "name": string;
  "id": string;
  "hidden": false;
  "import": true;
  "type": string;
  "constraints": INrCondition[];
  "infoLinks": INrInfoLink[];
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

export interface IEnhancedUnit {
  name: string;
  cost: number;
  size: number;
  items: IUnitUpgrade[];
  category: { displayName: string; id: string; };
  upgrades: UpgradeSection[];
  replaceOptions: UpgradeSection[];
  weapons: WeaponGain[];
  rules: RuleGain[];
  stats: INrUnitStats,
  oprId: string;
  refId: string;
  coreMultiplierId?: string;
  profileRefId: string;
  army: string;
}
