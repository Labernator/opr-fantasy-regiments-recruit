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
    { name: "Chivalrous Kingdoms", uuid: "FF4UemWHh60T1VRq", path: "Chivalrous_Kingdoms.json" },
    { name: "Beastmen", uuid: "TciwNI3AOMXAM-dr", path: "Beastmen.json" },
    { name: "Dwarves", uuid: "RJDq2ZD7wjlAcUVB", path: "Dwarves.json" },
    { name: "Saurians", uuid: "BubhE1kUpgYbqZvW", path: "Saurians.json" },
    { name: "Mummified Undead", uuid: "t-sIke2snonFSL6Q", path: "Mummified_Undead.json" },
    { name: "Goblins", uuid: "q9BQlBp583ZuuOnQ", path: "Goblins.json" },
    { name: "Havoc Warriors", uuid: "PGxKcq4R571OtwqD", path: "Havoc_Warriors.json" },
    { name: "Ogres", uuid: "lpRj9EBwROpO1um7", path: "Ogres.json" },
    { name: "Orcs", uuid: "AQSDPFVL1DiNNnSU", path: "Orcs.json" },
];

export enum Libraries {
    Spells = "Spells.json",
    Items = "Items.json",
    Mounts = "Mounts.json",
    Weapons = "Weapons.json",
    Upgrades = "Upgrades.json",
    SpecialRules = "Special_Rules.json",
    WeaponSpecialRules = "Weapon_Special_Rules.json"
}
