import { asText, normalize } from "../project/json";
import type { INrEntryLink } from "./types";
import { makeId } from "./ids";

/** A link to a profile. The scope keeps the ids of different libraries apart when an entry has the same name in both. */
export const createProfileLinkEntry = (parentName: string, name: string, targetId: string, scope = "mount"): INrEntryLink => ({
    "name": name,
    "id": makeId(`${scope}:${normalize(asText(parentName))}:link:${normalize(name)}`),
    "hidden": false,
    "targetId": targetId,
    "type": "profile"
  });
