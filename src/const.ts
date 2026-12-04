/** An army: its name, its uuid in Army Forge (OPR) and the path of its New Recruit catalogue. */
export interface IArmy {
    name: string;
    uuid: string;
    path: string;
}

export const Armies: IArmy[] = [
    { name: "Dragon Empire", uuid: "Lo39Hss3bevFj44V", path: "Dragon_Empire.json" },
    { name: "Dark Elves", uuid: "IKT625BeGZtF67EA", path: "Dark_Elves.json" },
    { name: "Vampiric Undead", uuid: "qABIfXYbYxmA75yL", path: "Vampiric_Undead.json" },
    { name: "High Elves", uuid: "bPAtRGFrpFfyAjLW", path: "High_Elves.json" },
    { name: "Chivalrous Kingdoms", uuid: "FF4UemWHh60T1VRq", path: "Chivalrous_Kingdoms.json"},
    { name: "Beastmen", uuid: "TciwNI3AOMXAM-dr", path: "Beastmen.json" },
    { name: "Dwarves", uuid: "RJDq2ZD7wjlAcUVB", path: "Dwarves.json" },
    { name: "Saurians", uuid: "BubhE1kUpgYbqZvW" , path: "Saurians.json"},
    { name: "Mummified Undead", uuid: "t-sIke2snonFSL6Q", path: "Mummified_Undead.json" },  
    { name: "Goblins", uuid: "q9BQlBp583ZuuOnQ", path: "Goblins.json"}
];

export enum Libraries {
    Spells = "Spells.json",
    Mounts = "Mounts.json",
    Weapons = "Weapons.json",
    Upgrades = "Upgrades.json",
    SpecialRules = "Special_Rules.json",
    WeaponSpecialRules = "Weapon_Special_Rules.json"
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
    "Min" = "min",
    "Max" = "max"
}