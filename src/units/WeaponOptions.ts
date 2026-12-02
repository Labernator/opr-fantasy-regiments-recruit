import type { IEnhancedUnit, INrEntryLink, INrSelectionEntryGroup } from "../types/nr.types";
import type { UpgradeSection, UpgradeGain, UpgradeOption, Affects, ItemGain, WeaponGain } from "../types/opr.types";
import { norm } from "../types/opr.types";
import { isWeapon } from "../utils";
import { GameSystemFiles } from "../utils/FileUtilities";
import { IdGuard } from "../utils/IdUtilities";
import type { OptionNode, WeaponGroup, ReplaceSet } from "../utils/WeaponCollectionUtils";
import { buildLabel } from "../utils/WeaponUtils";


const costFor = (weaponOption: UpgradeOption): number => (weaponOption.costs[0])?.cost ?? 0;

const getNestedWeapons = (gains: UpgradeGain[]) => {
    const weaponGains = []
    for (const gain of gains) {
        if (isWeapon(gain)) {
            weaponGains.push(gain);
        } else {
            const content = (gain as ItemGain).content;
            if (isWeapon(content[0]))
                weaponGains.push({ ...content[0], label: buildLabel(content[0]) });
        }
    }
    return weaponGains;
};

const expand = (unit: IEnhancedUnit, weaponOption: UpgradeOption, path: Set<string>, targetWeaponMap: Map<string, UpgradeSection[]>): OptionNode => {
    // const weapons = o.gains.filter(isWeapon);
    const weapons = getNestedWeapons(weaponOption.gains);
    if (weapons.length !== weaponOption.gains.length)
        console.warn(`${unit.name}: option "${weaponOption.label}" has non-weapon gains that are ignored`);

    const nested: Record<string, OptionNode[]> = {};
    for (const g of weapons) {
        const k = norm(g.name);
        if (path.has(k)) {
            continue;
        }                                      // cycle guard
        const secs = (targetWeaponMap.get(k) ?? []).filter(s => !s.options.includes(weaponOption));
        if (!secs.length) {
            continue;
        }
        nested[g.name] = secs
            .flatMap(s => s.options)
            .map(opt => expand(unit, opt, new Set([...path, k]), targetWeaponMap));
    }
    return { option: weaponOption, weapons, pts: costFor(weaponOption), nested };
};

// type FormattedReplaceOptions = {
//     target: string;
//     options: Option[];
// }

// "Hand Weapons" and "Hand Weapon" -> "hand weapon"
const normalize = (name: string) =>
    name
        .toLowerCase()
        .trim()
        .split(/\s+/)
        .map(word => (word.length > 3 && !word.endsWith("ss") ? word.replace(/s$/, "") : word))
        .join(" ");

type TargetKind = "weapon" | "item" | "rule" | "unknown";
type TargetRef = { kind: TargetKind; name: string; label: string };

// Items have no label, so build one in the same style as the API's labels
// e.g. "Trample (Impact(1))"
const itemLabel = (item: any): string => {
    const content = (item.content ?? [])
        .map((c: any) => (c.rating != null ? `${c.name}(${c.rating})` : c.name))
        .join(", ");
    return content ? `${item.name} (${content})` : item.name;
};

const resolveTarget = (unit: IEnhancedUnit, name: string): TargetRef => {
    const key = normalize(name);

    const weapon = unit.weapons?.find(w => normalize(w.name) === key);
    if (weapon) return { kind: "weapon", name: weapon.name, label: weapon.label || weapon.name};

    const item = unit.items?.find((i: any) => normalize(i.name) === key);
    if (item) return { kind: "item", name: item.name, label: itemLabel(item) };

    const rule = unit.rules?.find((r: any) => normalize(r.name) === key);
    if (rule) return { kind: "rule", name: rule.name, label: rule.label ?? rule.name };

    return { kind: "unknown", name, label: name };
};

const gainKind = (gain: any): TargetKind =>
    gain.type === "ArmyBookWeapon" ? "weapon" :
    gain.type === "ArmyBookItem" ? "item" :
    gain.type === "ArmyBookRule" ? "rule" : "unknown";

