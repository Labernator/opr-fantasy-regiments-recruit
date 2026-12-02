import type { Affects, IOprUnit, UpgradeGain, UpgradeOption, UpgradeSection, WeaponGain } from "../types/opr.types";
import { norm } from "../types/opr.types";
import type {
    INrCondition, INrConstraint, INrEntryLink, INrInfoLink, INrModifier, INrSelectionEntry, INrSelectionEntryGroup,
} from "../types/nr.types";
import { GameSystemFiles } from "./FileUtilities";
import { IdGuard } from "./IdUtilities";
import { buildLabel } from "./WeaponUtils";

const PTS_TYPE_ID = "f61f-dea7-5994-4a92";

export interface OptionNode {
    option: UpgradeOption;
    weapons: WeaponGain[];                    // the weapon gains of this option (narrowed)
    pts: number;
    nested: Record<string, OptionNode[]>;     // key = weapon NAME this option grants
}

export interface ReplaceSet {
    affects: Affects;
    options: OptionNode[];
}

export interface WeaponGroup {
    base: WeaponGain;
    sets: ReplaceSet[];
}

const isWeapon = (g: UpgradeGain): g is WeaponGain => g.type === "ArmyBookWeapon";

const costFor = (o: UpgradeOption, unitId: string): number =>
    (o.costs.find(c => c.unitId === unitId) ?? o.costs[0])?.cost ?? 0;

/* ---------- 1. tree ---------- */

export function buildWeaponGroups(unit: IOprUnit, sections: UpgradeSection[]) {
    const replaceSections = sections.filter(s => s.variant === "replace");

    const byTarget = new Map<string, UpgradeSection[]>();
    for (const s of replaceSections)
        for (const t of s.targets ?? [])
            byTarget.set(norm(t), [...(byTarget.get(norm(t)) ?? []), s]);

    const providedKeys = new Set(
        replaceSections.flatMap(s => s.options.flatMap(o => o.gains.filter(isWeapon).map(g => norm(g.name))))
    );
    const getNestedWeapons = (gains: UpgradeGain[]) => {
        const weaponGains = []
        for (const gain of gains) {
            if (isWeapon(gain)) {
                weaponGains.push(gain);
            } else {
                const content = gain.content;
                if (isWeapon(content[0]))
                    weaponGains.push({...gain.content[0], label: buildLabel(gain.content[0])});
            }
        }
        return weaponGains;
    }
    const expand = (o: UpgradeOption, path: Set<string>): OptionNode => {
        // const weapons = o.gains.filter(isWeapon);
        const weapons = getNestedWeapons(o.gains);
        if (weapons.length !== o.gains.length)
            console.warn(`${unit.name}: option "${o.label}" has non-weapon gains that are ignored`);

        const nested: Record<string, OptionNode[]> = {};
        for (const g of weapons) {
            const k = norm(g.name);
            if (path.has(k)) continue;                                        // cycle guard
            const secs = (byTarget.get(k) ?? []).filter(s => !s.options.includes(o));
            if (!secs.length) continue;
            nested[g.name] = secs
                .flatMap(s => s.options)
                .map(opt => expand(opt, new Set([...path, k])));
        }
        return { option: o, weapons, pts: costFor(o, unit.id), nested };
    };

    const groups: WeaponGroup[] = unit.weapons.map(w => {
        const sets = new Map<string, ReplaceSet>();
        for (const s of byTarget.get(norm(w.name)) ?? []) {
            const affects: Affects = s.affects ?? { type: "all" };            // no affects -> all
            const k = `${affects.type}:${affects.value ?? ""}`;
            const set = sets.get(k) ?? { affects, options: [] };
            set.options.push(...s.options.map(o => expand(o, new Set([norm(w.name)]))));
            sets.set(k, set);
        }
        return { base: w, sets: [...sets.values()] };
    });

    const baseKeys = new Set(unit.weapons.map(w => norm(w.name)));
    const orphans = [...byTarget.keys()].filter(k => !baseKeys.has(k) && !providedKeys.has(k));
    return { groups, orphans };
}

/* ---------- 2. New Recruit output ---------- */

type WeaponsMap = Awaited<ReturnType<typeof GameSystemFiles.getWeaponsMap>>;

