import type { Army } from "./types";

export const Armies: Army[] = [
    { name: "Dragon Empire", uuid: "Lo39Hss3bevFj44V", path: "mapped-armies/Dragon_Empire.json" },
    { name: "Dark Elves", uuid: "IKT625BeGZtF67EA", path: "mapped-armies/Dragon_Empire.json" },
    { name: "Vampiric Undead", uuid: "qABIfXYbYxmA75yL", path: "mapped-armies/VampiricUndead.json" },
    { name: "High Elves", uuid: "bPAtRGFrpFfyAjLW", path: "mapped-armies/High_Elves.json" },
    { name: "Chivalrous Kingdoms", uuid: "FF4UemWHh60T1VRq", path: "mapped-armies/Chivalrous_Kingdoms.json"},
    { name: "Beastmen", uuid: "TciwNI3AOMXAM-dr", path: "mapped-armies/Beastmen.json" },
    { name: "Dwarves", uuid: "RJDq2ZD7wjlAcUVB", path: "mapped-armies/Dwarves.json" },
    { name: "Saurians", uuid: "BubhE1kUpgYbqZvW" , path: "mapped-armies/Saurians.json"},
    { name: "Mummified Undead", uuid: "t-sIke2snonFSL6Q", path: "mapped-armies/Mummified_Undead.json" },  
    { name: "Goblins", uuid: "q9BQlBp583ZuuOnQ", path: "mapped-armies/Goblins.json"}
];

export enum Libraries {
    Spells = "libraries/Spells.json",
    Mounts = "libraries/Mounts.json",
    Weapons = "libraries/Weapons.json",
    Upgrades = "libraries/Upgrades.json",
    SpecialRules = "libraries/Special_Rules.json",
    WeaponSpecialRules = "libraries/Weapon_Special_Rules.json"
}

export enum ProfileTypes {
    "Weapon" = "Weapon",
    "Spell" = "Spells",
    "SpecialRule" = "Special Rule",
    "WeaponSpecialRule" = "Weapon Special Rule"
}

export enum Types {
    "Profile" = "profile",
}

export enum ConstraintTypes {
    "EqualTo" = "equalTo",
    "AtLeast" = "atLeast",
    "Max" = "max"
}