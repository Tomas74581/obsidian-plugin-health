import { ItemView, WorkspaceLeaf, setIcon } from "obsidian";
import { STATUSES, STATUS_ORDER, formatAge, formatDownloads, type HealthStatus, type PluginHealth } from "./health";
import type PluginHealthPlugin from "./main";

export const VIEW_TYPE_PLUGIN_HEALTH = "plugin-health-view";

type SortKey = "status" | "name" | "updated" | "downloads";

const SORT_LABELS: Record<SortKey, string> = {
	status: "Most urgent first",
	name: "Name",
	updated: "Last release, oldest first",
	downloads: "Downloads, most first",
};

export class PluginHealthView extends ItemView {
	private filter: HealthStatus | null = null;
	private sort: SortKey = "status";
	private renderId = 0;

	constructor(leaf: WorkspaceLeaf, private plugin: PluginHealthPlugin) {
		super(leaf);
	}

	getViewType(): string {
		return VIEW_TYPE_PLUGIN_HEALTH;
	}

	getDisplayText(): string {
		return "Plugin Health";
	}

	getIcon(): string {
		return "heart-pulse";
	}

	async onOpen(): Promise<void> {
		await this.render();
	}

	async render(forceRefresh = false): Promise<void> {
		const renderId = ++this.renderId;
		const root = this.contentEl;
		root.addClass("plugin-health");
		if (root.childElementCount === 0 || forceRefresh) {
			root.empty();
			root.createDiv({ cls: "ph-loading", text: "Checking your plugins…" });
		}

		const report = await this.plugin.getReport(forceRefresh);
		if (renderId !== this.renderId) return; // a newer render has started

		const settings = this.plugin.settings;
		root.empty();
		root.toggleClass("ph-no-color", !settings.colorCoding);

		this.renderHeader(root, report.fetchedAt);
		if (report.error) root.createDiv({ cls: "ph-error", text: report.error });

		const visible = report.results.filter((r) => settings.showDisabled || r.plugin.enabled);
		if (visible.length === 0) {
			if (!report.error) root.createDiv({ cls: "ph-empty", text: "No community plugins are installed in this vault." });
			return;
		}

		this.renderSummary(root, visible);
		this.renderControls(root);

		const shown = this.sorted(visible.filter((r) => this.filter === null || r.status === this.filter));
		if (settings.layout === "table") this.renderTable(root, shown);
		else this.renderCards(root, shown);
	}

	private renderHeader(root: HTMLElement, fetchedAt: number | null): void {
		const header = root.createDiv({ cls: "ph-header" });
		const titles = header.createDiv();
		titles.createEl("h4", { text: "Plugin Health" });
		titles.createDiv({
			cls: "ph-muted",
			text: fetchedAt
				? `Directory data from ${new Date(fetchedAt).toLocaleString()}`
				: "No directory data yet",
		});

		const refresh = header.createEl("button", { cls: "clickable-icon", attr: { "aria-label": "Refresh directory data" } });
		setIcon(refresh, "refresh-cw");
		refresh.onclick = () => void this.render(true);

		root.createDiv({
			cls: "ph-muted ph-intro",
			text: "Based on Obsidian's public plugin directory. Nothing about you or your vault is sent.",
		});
	}

	private renderSummary(root: HTMLElement, results: PluginHealth[]): void {
		const summary = root.createDiv({ cls: "ph-summary" });
		for (const status of STATUS_ORDER) {
			const count = results.filter((r) => r.status === status).length;
			if (count === 0) continue;
			const chip = summary.createEl("button", {
				cls: "ph-chip",
				attr: { "data-status": status, "aria-pressed": String(this.filter === status), title: STATUSES[status].description },
			});
			setIcon(chip.createSpan({ cls: "ph-icon" }), STATUSES[status].icon);
			chip.createSpan({ text: `${STATUSES[status].label} ${count}` });
			chip.onclick = () => {
				this.filter = this.filter === status ? null : status;
				void this.render();
			};
		}
	}