type Slot = { kind: TargetKind; target: string; label: string; options: Option[] };
type Option = { label: string; cost: number; slots: Slot[] };
type FormattedReplaceOptions = { targets: TargetRef[]; options: Option[] };


export function buildWeaponGroups(unit: IEnhancedUnit) {
    const replaceSections = unit.replaceOptions.filter(s => s.variant === "replace");

    const targetWeaponMap = new Map<string, UpgradeSection[]>();
    for (const section of replaceSections)
        for (const sectionTarget of section.targets ?? [])
            targetWeaponMap.set(norm(sectionTarget), [...(targetWeaponMap.get(norm(sectionTarget)) ?? []), section]);

    const providedKeys = new Set(
        replaceSections.flatMap(s => s.options.flatMap(o => o.gains.filter(isWeapon).map(g => norm(g.name))))
    );


    const groups: WeaponGroup[] = unit.weapons.map(weapon => {
        const sets = new Map<string, ReplaceSet>();
        for (const targetWeapon of targetWeaponMap.get(norm(weapon.name)) ?? []) {
            const affects: Affects = targetWeapon.affects ?? { type: "all" };            // no affects -> all
            const k = `${affects.type}:${affects.value ?? ""}`;
            const set = sets.get(k) ?? { affects, options: [] };
            set.options.push(...targetWeapon.options.map(weaponOption => expand(unit, weaponOption, new Set([norm(weapon.name)]), targetWeaponMap)));
            sets.set(k, set);
        }
        return { base: weapon, sets: [...sets.values()] };
    });

    const baseKeys = new Set(unit.weapons.map(w => norm(w.name)));
    const orphans = [...targetWeaponMap.keys()].filter(k => !baseKeys.has(k) && !providedKeys.has(k));
    return { groups, orphans };
}

export const generateWeaponEntries = async (unitName: string, weaponOptions: FormattedReplaceOptions[]): Promise<INrSelectionEntryGroup[]> => {
    const { weapons } = await GameSystemFiles.getLibraryMaps();
    const selectionGroups: INrSelectionEntryGroup[] = [];
    for (const group of weaponOptions) {
        const weaponLabel = group.targets;
        if (!weaponLabel) {
            throw new Error(`Weapon group "${group.targets}" has no label`);
        }
        // const baseWeapon = weapons.get(weaponLabel);
        // if (!baseWeapon) {
        //     throw new Error(`Weapon "${weaponLabel}" not found`);
        // }

        // selectionGroups.push({
        //     name: "Weapons",
        //     id: await IdGuard.makeId(`unit:${unitName}:weapons`),
        //     hidden: false,
        //     sortIndex: 0,
        //     defaultSelectionEntryId: baseWeapon.id,
        //     constraints: [
        //         { id: await IdGuard.makeId(`${unitName}:Weapons:min1`), field: "selections", scope: "parent", shared: true, type: "min", value: 1 },
        //         { id: await IdGuard.makeId(`${unitName}:Weapons:max1`), field: "selections", scope: "parent", shared: true, type: "max", value: 1 },
        //     ],
        //     entryLinks: [{
        //         name: baseWeapon.name,
        //         id: await IdGuard.makeId(`${unitName}:${baseWeapon.name}:link`),
        //         hidden: false,
        //         import: true,
        //         sortIndex: 0,
        //         targetId: baseWeapon.id,
        //         type: "selectionEntry",
        //     }],
        //     // selectionEntries: [{
        //     //     name: label,
        //     //     id: await IdGuard.makeId(`${key}:entry`),
        //     //     hidden: false,
        //     //     import: true,
        //     //     sortIndex,
        //     //     type: "upgrade",
        //     //     // costs:  opts.pts === undefined ? [] : [{ name: "pts", typeId: PTS_TYPE_ID, value: opts.pts }],
        //     //     infoLinks: [{
        //     //         name: weaponName,
        //     //         id: await IdGuard.makeId(`${key}:profileLink`),
        //     //         hidden: false,
        //     //         targetId: profileId,
        //     //         type: "profile",
        //     //         modifiers: [alwaysRename(`${qty}x ${weaponName}`)],
        //     //     }],
        //     //     // ...(opts.constraints ? { constraints: opts.constraints } : {}),
        //     // }]
        // })
    }
    return selectionGroups;
}

