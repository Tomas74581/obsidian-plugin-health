import { Notice, Plugin } from "obsidian";
import { assessPlugin, type PluginHealth } from "./health";
import { readInstalledPlugins } from "./installed";
import { fetchRegistry, type RegistrySnapshot } from "./registry";
import { DEFAULT_SETTINGS, PluginHealthSettingTab, type PluginHealthSettings } from "./settings";
import { PluginHealthView, VIEW_TYPE_PLUGIN_HEALTH } from "./view";

export interface HealthReport {
	results: PluginHealth[];
	fetchedAt: number | null;
	error: string | null;
}

interface StoredData {
	settings?: Partial<PluginHealthSettings>;
	cache?: RegistrySnapshot | null;
}

export default class PluginHealthPlugin extends Plugin {
	settings: PluginHealthSettings = { ...DEFAULT_SETTINGS };
	private cache: RegistrySnapshot | null = null;

	async onload(): Promise<void> {
		const stored = ((await this.loadData()) ?? {}) as StoredData;
		this.settings = { ...DEFAULT_SETTINGS, ...stored.settings };
		this.cache = stored.cache ?? null;

		this.registerView(VIEW_TYPE_PLUGIN_HEALTH, (leaf) => new PluginHealthView(leaf, this));
		this.addRibbonIcon("heart-pulse", "Open Plugin Health", () => void this.activateView());

		this.addCommand({ id: "open", name: "Open overview", callback: () => void this.activateView() });
		this.addCommand({
			id: "refresh",
			name: "Refresh directory data",
			callback: async () => {
				await this.getReport(true);
				this.refreshViews();
			},
		});

		this.addSettingTab(new PluginHealthSettingTab(this.app, this));

		this.app.workspace.onLayoutReady(() => {
			if (this.settings.notifyOnStartup) void this.warnOnStartup();
		});
	}

	async saveSettings(): Promise<void> {
		await this.saveData({ settings: this.settings, cache: this.cache } satisfies StoredData);
	}

	/** Reads the installed plugins and rates them, downloading fresh directory data when the cache is old. */
	async getReport(forceRefresh = false): Promise<HealthReport> {
		const installed = await readInstalledPlugins(this.app);
		const ids = installed.map((p) => p.id);

		const maxAge = this.settings.cacheHours * 60 * 60 * 1000;
		const cache = this.cache;
		const needsFetch =
			forceRefresh ||
			!cache ||
			Date.now() - cache.fetchedAt > maxAge ||
			ids.some((id) => !cache.checkedIds.includes(id));

		let error: string | null = null;
		if (needsFetch && ids.length > 0) {
			try {
				this.cache = await fetchRegistry(ids);
				await this.saveSettings();
			} catch (e) {
				console.error("Plugin Health: could not fetch the plugin directory", e);
				error = this.cache
					? "Could not reach the plugin directory. Showing the last saved data."
					: "Could not reach the plugin directory. Check your connection and refresh.";
			}
		}

		const snapshot = this.cache;
		if (!snapshot) return { results: [], fetchedAt: null, error };
		return {
			results: installed.map((plugin) => assessPlugin(plugin, snapshot, this.settings)),
			fetchedAt: snapshot.fetchedAt,
			error,
		};
	}

	async activateView(): Promise<void> {
		const { workspace } = this.app;
		let leaf = workspace.getLeavesOfType(VIEW_TYPE_PLUGIN_HEALTH)[0];
		if (!leaf) {
			const rightLeaf = workspace.getRightLeaf(false);
			if (!rightLeaf) return;
			leaf = rightLeaf;
			await leaf.setViewState({ type: VIEW_TYPE_PLUGIN_HEALTH, active: true });
		}
		await workspace.revealLeaf(leaf);
	}

	refreshViews(): void {
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_PLUGIN_HEALTH)) {
			if (leaf.view instanceof PluginHealthView) void leaf.view.render();
		}
	}

	private async warnOnStartup(): Promise<void> {
		const { results } = await this.getReport();
		const enabled = results.filter((r) => r.plugin.enabled);
		const removed = enabled.filter((r) => r.status === "removed").length;
		const stale = enabled.filter((r) => r.status === "stale").length;
		if (removed === 0 && stale === 0) return;

		const parts: string[] = [];
		if (removed > 0) parts.push(`${removed} removed from the directory`);
		if (stale > 0) parts.push(`${stale} stale`);
		new Notice(`Plugin Health: of your enabled plugins, ${parts.join(" and ")}. Open Plugin Health to see which.`, 10000);
	}
}
