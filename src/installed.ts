import { App, normalizePath } from "obsidian";

export interface InstalledPlugin {
	id: string;
	name: string;
	version: string;
	author: string;
	isDesktopOnly: boolean;
	enabled: boolean;
}

/**
 * Reads the community plugins installed in this vault from their manifest files.
 * Uses only the public vault adapter, the same files any plugin can read; no internal API.
 */
export async function readInstalledPlugins(app: App): Promise<InstalledPlugin[]> {
	const adapter = app.vault.adapter;
	const configDir = app.vault.configDir;
	const pluginsDir = normalizePath(`${configDir}/plugins`);
	if (!(await adapter.exists(pluginsDir))) return [];

	const enabled = new Set(await readJson<string[]>(app, normalizePath(`${configDir}/community-plugins.json`)) ?? []);
	const { folders } = await adapter.list(pluginsDir);

	const plugins: InstalledPlugin[] = [];
	for (const folder of folders) {
		const manifest = await readJson<Record<string, unknown>>(app, normalizePath(`${folder}/manifest.json`));
		if (!manifest || typeof manifest.id !== "string") continue;
		plugins.push({
			id: manifest.id,
			name: typeof manifest.name === "string" ? manifest.name : manifest.id,
			version: typeof manifest.version === "string" ? manifest.version : "?",
			author: typeof manifest.author === "string" ? manifest.author : "",
			isDesktopOnly: manifest.isDesktopOnly === true,
			enabled: enabled.has(manifest.id),
		});
	}
	return plugins;
}

async function readJson<T>(app: App, path: string): Promise<T | null> {
	try {
		if (!(await app.vault.adapter.exists(path))) return null;
		return JSON.parse(await app.vault.adapter.read(path)) as T;
	} catch {
		return null;
	}
}