const minMax1 = async (key: string): Promise<INrConstraint[]> => [
    { id: await IdGuard.makeId(`${key}:min1`), field: "selections", scope: "parent", shared: true, type: "min", value: 1 },
    { id: await IdGuard.makeId(`${key}:max1`), field: "selections", scope: "parent", shared: true, type: "max", value: 1 },
];

const maxLimit = async (key: string, value: number): Promise<INrConstraint[]> => [
    { id: await IdGuard.makeId(`${key}:max${value}`), field: "selections", scope: "parent", shared: true, type: "max", value },
];

const cond = (childId: string, scope: string, type: INrCondition["type"], value: number): INrCondition =>
    ({ childId, field: "selections", scope, shared: true, includeChildSelections: true, type, value });

const hideWhen = (scope: string, childId: string, type: INrCondition["type"], value: number): INrModifier =>
    ({ type: "set", field: "hidden", value: true, conditions: [cond(childId, scope, type, value)] });

const renameWhen = (scope: string, childId: string, selected: number, name: string): INrModifier =>
    ({ type: "set", field: "name", value: name, conditions: [cond(childId, scope, "equalTo", selected)] });

const partialKey = (key: string, set: ReplaceSet) =>
    `${key}:partial:${set.affects.type.replace(" ", "")}:${set.affects.value ?? 0}`;

async function weaponLink(
    weaponsMap: WeaponsMap, key: string, w: WeaponGain, sortIndex: number,
    extra: Pick<INrEntryLink, "costs" | "constraints"> = {},
    qty = 1,
    showQty = qty > 1,
): Promise<INrEntryLink> {
    if (!w.label) {
        throw new Error(`Weapon "${w.name}" has no label`);
    }
    const found = weaponsMap.get(w.label);
    if (!found) throw new Error(`Weapon not found: ${w.label}`);
    return {
        name: showQty ? `${qty}x ${w.label}` : w.label,
        id: await IdGuard.makeId(`${key}:link`),
        hidden: false, import: true, sortIndex,
        targetId: found.id, type: "selectionEntry",
        ...extra,
    };
}
const alwaysRename = (name: string): INrModifier =>
    ({ type: "set", field: "name", value: name, conditions: [] });

/** Weapon as a small container whose profile shows "Nx Name" (the Profiles table uses the target's name, not the link's). */
async function countedWeapon(
    wm: WeaponsMap, key: string, w: WeaponGain, sortIndex: number, qty: number,
    opts: { pts?: number; constraints?: INrConstraint[] } = {},
): Promise<INrSelectionEntry | undefined> {
    if (!w.label) throw new Error(`Weapon "${w.name}" has no label`);
    const profileId = profileIdOf(wm.get(w.label));
    if (!profileId) {
        console.warn(`No profile id found for weapon "${w.label}", falling back to entry link`);
        return undefined;
    }
    const profileLink: INrInfoLink = {
        name: w.name,
        id: await IdGuard.makeId(`${key}:profileLink`),
        hidden: false,
        targetId: profileId,
        type: "profile",
        modifiers: [alwaysRename(`${qty}x ${w.name}`)],
    };
    return {
        name: `${qty}x ${w.label}`,
        id: await IdGuard.makeId(`${key}:entry`),
        hidden: false,
        import: true,
        sortIndex,
        type: "upgrade",
        costs: opts.pts === undefined ? [] : [{ name: "pts", typeId: PTS_TYPE_ID, value: opts.pts }],
        infoLinks: [profileLink],
        ...(opts.constraints ? { constraints: opts.constraints } : {}),
    };
}


interface Choice {
    defaultId: string;
    entryLinks: INrEntryLink[];
    selectionEntries: INrSelectionEntry[];
}

async function emitOptions(
    wm: WeaponsMap, key: string, options: OptionNode[], startIdx: number,
    qty = 1, showQty = qty > 1,
) {
    const entryLinks: INrEntryLink[] = [];
    const selectionEntries: INrSelectionEntry[] = [];
    let idx = startIdx;

    for (const node of options) {
        const okey = `${key}:opt:${node.option.uid}`;
        const [only] = node.weapons;
        if (only && node.weapons.length === 1 && Object.keys(node.nested).length === 0) {
            const counted = showQty ? await countedWeapon(wm, okey, only, idx, qty, { pts: node.pts }) : undefined;
            if (counted) {
                selectionEntries.push(counted);
                idx++;
            } else {
                entryLinks.push(await weaponLink(wm, okey, only, idx++, {
                    costs: [{ name: "pts", typeId: PTS_TYPE_ID, value: node.pts }],
                }, qty, showQty));
            }
        } else {
            selectionEntries.push(await emitContainer(wm, okey, node, idx++));
        }
    }
    return { entryLinks, selectionEntries };
}

