import { requestUrl } from "obsidian";

// Obsidian's public registry. The official plugin directory is built from these files.
const REGISTRY_BASE = "https://raw.githubusercontent.com/obsidianmd/obsidian-releases/master/";

export interface DirectoryEntry {
	id: string;
	name: string;
	author: string;
	description: string;
	repo: string;
}

export interface RemovedEntry {
	id: string;
	name: string;
	reason: string;
}

export interface StatsEntry {
	downloads: number;
	/** Time of the plugin's latest release, in ms since epoch. */
	updated: number;
	latestVersion: string | null;
}

/** The part of the registry that concerns the plugins installed in this vault. */
export interface RegistrySnapshot {
	fetchedAt: number;
	/** The plugin ids this snapshot was made for; a plugin installed later triggers a new fetch. */
	checkedIds: string[];
	listed: Record<string, DirectoryEntry>;
	removed: Record<string, RemovedEntry>;
	stats: Record<string, StatsEntry>;
}

async function getJson<T>(file: string): Promise<T> {
	const response = await requestUrl({ url: REGISTRY_BASE + file });
	return response.json as T;
}

/**
 * Downloads the three public registry files and keeps only the entries for `ids`.
 * Nothing about the user or the vault is sent; these are plain GET requests to GitHub.
 */
export async function fetchRegistry(ids: string[]): Promise<RegistrySnapshot> {
	const [listed, removed, stats] = await Promise.all([
		getJson<DirectoryEntry[]>("community-plugins.json"),
		getJson<RemovedEntry[]>("community-plugins-removed.json"),
		getJson<Record<string, Record<string, number>>>("community-plugin-stats.json"),
	]);

	const wanted = new Set(ids);
	const snapshot: RegistrySnapshot = { fetchedAt: Date.now(), checkedIds: ids, listed: {}, removed: {}, stats: {} };

	for (const entry of listed) {
		if (wanted.has(entry.id)) snapshot.listed[entry.id] = entry;
	}
	for (const entry of removed) {
		if (wanted.has(entry.id)) snapshot.removed[entry.id] = entry;
	}
	for (const id of ids) {
		const raw = stats[id];
		if (!raw) continue;
		// Apart from "downloads" and "updated", every key is a version number with its download count.
		const versions = Object.keys(raw).filter((key) => key !== "downloads" && key !== "updated");
		snapshot.stats[id] = {
			downloads: raw.downloads ?? 0,
			updated: raw.updated ?? 0,
			latestVersion: versions.sort(compareVersions).pop() ?? null,
		};
	}
	return snapshot;
}

/** Compares dotted version strings numerically, e.g. 1.10.0 > 1.9.3. */
export function compareVersions(a: string, b: string): number {
	const pa = a.split(/[.-]/).map((part) => parseInt(part, 10) || 0);
	const pb = b.split(/[.-]/).map((part) => parseInt(part, 10) || 0);
	for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
		const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
		if (diff !== 0) return diff;
	}
	return 0;
}
