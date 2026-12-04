

export enum ProfileTypes {
    "Weapon" = "Weapon",
    "Spell" = "Spells",
    "SpecialRule" = "Special Rule",
    "WeaponSpecialRule" = "Weapon Special Rule"
}

export enum NrTypes {
    "Profile" = "profile",
    "SelectionEntry" = "selectionEntry",
    "Upgrade" = "upgrade"
}

export enum ConstraintTypes {
    "EqualTo" = "equalTo",
    "AtLeast" = "atLeast",
    "Min" = "min",
    "Max" = "max"
}

export enum ModifierTypes {
    "Set" = "set",
    "Multiply" = "multiply",
    "CumulativeAdd" = "cumulative-add",
    "Increment" = "increment"
}

/** Fixed IDs defined in the game system (opr-recruit.json). */
export const CostTypeIds = {
    Pts: "f61f-dea7-5994-4a92",
    Unit: "ad3a-b975-a0ff-de12",
} as const;

export const ProfileTypeIds = {
    Model: "2b92-21f0-d11f-c379",
    Unit: "f839-edd9-126a-4c7c",
    Weapon: "6c87-d500-88a9-391e",
    Spells: "1499-0c6d-eb35-8779",
    Items: "53ce-63e3-bc34-e4dd",
} as const;

export const CharacteristicTypeIds = {
    Qua: "a4b0-474d-784e-ef6d",
    Def: "71cd-3fd6-1491-f35f",
    Tough: "f189-96d1-49af-ec67",
    UnitSize: "708d-4f8f-54c2-9e2b",
    Rng: "fab9-2a51-bdac-23c6",
    Atk: "75d2-2272-05fb-9ced",
    Ap: "0a60-e782-a04a-e6ce",
    SpecialRules: "56a2-97e0-9760-25b7",
    SpellTokens: "3956-f433-3f2e-4074",
    Description: "f357-4082-566a-1f31",
    ItemSpecialRules: "575c-cebe-fdd4-10da",
} as const;

export const CategoryIds = {
    Heroes: "f2ae-b443-c942-7f64",
    CoreUnits: "8fa9-66b7-8347-6a5f",
    Artillery: "5332-8d00-ce6c-e97f",
    LightVehiclesSmallMonsters: "a368-e6d7-5986-0bde",
    VehiclesMonsters: "a395-b6d2-a116-4cdb",
    HeroesPer375Pts: "9ab5-461a-e290-bb98",
    UnitsPer150Pts: "9ab5-461a-e290-bb99",
} as const;

/** Shared selection entries of the game system. */
export const EntryIds = {
    Sergeant: "570b-0153-36f4-cc56",
    Musician: "92ce-43a9-4f82-639b",
    Banner: "ae85-f5fc-8220-4ce4",
} as const;
