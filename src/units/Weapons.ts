import type { INrUnitUpgrade } from "../types/nr.types";
import type { INrEnhancedUnit } from "../types/nr.types";
import type { IOprItemGain, IOprRuleGain, IOprWeaponGain } from "../types/opr.types";
import { GameSystemFiles } from "../utils/FileUtilities";
import { IdGuard } from "../utils/IdUtilities";

interface IReplaceEntry {
    id: string;
    name: string;
    profileId: string;
    profileName: string;
    cost: number;
    targets: IReplaceEntry[];
    optionId?: string; // gains from the same option share this id
    replaceOne?: boolean; // this option replaces only one weapon of the target
}

// --- output ---

// an entry without a price, e.g. the entry that gets replaced
interface IReplaceTarget {
    id: string;
    name: string;
    profileId: string;
    profileName: string;
    replaceOneOptions?: IReplacementEntry[]; // only present when there are any
}

// an entry that can be chosen instead of its target
interface IReplacementEntry extends IReplaceTarget {
    cost: number;
    options?: IReplaceOption[]; // replacements of this replacement, only present when there are any
}

interface IReplaceBundle {
    name: string;
    cost: number;
    entries: IReplaceBundleEntry[]; // everything this option adds
}

type IReplaceOption = IReplacementEntry | IReplaceBundle;

// [entry that gets replaced, ...things it can be replaced with]
type IReplaceGroup = [IReplaceTarget, ...IReplaceOption[]];

// plain entry, or a group [entry, ...replacements] when it can be replaced
type IReplaceBundleEntry = IReplaceTarget | IReplaceGroup;

// --- internal, only used while building ---

interface IBuildNode {
    id: string;
    name: string;
    profileId: string;
    profileName: string;
    cost: number;
    options?: IBuildChoice[];
    replaceOneOptions?: IBuildChoice[];
}

type IBuildChoice = IBuildNode | IReplaceBundle;


const normalize = (name: string) =>
    name.toLowerCase()
        .trim()
        .split(/\s+/)
        .map(weapon => (weapon.length > 3 && !weapon.endsWith("ss") ? weapon.replace(/s$/, "") : weapon))
        .join(" ");

const resolveGain = async (gain: IOprWeaponGain | IOprItemGain | IOprRuleGain) => {
    const { weapons, upgrades } = await GameSystemFiles.getLibraryMaps();
    const foundWeapon = weapons.get(gain.label || gain.name);
    if (foundWeapon) {
        return {
            id: foundWeapon.id,
            name: foundWeapon.name,
            profileId: foundWeapon.profiles[0].id || "",
            profileName: foundWeapon.profiles[0].name || "",
        };
    }
    const foundUpgrade = upgrades.get(gain.label || gain.name);
    if (foundUpgrade) {
        return {
            id: foundUpgrade.id,
            name: foundUpgrade.name,
            profileId: foundUpgrade.entryLinks && foundUpgrade.entryLinks[0].targetId || "",
            profileName: foundUpgrade.entryLinks && foundUpgrade.entryLinks[0].name || ""
        };
    }
    throw new Error(`No gain found with name ${gain.label || gain.name}`);
};

const formatItem = (item: INrUnitUpgrade) => {
    return {
        id: item.id,
        name: item.name,
        profileId: item.id,
        profileName: item.name.substring(0, item.name.indexOf("(")),
        cost: 0,
        targets: []
    }
}
export const formatWeaponOptions = async (unit: INrEnhancedUnit): Promise<IReplaceGroup> => {

    const baseWeapons = await Promise.all(unit.weapons.map(async (baseWeapon) => {
        const gain = await resolveGain(baseWeapon);
        return { ...gain, cost: 0, targets: [] }
    }));
    const gainedWeapons: IReplaceEntry[] = [...baseWeapons, ...unit.items.map((item) => formatItem(item))];
    const sections = unit.replaceOptions ?? [];
    // collect gained weapons
    for (const section of sections) {
        const targets: IReplaceEntry[] = [];
        for (const target of section.targets) {
            const foundTarget = gainedWeapons.find((gain) => normalize(gain.profileName) === normalize(target));
            if (!foundTarget) {
                throw new Error(`No target found with name ${target}`);
            }
            targets.push(foundTarget);
        }
        for (const option of section.options) {
            for (const gain of option.gains) {
                const resolvedGain = await resolveGain(gain)
                gainedWeapons.push({ ...resolvedGain, cost: option.costs[0].cost || 0, targets: targets, optionId: option.uid, ...(section.affects?.type === "exactly" && section.affects?.value === 1 ? { replaceOne: true } : {}) });
            }
        }
    }
    return buildReplaceTree(gainedWeapons);
}
const isBundle = (choice: IBuildChoice): choice is IReplaceBundle => {
    return "entries" in choice;
};