async function emitChoice(wm: WeaponsMap, key: string, base: WeaponGain, options: OptionNode[], qty = 1): Promise<Choice> {
    const rest = await emitOptions(wm, key, options, 2, qty);
    const counted = qty > 1 ? await countedWeapon(wm, `${key}:base`, base, 1, qty) : undefined;
    if (counted) {
        return { defaultId: counted.id, entryLinks: rest.entryLinks, selectionEntries: [counted, ...rest.selectionEntries] };
    }
    const baseLink = await weaponLink(wm, `${key}:base`, base, 1, {}, qty);
    return { defaultId: baseLink.id, entryLinks: [baseLink, ...rest.entryLinks], selectionEntries: rest.selectionEntries };
}

/** An option that grants several weapons and/or has nested replacements. */
async function emitContainer(wm: WeaponsMap, key: string, node: OptionNode, sortIndex: number): Promise<INrSelectionEntry> {
    const entryLinks: INrEntryLink[] = [];
    const groups: INrSelectionEntryGroup[] = [];

    for (const gain of node.weapons) {
        const gkey = `${key}:gain:${gain.name}`;
        const nestedOptions = node.nested[gain.name];

        if (!nestedOptions?.length) {
            // granted weapon without alternatives (e.g. Strike)
            entryLinks.push(await weaponLink(wm, gkey, gain, entryLinks.length + 1, { constraints: await minMax1(gkey) }));
            continue;
        }
        const c = await emitChoice(wm, gkey, gain, nestedOptions);
        groups.push({
            name: gain.name,
            id: await IdGuard.makeId(`${gkey}:group`),
            hidden: false,
            sortIndex: groups.length + 1,
            defaultSelectionEntryId: c.defaultId,
            constraints: await minMax1(`${gkey}:group`),
            entryLinks: c.entryLinks,
            ...(c.selectionEntries.length ? { selectionEntries: c.selectionEntries } : {}),
        });
    }

    return {
        name: node.option.label,
        id: await IdGuard.makeId(`${key}:entry`),
        hidden: false,
        import: true,
        sortIndex,
        type: "upgrade",
        costs: [{ name: "pts", typeId: PTS_TYPE_ID, value: node.pts }],
        ...(entryLinks.length ? { entryLinks } : {}),
        ...(groups.length ? { selectionEntryGroups: groups } : {}),
    };
}

/** One selectionEntryGroup per base weapon, plus optional groups for "replace one / up to N". */
export async function buildWeaponGroupEntries(unit: IOprUnit, groups: WeaponGroup[]): Promise<INrSelectionEntryGroup[]> {
    const wm = await GameSystemFiles.getWeaponsMap();
    const result: INrSelectionEntryGroup[] = [];

    for (const g of groups) {
        const key = `unit:${unit.name}:weapons:${g.base.name}`;
        const id = await IdGuard.makeId(`${key}:group`);
        const replaceAll = g.sets.find(s => s.affects.type === "all");
        const partial = g.sets.filter(s => s.affects.type !== "all");
        const qty = g.base.count > 1 ? g.base.count : 1;
        const sortIndex = result.length + 1;

        if (partial.length === 0) {
            if (!replaceAll) {
                const constraints = await minMax1(key);
                const counted = qty > 1 ? await countedWeapon(wm, key, g.base, 1, qty, { constraints }) : undefined;
                result.push({
                    name: g.base.name, id, hidden: false, sortIndex,
                    entryLinks: counted ? [] : [await weaponLink(wm, key, g.base, 1, { constraints }, qty)],
                    ...(counted ? { selectionEntries: [counted] } : {}),
                });
            } else {
                const c = await emitChoice(wm, key, g.base, replaceAll.options, qty);
                result.push({
                    name: g.base.name, id, hidden: false, sortIndex,
                    defaultSelectionEntryId: c.defaultId,
                    constraints: await minMax1(`${key}:group`),
                    entryLinks: c.entryLinks,
                    ...(c.selectionEntries.length ? { selectionEntries: c.selectionEntries } : {}),
                });
            }
            continue;
        }

        // there are "replace one / up to N" sets
        const baseEntry = await emitBaseWithPartials(wm, key, g.base, qty, partial);
        const rest = replaceAll
            ? await emitOptions(wm, key, replaceAll.options, 2, qty)
            : { entryLinks: [] as INrEntryLink[], selectionEntries: [] as INrSelectionEntry[] };

        // once something is swapped one by one, the "replace all" options are hidden
        const partialIds = (baseEntry.selectionEntryGroups ?? []).map(pg => pg.id);
        const replacements: (INrEntryLink | INrSelectionEntry)[] = [...rest.entryLinks, ...rest.selectionEntries];
        for (const entry of replacements)
            entry.modifiers = partialIds.map(pid => hideWhen("parent", pid, "atLeast", 1));

        result.push({
            name: g.base.name, id, hidden: false, sortIndex,
            defaultSelectionEntryId: baseEntry.id,
            constraints: await minMax1(`${key}:group`),
            entryLinks: rest.entryLinks,
            selectionEntries: [baseEntry, ...rest.selectionEntries],
        });
    }
    return result;
}

