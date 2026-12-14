import { writeFile } from "node:fs/promises";
import path from "node:path";
import { Armies } from "../project/config";
import { isRecord } from "../project/json";

const API_BASE_URL = "https://army-forge.onepagerules.com/api/army-books";
const GAME_SYSTEM_ID = "6";
const OUTPUT_DIRECTORY = "opr-armies";

interface IOprArmyResponse {
	name: string;
	versionString: string;
}

function isArmyResponse(value: unknown): value is IOprArmyResponse {
	return (
		isRecord(value) &&
		typeof value.name === "string" &&
		typeof value.versionString === "string"
	);
}

function safeFilePart(value: string): string {
	// Keep the requested naming convention, while preventing path separators
	// and characters that are invalid in common filesystems.
	return value
		.trim()
		.replace(/\s+/g, "_")
		// control characters are matched on purpose: they are invalid in file names
		// oxlint-disable-next-line no-control-regex
		.replace(/[<>:"/\\|?*\u0000-\u001F]/g, "_");
}

async function fetchArmy(armyUuid: string): Promise<void> {
	const url = new URL(`${API_BASE_URL}/${armyUuid}`);
	url.searchParams.set("gameSystem", GAME_SYSTEM_ID);

	console.log(`Fetching army ${armyUuid}...`);

	const response = await fetch(url);

	if (!response.ok) {
		const responseBody = await response.text();
		throw new Error(
			`API request failed (${response.status} ${response.statusText}).` +
			(responseBody ? `\n${responseBody}` : ""),
		);
	}

	const payload: unknown = await response.json();

	if (!isArmyResponse(payload)) {
		throw new Error(
			"The API response does not contain the expected string fields 'name' and 'versionString'.",
		);
	}

	const fileName = `${safeFilePart(payload.name)}-${safeFilePart(payload.versionString)}.json`;
	const outputDirectory = path.resolve(process.cwd(), OUTPUT_DIRECTORY);
	const outputPath = path.join(outputDirectory, fileName);

	await writeFile(outputPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");

	console.log(`Saved: ${path.relative(process.cwd(), outputPath)}`);
}

// Fetches every army, or only the armies named as arguments: npm run fetch-opr-data -- "Orcs" "Ogres"
const requested = process.argv.slice(2);
const unknown = requested.filter((name) => !Armies.some((army) => army.name === name));
if (unknown.length > 0) {
	throw new Error(`Unknown army: ${unknown.join(", ")}. Known armies: ${Armies.map((army) => army.name).join(", ")}.`);
}
const armies = requested.length > 0 ? Armies.filter((army) => requested.includes(army.name)) : Armies;
await Promise.all(armies.map((army) => fetchArmy(army.uuid)));