	private renderControls(root: HTMLElement): void {
		const controls = root.createDiv({ cls: "ph-controls" });
		controls.createSpan({ cls: "ph-muted", text: "Sort by" });
		const select = controls.createEl("select", { cls: "dropdown" });
		for (const [key, label] of Object.entries(SORT_LABELS)) {
			select.createEl("option", { value: key, text: label });
		}
		select.value = this.sort;
		select.onchange = () => {
			this.sort = select.value as SortKey;
			void this.render();
		};
		if (this.filter) {
			const clear = controls.createEl("button", { text: `Only ${STATUSES[this.filter].label} · show all` });
			clear.onclick = () => {
				this.filter = null;
				void this.render();
			};
		}
	}

	private renderCards(root: HTMLElement, results: PluginHealth[]): void {
		const list = root.createDiv({ cls: "ph-cards" });
		for (const r of results) {
			const card = list.createDiv({ cls: "ph-card", attr: { "data-status": r.status } });

			const head = card.createDiv({ cls: "ph-card-head" });
			this.renderBadge(head, r.status);
			this.renderName(head, r);

			const meta = card.createDiv({ cls: "ph-card-meta" });
			meta.createSpan({ text: this.releaseText(r) });
			if (r.downloads !== null) meta.createSpan({ text: `${formatDownloads(r.downloads)} downloads` });
			meta.createSpan({ text: r.plugin.isDesktopOnly ? "Desktop only" : "Desktop and mobile" });
			meta.createSpan({ text: this.versionText(r) });

			if (r.removedReason) card.createDiv({ cls: "ph-reason", text: `Reason given for removal: ${r.removedReason}` });
		}
	}

	private renderTable(root: HTMLElement, results: PluginHealth[]): void {
		const table = root.createEl("table", { cls: "ph-table" });
		const headRow = table.createEl("thead").createEl("tr");
		for (const heading of ["Status", "Plugin", "Last release", "Downloads", "Platforms", "Version"]) {
			headRow.createEl("th", { text: heading });
		}
		const body = table.createEl("tbody");
		for (const r of results) {
			const row = body.createEl("tr", { attr: { "data-status": r.status } });
			this.renderBadge(row.createEl("td"), r.status);
			const nameCell = row.createEl("td");
			this.renderName(nameCell, r);
			if (r.removedReason) nameCell.createDiv({ cls: "ph-reason", text: r.removedReason });
			row.createEl("td", { text: this.releaseText(r) });
			row.createEl("td", { text: r.downloads !== null ? formatDownloads(r.downloads) : "–" });
			row.createEl("td", { text: r.plugin.isDesktopOnly ? "Desktop only" : "Desktop and mobile" });
			row.createEl("td", { text: this.versionText(r) });
		}
	}

	private renderBadge(parent: HTMLElement, status: HealthStatus): void {
		const badge = parent.createSpan({ cls: "ph-badge", attr: { "data-status": status, title: STATUSES[status].description } });
		setIcon(badge.createSpan({ cls: "ph-icon" }), STATUSES[status].icon);
		badge.createSpan({ text: STATUSES[status].label });
	}

	private renderName(parent: HTMLElement, r: PluginHealth): void {
		const name = parent.createSpan({ cls: "ph-name" });
		if (r.repo) name.createEl("a", { text: r.plugin.name, href: `https://github.com/${r.repo}` });
		else name.setText(r.plugin.name);
		if (!r.plugin.enabled) parent.createSpan({ cls: "ph-tag", text: "disabled" });
	}

	private releaseText(r: PluginHealth): string {
		if (r.daysSinceUpdate === null) return "Last release unknown";
		return `Last release ${formatAge(r.daysSinceUpdate)}`;
	}

	private versionText(r: PluginHealth): string {
		const installed = `v${r.plugin.version}`;
		return r.updateAvailable ? `${installed}, update ${r.latestVersion} available` : installed;
	}

	private sorted(results: PluginHealth[]): PluginHealth[] {
		const byName = (a: PluginHealth, b: PluginHealth) => a.plugin.name.localeCompare(b.plugin.name);
		const compare: Record<SortKey, (a: PluginHealth, b: PluginHealth) => number> = {
			status: (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || byName(a, b),
			name: byName,
			updated: (a, b) => (b.daysSinceUpdate ?? -1) - (a.daysSinceUpdate ?? -1) || byName(a, b),
			downloads: (a, b) => (b.downloads ?? -1) - (a.downloads ?? -1) || byName(a, b),
		};
		return [...results].sort(compare[this.sort]);
	}
}