export function buildReplaceTree(entries: IReplaceEntry[]): IReplaceGroup {
    const nodeByEntry = new Map<IReplaceEntry, IBuildNode>();

    // 1. one node per entry, without options for now
    for (const entry of entries) {
        nodeByEntry.set(entry, {
            id: entry.id,
            name: entry.name,
            profileId: entry.profileId,
            profileName: entry.profileName,
            cost: entry.cost,
        });
    }

    const getNode = (entry: IReplaceEntry): IBuildNode => {
        const node = nodeByEntry.get(entry);
        if (!node) {
            throw new Error(`No node found for entry ${entry.name}`);
        }
        return node;
    };


    const toTarget = (node: IBuildNode): IReplaceTarget => {
        const target: IReplaceTarget = {
            id: node.id,
            name: node.name,
            profileId: node.profileId,
            profileName: node.profileName,
        };
        if (node.replaceOneOptions) {
            target.replaceOneOptions = node.replaceOneOptions.map((choice) => toOption(choice));
        }
        return target;
    };

    const toOption = (choice: IBuildChoice): IReplaceOption => {
        if (isBundle(choice)) {
            return choice;
        }

        const entry: IReplacementEntry = { ...toTarget(choice), cost: choice.cost };
        if (choice.options) {
            entry.options = choice.options.map((nestedChoice) => toOption(nestedChoice));
        }
        return entry;
    };

    const addChoice = (parentNode: IBuildNode, choice: IBuildChoice, replaceOne: boolean) => {
        if (replaceOne) {
            parentNode.replaceOneOptions = [...(parentNode.replaceOneOptions ?? []), choice];
            return;
        }
        parentNode.options = [...(parentNode.options ?? []), choice];
    };

    const createBundleEntry = (node: IBuildNode): IReplaceBundleEntry => {
        if (!node.options) {
            return toTarget(node);
        }
        return createGroup(node);
    };

    // [entry without cost and options, ...its replacements]
    const createGroup = (node: IBuildNode): IReplaceGroup => {
        const replacements = (node.options ?? []).map((choice) => toOption(choice));
        return [toTarget(node), ...replacements];
    };

    // 2. collect the gains of each option
    const entriesByOptionId = new Map<string, IReplaceEntry[]>();
    for (const entry of entries) {
        if (!entry.optionId) {
            continue; // base weapon or item
        }
        const optionEntries = entriesByOptionId.get(entry.optionId) ?? [];
        optionEntries.push(entry);
        entriesByOptionId.set(entry.optionId, optionEntries);
    }

    // 3. attach each option below its parent
    const pendingBundles: { bundle: IReplaceBundle; optionEntries: IReplaceEntry[] }[] = [];
    for (const optionEntries of entriesByOptionId.values()) {
        const parentEntry = optionEntries[0].targets[0];
        if (!parentEntry) {
            continue;
        }

        const parentNode = getNode(parentEntry);
        let choice: IBuildChoice;

        if (optionEntries.length === 1) {
            choice = getNode(optionEntries[0]);
        } else {
            const bundle: IReplaceBundle = {
                name: optionEntries.map((entry) => entry.name).join(", "),
                cost: optionEntries[0].cost, // every gain carries the full option cost
                entries: [], // filled in step 4
            };
            pendingBundles.push({ bundle, optionEntries });
            choice = bundle;
        }

        addChoice(parentNode, choice, optionEntries[0].replaceOne === true);
    }

    // 4. all options are attached now, so the entries can be created
    for (const { bundle, optionEntries } of pendingBundles) {
        bundle.entries = optionEntries.map((entry) => createBundleEntry(getNode(entry)));
    }

    // 5. every replaceable base entry becomes a group
    return entries
        .filter((entry) => entry.targets.length === 0)
        .map((entry) => getNode(entry))
        .filter((node) => node.options !== undefined || node.replaceOneOptions !== undefined)
        .map((node) => createGroup(node))[0];
}
type IGroupMember = IReplaceTarget | IReplaceOption;

export const isBundled = (option: IGroupMember | IBuildChoice): option is IReplaceBundle => {
    return "entries" in option;
};

// the first element of a group is the default entry, so it has no cost
const getCost = (member: IGroupMember): number => {
    return "cost" in member ? member.cost : 0;
};

export const isGroup = (entry: IReplaceBundleEntry): entry is IReplaceGroup => {
    return Array.isArray(entry);
};


