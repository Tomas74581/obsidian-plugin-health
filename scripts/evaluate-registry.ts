/**
 * Applies Plugin Health's rules to every plugin in Obsidian's official directory, not just one vault.
 * Run with `npm run evaluate`. Reads only the public registry on GitHub; no vault is involved.
 *
 * 1. Status of every listed plugin today, with the default thresholds.
 * 2. Popularity per status: are stale plugins rarely used, or are there many "Dataviews"?
 * 3. Threshold sensitivity: how the counts move with other thresholds.
 * 4. Back-test: classify the directory as it was a year ago, then check what happened to each status since
 *    (removed from the directory, or released again).
 */
import { mkdirSync, writeFileSync } from "fs";
import { STATUS_ORDER, assessPlugin, type HealthStatus } from "../src/health";
import type { InstalledPlugin } from "../src/installed";
import { compareVersions, type DirectoryEntry, type RegistrySnapshot, type RemovedEntry } from "../src/registry";
import { DEFAULT_SETTINGS, type PluginHealthSettings } from "../src/settings";

const REPO = "obsidianmd/obsidian-releases";
const BACKTEST_MONTHS = 12;

interface RawRegistry {
	ref: string;
	date: string;
	listed: DirectoryEntry[];
	removed: RemovedEntry[];
	stats: Record<string, Record<string, number>>;
}

async function getJson<T>(url: string): Promise<T> {
	const response = await fetch(url);
	if (!response.ok) throw new Error(`${response.status} ${url}`);
	return (await response.json()) as T;
}

/** The registry at a commit, or on the master branch. */
async function loadRegistry(ref: string, date: string): Promise<RawRegistry> {
	const base = `https://raw.githubusercontent.com/${REPO}/${ref}/`;
	const [listed, removed, stats] = await Promise.all([
		getJson<DirectoryEntry[]>(base + "community-plugins.json"),
		getJson<RemovedEntry[]>(base + "community-plugins-removed.json"),
		getJson<Record<string, Record<string, number>>>(base + "community-plugin-stats.json"),
	]);
	return { ref, date, listed, removed, stats };
}

/** The last commit touching the stats file before `date`; the three files are updated together. */
async function commitBefore(date: Date): Promise<{ sha: string; date: string }> {
	const url = `https://api.github.com/repos/${REPO}/commits?path=community-plugin-stats.json&until=${date.toISOString()}&per_page=1`;
	const [commit] = await getJson<{ sha: string; commit: { committer: { date: string } } }[]>(url);
	return { sha: commit.sha, date: commit.commit.committer.date };
}

/** The same snapshot the plugin builds, but for every listed plugin. */
function toSnapshot(raw: RawRegistry): RegistrySnapshot {
	const ids = raw.listed.map((p) => p.id);
	const snapshot: RegistrySnapshot = {
		fetchedAt: Date.parse(raw.date),
		checkedIds: ids,
		listed: Object.fromEntries(raw.listed.map((p) => [p.id, p])),
		removed: Object.fromEntries(raw.removed.map((p) => [p.id, p])),
		stats: {},
	};
	for (const id of ids) {
		const entry = raw.stats[id];
		if (!entry) continue;
		const versions = Object.keys(entry).filter((key) => key !== "downloads" && key !== "updated");
		snapshot.stats[id] = {
			downloads: entry.downloads ?? 0,
			updated: entry.updated ?? 0,
			latestVersion: versions.sort(compareVersions).pop() ?? null,
		};
	}
	return snapshot;
}

/** Treats each listed plugin as if it were installed at its latest version. */
function classifyAll(raw: RawRegistry, settings: PluginHealthSettings) {
	const snapshot = toSnapshot(raw);
	const now = Date.parse(raw.date);
	return raw.listed.map((entry) => {
		const plugin: InstalledPlugin = {
			id: entry.id,
			name: entry.name,
			version: snapshot.stats[entry.id]?.latestVersion ?? "0",
			author: entry.author,
			isDesktopOnly: false, // not in the registry; would need every plugin's manifest
			enabled: true,
		};
		return assessPlugin(plugin, snapshot, settings, now);
	});
}

function countBy<T>(items: T[], key: (item: T) => string): Record<string, number> {
	const counts: Record<string, number> = {};
	for (const item of items) counts[key(item)] = (counts[key(item)] ?? 0) + 1;
	return counts;
}

function pct(part: number, whole: number): string {
	return whole === 0 ? "–" : `${((100 * part) / whole).toFixed(1)}%`;
}

function median(values: number[]): number {
	if (values.length === 0) return 0;
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)];
}

