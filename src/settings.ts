import { App, PluginSettingTab, Setting } from "obsidian";
import type PluginHealthPlugin from "./main";

// Several of these settings exist so the group can compare design variants (see DESIGN.md).
export interface PluginHealthSettings {
	activeMonths: number;
	staleMonths: number;
	layout: "cards" | "table";
	colorCoding: boolean;
	showDisabled: boolean;
	notifyOnStartup: boolean;
	cacheHours: number;
}

export const DEFAULT_SETTINGS: PluginHealthSettings = {
	activeMonths: 6,
	staleMonths: 12,
	layout: "cards",
	colorCoding: true,
	showDisabled: true,
	notifyOnStartup: false,
	cacheHours: 24,
};

export class PluginHealthSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: PluginHealthPlugin) {
		super(app, plugin);
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		const settings = this.plugin.settings;
		const save = async () => {
			await this.plugin.saveSettings();
			this.plugin.refreshViews();
		};

		new Setting(containerEl).setName("Thresholds").setHeading();

		new Setting(containerEl)
			.setName("Active for")
			.setDesc("A plugin released within this many months counts as active.")
			.addSlider((slider) =>
				slider.setLimits(1, 24, 1).setDynamicTooltip().setValue(settings.activeMonths).onChange(async (value) => {
					settings.activeMonths = value;
					settings.staleMonths = Math.max(settings.staleMonths, value);
					await save();
				})
			);

		new Setting(containerEl)
			.setName("Stale after")
			.setDesc("A plugin with no release for more than this many months counts as stale. Between the two it is quiet.")
			.addSlider((slider) =>
				slider.setLimits(1, 48, 1).setDynamicTooltip().setValue(settings.staleMonths).onChange(async (value) => {
					settings.staleMonths = Math.max(value, settings.activeMonths);
					await save();
				})
			);

		new Setting(containerEl).setName("Display").setHeading();

		new Setting(containerEl)
			.setName("Layout")
			.setDesc("Cards fit the sidebar; a table fits a full tab.")
			.addDropdown((dropdown) =>
				dropdown
					.addOptions({ cards: "Cards", table: "Table" })
					.setValue(settings.layout)
					.onChange(async (value) => {
						settings.layout = value as PluginHealthSettings["layout"];
						await save();
					})
			);

		new Setting(containerEl)
			.setName("Colour-coding")
			.setDesc("Colour the status labels. When off, status is shown by icon and text only.")
			.addToggle((toggle) =>
				toggle.setValue(settings.colorCoding).onChange(async (value) => {
					settings.colorCoding = value;
					await save();
				})
			);

		new Setting(containerEl)
			.setName("Show disabled plugins")
			.setDesc("Include plugins that are installed but switched off.")
			.addToggle((toggle) =>
				toggle.setValue(settings.showDisabled).onChange(async (value) => {
					settings.showDisabled = value;
					await save();
				})
			);

		new Setting(containerEl).setName("Behaviour").setHeading();

		new Setting(containerEl)
			.setName("Warn on startup")
			.setDesc("Show a notice when Obsidian starts if an installed plugin has been removed from the directory or is stale.")
			.addToggle((toggle) =>
				toggle.setValue(settings.notifyOnStartup).onChange(async (value) => {
					settings.notifyOnStartup = value;
					await save();
				})
			);

		new Setting(containerEl)
			.setName("Refresh data every")
			.setDesc("Hours before the directory data is downloaded again. You can always refresh by hand.")
			.addSlider((slider) =>
				slider.setLimits(1, 168, 1).setDynamicTooltip().setValue(settings.cacheHours).onChange(async (value) => {
					settings.cacheHours = value;
					await save();
				})
			);
	}
}
