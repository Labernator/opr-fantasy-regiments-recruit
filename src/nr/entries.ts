import { CostTypeIds, NrTypes } from "./constants";
import type { INrConstraint, INrEntryLink, INrModifier, INrProfile } from "./types";

/** A link to a profile. The scope keeps the ids of different libraries apart when an entry has the same name in both. */
export const createProfileLinkEntry = (name: string, id: string, targetId: string, modifiers?: INrModifier[]): INrEntryLink => ({
	"name": name,
	"id": id,
	"hidden": false,
	"targetId": targetId,
	"type": NrTypes.Profile,
	...(modifiers && modifiers.length > 0 ? { "modifiers": modifiers } : {})
});

export const createSelectionEntryLink = (name: string, id: string, targetId: string, cost?: number, sortIndex = 1): INrEntryLink => ({
	"name": name,
	"id": id,
	"hidden": false,
	"import": true,
	"sortIndex": sortIndex,
	"targetId": targetId,
	"type": NrTypes.SelectionEntry,
	...(cost !== undefined ? { "costs": [{ "name": "pts", "typeId": CostTypeIds.Pts, "value": cost }] } : {})
});

export interface IUpgradeEntryOptions {
	name: string;
	id: string;
	profiles?: INrProfile[];
	constraints?: INrConstraint[];
	infoLinks?: INrEntryLink[];
	entryLinks?: INrEntryLink[];
	/** Points cost; a cost of 0 is written too. */
	cost?: number;
	modifiers?: INrModifier[];
}

/** An inline "upgrade" selection entry. Empty lists are left out. */
export const createUpgradeEntry = ({ name, id, profiles, constraints, infoLinks, entryLinks, cost, modifiers }: IUpgradeEntryOptions) => ({
	"name": name,
	"id": id,
	"hidden": false,
	"import": true,
	"type": NrTypes.Upgrade,
	...(constraints && constraints.length > 0 ? { "constraints": constraints } : {}),
	...(profiles && profiles.length > 0 ? { "profiles": profiles } : {}),
	...(infoLinks && infoLinks.length > 0 ? { "infoLinks": infoLinks } : {}),
	...(entryLinks && entryLinks.length > 0 ? { "entryLinks": entryLinks } : {}),
	...(cost !== undefined ? { "costs": [{ "name": "pts", "typeId": CostTypeIds.Pts, "value": cost }] } : {}),
	...(modifiers && modifiers.length > 0 ? { "modifiers": modifiers } : {})
});