async function main(): Promise<void> {
	// Optional data date, e.g. `npm run evaluate -- 2026-09-23`, to match the date of the report's analysis data.
	const asOf = process.argv[2] ? new Date(`${process.argv[2]}T23:59:59Z`) : null;
	const asOfCommit = asOf ? await commitBefore(asOf) : null;
	const today = asOfCommit
		? await loadRegistry(asOfCommit.sha, asOfCommit.date)
		: await loadRegistry("master", new Date().toISOString());
	const results = classifyAll(today, DEFAULT_SETTINGS);
	const total = results.length;
	const output: Record<string, unknown> = { dataDate: today.date, thresholds: DEFAULT_SETTINGS, listedPlugins: total };

	// 1. Status distribution
	console.log(`\nData from ${today.date.slice(0, 10)}: ${total} listed plugins, active ≤ ${DEFAULT_SETTINGS.activeMonths} months, stale > ${DEFAULT_SETTINGS.staleMonths} months\n`);
	const statusCounts = countBy(results, (r) => r.status);
	console.table(STATUS_ORDER.filter((s) => statusCounts[s]).map((s) => ({ status: s, plugins: statusCounts[s], share: pct(statusCounts[s], total) })));
	output.statusCounts = statusCounts;

	// The directory grew from about 2,700 to over 10,000 plugins after submissions were automated in May 2026,
	// and new plugins are "active" by definition. So split: listed a year ago vs added since.
	const then = new Date(today.date);
	then.setMonth(then.getMonth() - BACKTEST_MONTHS);
	const commit = await commitBefore(then);
	const past = await loadRegistry(commit.sha, commit.date);
	const listedThen = new Set(past.listed.map((p) => p.id));
	const byAge = STATUS_ORDER.filter((s) => statusCounts[s]).map((status) => {
		const established = results.filter((r) => listedThen.has(r.plugin.id));
		const added = results.filter((r) => !listedThen.has(r.plugin.id));
		return {
			status,
			[`listed before ${commit.date.slice(0, 10)}`]: pct(established.filter((r) => r.status === status).length, established.length),
			"added since": pct(added.filter((r) => r.status === status).length, added.length),
		};
	});
	const addedCount = results.filter((r) => !listedThen.has(r.plugin.id)).length;
	console.log(`\nSplit by age in the directory: ${total - addedCount} listed a year ago, ${addedCount} added since`);
	console.table(byAge);
	output.statusByAge = { established: total - addedCount, added: addedCount, byStatus: byAge };

	// 2. Popularity per status
	const allDownloads = results.reduce((sum, r) => sum + (r.downloads ?? 0), 0);
	const popularity = STATUS_ORDER.filter((s) => statusCounts[s]).map((status) => {
		const group = results.filter((r) => r.status === status);
		const downloads = group.map((r) => r.downloads ?? 0);
		return {
			status,
			medianDownloads: median(downloads),
			"≥100k downloads": downloads.filter((d) => d >= 100_000).length,
			"≥1M downloads": downloads.filter((d) => d >= 1_000_000).length,
			shareOfAllDownloads: pct(downloads.reduce((a, b) => a + b, 0), allDownloads),
		};
	});
	console.log("\nPopularity per status");
	console.table(popularity);
	output.popularity = popularity;

	const popularStale = results
		.filter((r) => r.status === "stale" && (r.downloads ?? 0) >= 1_000_000)
		.sort((a, b) => (b.downloads ?? 0) - (a.downloads ?? 0))
		.map((r) => ({ name: r.plugin.name, downloads: r.downloads, lastRelease: r.lastUpdate?.toISOString().slice(0, 10) }));
	console.log("\nStale plugins with at least 1 million downloads (the \"Dataview case\")");
	console.table(popularStale);
	output.popularStale = popularStale;

	// 3. Threshold sensitivity
	const variants: [number, number][] = [[3, 6], [6, 12], [12, 24], [12, 36]];
	const sensitivity = variants.map(([activeMonths, staleMonths]) => {
		const counts = countBy(classifyAll(today, { ...DEFAULT_SETTINGS, activeMonths, staleMonths }), (r) => r.status);
		return { thresholds: `${activeMonths}/${staleMonths} months`, active: pct(counts.active ?? 0, total), quiet: pct(counts.quiet ?? 0, total), stale: pct(counts.stale ?? 0, total) };
	});
	console.log("\nThreshold sensitivity (active / stale after)");
	console.table(sensitivity);
	output.sensitivity = sensitivity;

	// 4. Back-test against the directory a year ago
	const pastResults = classifyAll(past, DEFAULT_SETTINGS);
	const listedNow = new Set(today.listed.map((p) => p.id));
	const removedNow = new Set(today.removed.map((p) => p.id));
	const removedThen = new Set(past.removed.map((p) => p.id));
	const statsNow = toSnapshot(today).stats;

	const backtest = STATUS_ORDER.filter((s) => pastResults.some((r) => r.status === s)).map((status) => {
		const group = pastResults.filter((r) => r.status === status);
		const removed = group.filter((r) => removedNow.has(r.plugin.id) && !removedThen.has(r.plugin.id)).length;
		const gone = group.filter((r) => !listedNow.has(r.plugin.id)).length;
		const releasedSince = group.filter((r) => (statsNow[r.plugin.id]?.updated ?? 0) > (r.lastUpdate?.getTime() ?? Infinity)).length;
		return {
			status,
			pluginsThen: group.length,
			"on removed list now": pct(removed, group.length),
			"no longer listed": pct(gone, group.length),
			"released since": pct(releasedSince, group.length),
		};
	});
	console.log(`\nBack-test: the directory on ${commit.date.slice(0, 10)} (${pastResults.length} plugins), and what happened since`);
	console.table(backtest);
	output.backtest = { snapshotCommit: commit.sha, snapshotDate: commit.date, pluginsThen: pastResults.length, byStatus: backtest };

	// Plugin Health's "Removed" status relies on Obsidian's removed list. How many delisted plugins does that list cover?
	const delisted = past.listed.filter((p) => !listedNow.has(p.id));
	const onList = delisted.filter((p) => removedNow.has(p.id)).length;
	console.log(`\nDelisted since ${commit.date.slice(0, 10)}: ${delisted.length} plugins, of which ${onList} (${pct(onList, delisted.length)}) are on the removed list`);
	output.delisted = { since: commit.date, total: delisted.length, onRemovedList: onList };

	mkdirSync("evaluation", { recursive: true });
	writeFileSync(`evaluation/results-${today.date.slice(0, 10)}.json`, JSON.stringify(output, null, 2));
	console.log(`\nSaved to evaluation/results-${today.date.slice(0, 10)}.json`);
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
