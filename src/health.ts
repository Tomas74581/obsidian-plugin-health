import type { InstalledPlugin } from "./installed";
import { compareVersions, type RegistrySnapshot } from "./registry";
import type { PluginHealthSettings } from "./settings";

export type HealthStatus = "removed" | "stale" | "quiet" | "active" | "unlisted" | "unknown";

export interface StatusInfo {
	label: string;
	icon: string;
	description: string;
}

// Ordered from most to least urgent; the default sort uses this order.
export const STATUSES: Record<HealthStatus, StatusInfo> = {
	removed: {
		label: "Removed",
		icon: "x-circle",
		description: "Removed from the official directory. It gets no updates through Obsidian.",
	},
	stale: {
		label: "Stale",
		icon: "alert-triangle",
		description: "No release for a long time. It may no longer be maintained.",
	},
	quiet: {
		label: "Quiet",
		icon: "clock",
		description: "No recent release, but not long enough to call it stale.",
	},
	active: {
		label: "Active",
		icon: "check-circle",
		description: "Released recently.",
	},
	unlisted: {
		label: "Not in directory",
		icon: "package",
		description: "Never listed in the official directory: installed by hand, through BRAT, or your own plugin. Not reviewed by Obsidian.",
	},
	unknown: {
		label: "No data",
		icon: "help-circle",
		description: "Listed in the directory, but there are no release statistics for it yet.",
	},
};

export const STATUS_ORDER = Object.keys(STATUSES) as HealthStatus[];

export interface PluginHealth {
	plugin: InstalledPlugin;
	status: HealthStatus;
	daysSinceUpdate: number | null;
	lastUpdate: Date | null;
	downloads: number | null;
	latestVersion: string | null;
	updateAvailable: boolean;
	removedReason: string | null;
	repo: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS_PER_MONTH = 30.44;

export function assessPlugin(
	plugin: InstalledPlugin,
	snapshot: RegistrySnapshot,
	settings: PluginHealthSettings,
	now = Date.now()
): PluginHealth {
	const listed = snapshot.listed[plugin.id];
	const removed = snapshot.removed[plugin.id];
	const stats = snapshot.stats[plugin.id];

	const lastUpdate = stats?.updated ? new Date(stats.updated) : null;
	const daysSinceUpdate = lastUpdate ? Math.floor((now - lastUpdate.getTime()) / DAY_MS) : null;

	let status: HealthStatus;
	if (removed) status = "removed";
	else if (!listed) status = "unlisted";
	else if (daysSinceUpdate === null) status = "unknown";
	else if (daysSinceUpdate <= settings.activeMonths * DAYS_PER_MONTH) status = "active";
	else if (daysSinceUpdate <= settings.staleMonths * DAYS_PER_MONTH) status = "quiet";
	else status = "stale";

	const latestVersion = stats?.latestVersion ?? null;
	return {
		plugin,
		status,
		daysSinceUpdate,
		lastUpdate,
		downloads: stats?.downloads ?? null,
		latestVersion,
		updateAvailable: latestVersion !== null && compareVersions(latestVersion, plugin.version) > 0,
		removedReason: removed?.reason ?? null,
		repo: listed?.repo ?? null,
	};
}

export function formatAge(days: number): string {
	if (days < 1) return "today";
	if (days < 45) return days === 1 ? "1 day ago" : `${days} days ago`;
	const months = Math.round(days / DAYS_PER_MONTH);
	if (months < 18) return `${months} months ago`;
	const years = Math.round((days / 365.25) * 10) / 10;
	return `${years} years ago`;
}

export function formatDownloads(downloads: number): string {
	return new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(downloads);
}