export const weaponProfile = async () => {

}


export const weaponLink = async (key: string, weapon: WeaponGain, sortIndex: number, extra?: Pick<INrEntryLink, "costs" | "constraints">): Promise<INrEntryLink> => {
    if (!weapon.label) {
        throw new Error(`Weapon "${weapon.name}" has no label`);
    }
    const { weapons } = await GameSystemFiles.getLibraryMaps();
    const found = weapons.get(weapon.label);
    if (!found) {
        throw new Error(`Weapon not found: ${weapon.label}`);
    }
    return {
        name: weapon.label,
        id: await IdGuard.makeId(`${key}:link`),
        hidden: false, import: true, sortIndex,
        targetId: found.id, type: "selectionEntry",
        ...extra,
    };
}

// export async function buildWeaponGroupEntries(unit: IEnhancedUnit, groups: WeaponGroup[]): Promise<INrSelectionEntryGroup[]> {
//     const wm = await GameSystemFiles.getWeaponsMap();
//     const result: INrSelectionEntryGroup[] = [];

//     for (const group of groups) {
//         const key = `unit:${unit.name}:weapons:${group.base.name}`;
//         const id = await IdGuard.makeId(`${key}:group`);
//         const replaceAll = group.sets.find(groupSet => groupSet.affects.type === "all");
//         const partial = group.sets.filter(groupSet => groupSet.affects.type !== "all");
//         const qty = group.base.count > 1 ? group.base.count : 1;
//         const sortIndex = result.length + 1;

//         if (partial.length === 0) {
//             if (!replaceAll) {
//                 const constraints = await minMax1(key);
//                 const counted = qty > 1 ? await countedWeapon(wm, key, group.base, 1, qty, { constraints }) : undefined;
//                 result.push({
//                     name: group.base.name, 
//                     id, 
//                     hidden: false, 
//                     sortIndex,
//                     entryLinks: counted ? [] : [await weaponLink(key, group.base, 1, { constraints })],
//                     ...(counted ? { selectionEntries: [counted] } : {}),
//                 });
//             } else {
//                 const c = await emitChoice(wm, key, group.base, replaceAll.options, qty);
//                 result.push({
//                     name: group.base.name, id, hidden: false, sortIndex,
//                     defaultSelectionEntryId: c.defaultId,
//                     constraints: await minMax1(`${key}:group`),
//                     entryLinks: c.entryLinks,
//                     ...(c.selectionEntries.length ? { selectionEntries: c.selectionEntries } : {}),
//                 });
//             }
//             continue;
//         }

//         // there are "replace one / up to N" sets
//         const baseEntry = await emitBaseWithPartials(wm, key, group.base, qty, partial);
//         const rest = replaceAll
//             ? await emitOptions(wm, key, replaceAll.options, 2, qty)
//             : { entryLinks: [] as INrEntryLink[], selectionEntries: [] as INrSelectionEntry[] };

//         // once something is swapped one by one, the "replace all" options are hidden
//         const partialIds = (baseEntry.selectionEntryGroups ?? []).map(pg => pg.id);
//         const replacements: (INrEntryLink | INrSelectionEntry)[] = [...rest.entryLinks, ...rest.selectionEntries];
//         for (const entry of replacements)
//             entry.modifiers = partialIds.map(pid => hideWhen("parent", pid, "atLeast", 1));

//         result.push({
//             name: group.base.name, id, hidden: false, sortIndex,
//             defaultSelectionEntryId: baseEntry.id,
//             constraints: await minMax1(`${key}:group`),
//             entryLinks: rest.entryLinks,
//             selectionEntries: [baseEntry, ...rest.selectionEntries],
//         });
//     }
//     return result;
// }