/**
 * A "replace one" option that gives several things ("Dragon Glaive (...), Trample (Impact(1))") becomes a
 * shared entry of the catalogue, with a link to each of them. The option itself then links to that entry,
 * just like a single option links to its weapon.
 */
const createSharedBundleEntry = async (unit: INrEnhancedUnit, bundle: IReplaceBundle) => {
    const key = `${unit.name}:weapon:replaceOneBundle:${bundle.name}`;
    return {
        "name": bundle.name,
        "id": await IdGuard.makeId(key),
        "hidden": false,
        "import": true,
        "type": "upgrade",
        "entryLinks": await Promise.all(bundle.entries.map(async (entry, idx) => {
            if (isGroup(entry)) {
                throw new Error(`${unit.name}: "${bundle.name}" gives "${entry[0].name}", which has options of its own. That is not supported in a "replace one" option.`);
            }
            return {
                "name": entry.name,
                "id": await IdGuard.makeId(`${key}:link:${entry.name}`),
                "hidden": false,
                "import": true,
                "sortIndex": idx,
                "targetId": entry.id,
                "type": "selectionEntry",
            };
        })),
    };
};

/**
 * Creates the weapon group of a unit. Entries that the group needs, but which have to live at the top of the
 * catalogue (the shared entries of combined "replace one" options), are added to sharedSelectionEntries.
 */