/** Base weapon as a container that holds its own "replace one / up to N" groups. */
/** Profile id of a weapon entry from the weapons map. Adapt to your map's value type. */
const profileIdOf = (found: unknown): string | undefined =>
    (found as { profiles?: { id: string }[] } | undefined)?.profiles?.[0]?.id;

/** Base weapon as a container that holds its own "replace one / up to N" groups. */
async function emitBaseWithPartials(
    wm: WeaponsMap, key: string, base: WeaponGain, qty: number, partial: ReplaceSet[],
): Promise<INrSelectionEntry> {
    const groups: INrSelectionEntryGroup[] = [];
    for (const set of partial) {
        const pkey = partialKey(key, set);
        const o = await emitOptions(wm, pkey, set.options, 1, 1, qty > 1);   // "1x Dark Hammer"
        groups.push({
            name: `Replace ${set.affects.type} ${set.affects.value ?? ""} ${base.name}`.replace(/\s+/g, " ").trim(),
            id: await IdGuard.makeId(`${pkey}:group`),
            hidden: false,
            sortIndex: groups.length + 1,
            constraints: await maxLimit(`${pkey}:group`, set.affects.value ?? 1),
            entryLinks: o.entryLinks,
            ...(o.selectionEntries.length ? { selectionEntries: o.selectionEntries } : {}),
        });
    }

    // (set index, number of selected swaps) pairs for which the displayed count changes
    const swapStates = (from: number) => qty < 2 ? [] : partial.flatMap((s, i) =>
        Array.from({ length: (s.affects.value ?? 1) + 1 - from }, (_, n) => ({ i, k: n + from }))
            .filter(({ k }) => qty - k >= 1));

    // entry name: already "5x ...", so only the swapped states need a modifier
    const entryModifiers: INrModifier[] = swapStates(1)
        .map(({ i, k }) => renameWhen("self", groups[i].id, k, `${qty - k}x ${base.label}`));

    // profile link: a link's displayed name comes from its target unless a modifier sets it,
    // so it also needs the "no swap" state (k = 0)
    const profileModifiers: INrModifier[] = swapStates(0)
        .map(({ i, k }) => renameWhen("self", groups[i].id, k, `${qty - k}x ${base.name}`));

    const found = wm.get(base.label ?? "");
    const profileId = profileIdOf(found);
    if (!profileId) console.warn(`No profile id found for weapon "${base.label}", falling back to entry link`);

    const profileLink: INrInfoLink | undefined = profileId ? {
        name: base.name,
        id: await IdGuard.makeId(`${key}:base:profileLink`),
        hidden: false,
        targetId: profileId,
        type: "profile",
        ...(profileModifiers.length ? { modifiers: profileModifiers } : {}),
    } : undefined;

    return {
        name: qty > 1 ? `${qty}x ${base.label}` : (base.label ?? base.name),
        id: await IdGuard.makeId(`${key}:base:entry`),
        hidden: false,
        import: true,
        sortIndex: 1,
        type: "upgrade",
        costs: [],
        ...(profileLink
            ? { infoLinks: [profileLink] }
            : { entryLinks: [await weaponLink(wm, `${key}:base`, base, 1, { constraints: await minMax1(`${key}:base`) }, 1, false)] }),
        selectionEntryGroups: groups,
        ...(entryModifiers.length ? { modifiers: entryModifiers } : {}),
    };
}