import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { Armies } from "../const";
import { isRecord } from "../utils";

const API_BASE_URL = "https://army-forge.onepagerules.com/api/army-books";
const GAME_SYSTEM_ID = "6";
const OUTPUT_DIRECTORY = "opr-armies";

interface ArmyResponse {
	name: string;
	versionString: string;
}

function isArmyResponse(value: unknown): value is ArmyResponse {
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

async function fetchRules(): Promise<void> {
	const url = new URL("https://army-forge.onepagerules.com/api/rules/common/6");
	console.log(`Fetching common rules...`);

	const response = await fetch(url);

	if (!response.ok) {
		const responseBody = await response.text();
		throw new Error(
			`API request failed (${response.status} ${response.statusText}).` +
			(responseBody ? `\n${responseBody}` : ""),
		);
	}

	const payload: unknown = await response.json();

	if (!isRecord(payload) || !Array.isArray(payload.rules)) {
		throw new Error(
			"The API response does not contain the expected 'rules' array.",
		);
	}

	const outputPath = path.join("opr-libraries", "opr-rules.json");

	await writeFile(outputPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");

	console.log(`Saved: ${path.relative(process.cwd(), outputPath)}`);
}

async function main(): Promise<void> {
	const armyUuids = Armies.map((army) => army.uuid);
	await Promise.all(armyUuids.map(async (uuid) => {
		await fetchArmy(uuid);
	}));
	await fetchRules();
}

main().catch((error: unknown) => {
	console.error(
		"Failed to fetch army:",
		error instanceof Error ? error.message : error,
	);
	process.exitCode = 1;
});