export const createWeaponEntries = async (unit: INrEnhancedUnit, nodes: IReplaceGroup, sharedSelectionEntries: unknown[]) => {
    if (!nodes || nodes.length < 1) {
        return [];
    }
    const selectionEntries = []
    const entryLinks = [];
    for (const [index, node] of nodes.entries()) {
        const selEntryGrps = [];
        if (!isBundled(node)) {
            const hasReplaceOnes = node.replaceOneOptions && node.replaceOneOptions.length > 0;
            const replaceOneEntryLinks = [];
            if (node.replaceOneOptions && node.replaceOneOptions.length > 0) {
                for (const oneOption of node.replaceOneOptions) {
                    if (isBundled(oneOption)) {
                        const sharedEntry = await createSharedBundleEntry(unit, oneOption);
                        sharedSelectionEntries.push(sharedEntry);
                        replaceOneEntryLinks.push({
                            "name": oneOption.name,
                            "id": await IdGuard.makeId(`${unit.name}:weapon:replaceOneOption:${oneOption.name}`),
                            "hidden": false,
                            "import": true,
                            "targetId": sharedEntry.id,
                            "type": "selectionEntry",
                            "costs": [{ "name": "pts", "typeId": "f61f-dea7-5994-4a92", "value": oneOption.cost }],
                        });
                        continue;
                    }
                    replaceOneEntryLinks.push(
                        {
                            "name": oneOption.name,
                            "id": await IdGuard.makeId(`${unit.name}:weapon:replaceOneOption:${oneOption.name}`),
                            "hidden": false,
                            "import": true,
                            "targetId": oneOption.id,
                            "type": "selectionEntry",
                            "costs": [{ "name": "pts", "typeId": "f61f-dea7-5994-4a92", "value": oneOption.cost }],
                            "modifiers": [
                                {
                                    "affects": "profiles.Weapon",
                                    "field": "name",
                                    "type": "set",
                                    "value": `1x ${oneOption.profileName}`,
                                }
                            ]
                        });
                }
            }

            entryLinks.push({
                "name": node.name,
                "id": await IdGuard.makeId(`${unit.name}:weapon:${node.name}`),
                "hidden": false,
                "import": true,
                "sortIndex": index,
                "targetId": node.id,
                "type": "selectionEntry",
                "costs": [{ "name": "pts", "typeId": "f61f-dea7-5994-4a92", "value": getCost(node) }],
                ...(hasReplaceOnes ? {
                    "entryLinks": replaceOneEntryLinks
                } : {}),
                ...(unit.coreMultiplierId ? {
                    "modifiers": [
                        {
                            "field": "f61f-dea7-5994-4a92",
                            "type": "multiply",
                            "value": 2,
                            "conditions": [{ "childId": unit.coreMultiplierId, "childName": `${unit.size * 2} ${unit.name}`, "field": "selections", "scope": "parent", "shared": true, "type": "atLeast", "value": 1 }]
                        },
                        {
                            "affects": "profiles.Weapon",
                            "field": "name",
                            "type": "set",
                            "value": `${unit.size}x ${node.profileName}`,
                            "conditions": [{ "childId": unit.coreMultiplierId, "childName": `${unit.size} ${unit.name}`, "field": "selections", "scope": "parent", "shared": true, "type": "equalTo", "value": 0 }]
                        },
                        {
                            "affects": "profiles.Weapon",
                            "field": "name",
                            "type": "set",
                            "value": `${unit.size * 2}x ${node.profileName}`,
                            "conditions": [{ "childId": unit.coreMultiplierId, "childName": `${unit.size * 2} ${unit.name}`, "field": "selections", "scope": "parent", "shared": true, "type": "equalTo", "value": 1 }]
                        },
                        ...(replaceOneEntryLinks?.length > 0 ? replaceOneEntryLinks.map((replace) => {
                            return {
                                "affects": "profiles.Weapon",
                                "field": "name",
                                "type": "set",
                                "value": `${(unit.size) - 1}x ${node.profileName}`,
                                "conditions": [
                                    { "childId": unit.coreMultiplierId, "childName": `${unit.size} ${unit.name}`, "field": "selections", "scope": "parent", "shared": true, "type": "equalTo", "value": 0 },
                                    { "childId": replace.id, "childName": replace.name, "includeChildSelections": true, "field": "selections", "scope": "parent", "shared": true, "type": "equalTo", "value": 1 }
                                ]
                            }
                        }) : []),
                        ...(replaceOneEntryLinks?.length > 0 ? replaceOneEntryLinks.map((replace) => {
                            return {
                                "affects": "profiles.Weapon",
                                "field": "name",
                                "type": "set",
                                "value": `${(unit.size * 2) - 1}x ${node.profileName}`,
                                "conditions": [
                                    { "childId": unit.coreMultiplierId, "childName": `${unit.size * 2} ${unit.name}`, "field": "selections", "scope": "parent", "shared": true, "type": "equalTo", "value": 1 },
                                    { "childId": replace.id, "childName": replace.name, "includeChildSelections": true, "field": "selections", "scope": "parent", "shared": true, "type": "equalTo", "value": 1 }
                                ]
                            }
                        }) : [])
                    ]
                } : {})
            });

            continue;
        }
        const selectionEntryLinks = [];
        for (const [idx, entry] of node.entries.entries()) {
            if (isGroup(entry)) {
                const nestedEntryLinks = [];
                for (const [i, option] of entry.entries()) {
                    if (!isBundled(option)) {
                        nestedEntryLinks.push({
                            "name": option.name,
                            "id": await IdGuard.makeId(`${unit.name}:weapon:${option.name}`),
                            "hidden": false,
                            "import": true,
                            "sortIndex": i,
                            "targetId": option.id,
                            "type": "selectionEntry",
                            "costs": [{ "name": "pts", "typeId": "f61f-dea7-5994-4a92", "value": getCost(option) }],
                            "constraints": [
                                { "id": await IdGuard.makeId(`${unit.name}:weapon:${option.name}:max`), "field": "selections", "scope": "parent", "shared": true, "type": "max", "value": 1 }
                            ],
                            ...(unit.coreMultiplierId ? {
                                "modifiers": [
                                    {
                                        "field": "f61f-dea7-5994-4a92",
                                        "type": "multiply",
                                        "value": 2,
                                        "conditions": [{ "childId": unit.coreMultiplierId, "childName": `${unit.size * 2} ${unit.name}`, "field": "selections", "scope": "parent", "shared": true, "type": "atLeast", "value": 1 }]
                                    },
                                    {
                                        "affects": "profiles.Weapon",
                                        "field": "name",
                                        "type": "set",
                                        "value": `${unit.size}x ${option.profileName}`,
                                        "conditions": [{ "childId": unit.coreMultiplierId, "childName": `${unit.size * 2} ${unit.name}`, "field": "selections", "scope": "parent", "shared": true, "type": "equalTo", "value": 0 }]
                                    },
                                    {
                                        "affects": "profiles.Weapon",
                                        "field": "name",
                                        "type": "set",
                                        "value": `${unit.size * 2}x ${option.profileName}`,
                                        "conditions": [{ "childId": unit.coreMultiplierId, "childName": `${unit.size * 2} ${unit.name}`, "field": "selections", "scope": "parent", "shared": true, "type": "equalTo", "value": 1 }]
                                    }
                                ]
                            } : {})
                        });
                        continue;
                    }
                }
                selEntryGrps.push({
                    "name": entry[0].profileName,
                    "id": await IdGuard.makeId(`${unit.name}:weapon:${entry[0].profileName}`),
                    "defaultSelectionEntryId": nestedEntryLinks[0].id,
                    "hidden": false,
                    "sortIndex": idx,
                    "constraints": [
                        { "id": await IdGuard.makeId(`${unit.name}:weapon:${entry[0].profileName}:min`), "field": "selections", "scope": "parent", "shared": true, "type": "min", "value": 1 },
                        { "id": await IdGuard.makeId(`${unit.name}:weapon:${entry[0].profileName}:max`), "field": "selections", "scope": "parent", "shared": true, "type": "max", "value": 1 }
                    ],
                    "entryLinks": nestedEntryLinks
                });
            } else {
                selectionEntryLinks.push({
                    "name": entry.name,
                    "id": await IdGuard.makeId(`${unit.name}:weapon:${entry.name}`),
                    "hidden": false,
                    "import": true,
                    "sortIndex": index,
                    "targetId": entry.id,
                    "type": "selectionEntry",
                    "costs": [{ "name": "pts", "typeId": "f61f-dea7-5994-4a92", "value": 0 }],
                    ...(unit.coreMultiplierId ? {
                        "modifiers": [
                            {
                                "field": "f61f-dea7-5994-4a92",
                                "type": "multiply",
                                "value": 2,
                                "conditions": [{ "childId": unit.coreMultiplierId, "childName": `${unit.size * 2} ${unit.name}`, "field": "selections", "scope": "parent", "shared": true, "type": "atLeast", "value": 1 }]
                            },
                            {
                                "affects": "profiles.Weapon",
                                "field": "name",
                                "type": "set",
                                "value": `${unit.size}x ${entry.profileName}`,
                                "conditions": [{ "childId": unit.coreMultiplierId, "childName": `${unit.size * 2} ${unit.name}`, "field": "selections", "scope": `${unit.refId}`, "shared": true, "type": "equalTo", "value": 0 }]
                            },
                            {
                                "affects": "profiles.Weapon",
                                "field": "name",
                                "type": "set",
                                "value": `${unit.size * 2}x ${entry.profileName}`,
                                "conditions": [{ "childId": unit.coreMultiplierId, "childName": `${unit.size * 2} ${unit.name}`, "field": "selections", "scope": `${unit.refId}`, "shared": true, "type": "equalTo", "value": 1 }]
                            }
                        ]
                    } : {}),
                    "constraints": [
                        { "id": await IdGuard.makeId(`${unit.name}:weapon:${entry.profileName}:min`), "field": "selections", "scope": "parent", "shared": true, "type": "min", "value": 1 },
                        { "id": await IdGuard.makeId(`${unit.name}:weapon:${entry.profileName}:max`), "field": "selections", "scope": "parent", "shared": true, "type": "max", "value": 1 }
                    ],
                });
            }
        }
        const selectionEntry = {
            "name": node.name,
            "id": await IdGuard.makeId(`${unit.name}:weaponSelectionGrp:${node.name}`),
            "hidden": false,
            "import": true,
            "sortIndex": index + 1,
            "type": "upgrade",
            "costs": [{ "name": "pts", "typeId": "f61f-dea7-5994-4a92", "value": node.cost }],
            ...(selectionEntryLinks && selectionEntryLinks.length > 0 ? { "entryLinks": selectionEntryLinks } : {}),
            "selectionEntryGroups": selEntryGrps,
            ...(unit.coreMultiplierId ? {
                "modifiers": [
                    {
                        "field": "f61f-dea7-5994-4a92",
                        "type": "multiply",
                        "value": 2,
                        "conditions": [{ "childId": unit.coreMultiplierId, "childName": `${unit.size * 2} ${unit.name}`, "field": "selections", "scope": "parent", "shared": true, "type": "atLeast", "value": 1 }]
                    }
                ]
            } : {})
        }
        selectionEntries.push(selectionEntry)
    }

    return [
        {
            "name": "Weapons",
            "id": await IdGuard.makeId(`${unit.name}:weapons`),
            "hidden": false,
            "sortIndex": 1,
            "defaultSelectionEntryId": nodes[0].id,
            "constraints": [
                {
                    "id": await IdGuard.makeId(`${unit.name}:weapons:constraint:min`),
                    "field": "selections",
                    "scope": "parent",
                    "shared": true,
                    "type": "min",
                    "value": 1
                },
                {
                    "id": await IdGuard.makeId(`${unit.name}:weapons:constraint:max`),
                    "field": "selections",
                    "scope": "parent",
                    "shared": true,
                    "type": "max",
                    "value": 1
                }
            ],
            ...(entryLinks && entryLinks.length > 0 ? { "entryLinks": entryLinks } : {}),
            "selectionEntries": selectionEntries
        },
    ]
}