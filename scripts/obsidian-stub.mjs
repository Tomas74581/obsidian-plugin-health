// Stand-in for the "obsidian" module so the plugin's rules can run in Node, outside Obsidian.
export async function requestUrl({ url }) {
	const response = await fetch(url);
	if (!response.ok) throw new Error(`${response.status} ${url}`);
	return { json: await response.json() };
}

export const normalizePath = (path) => path.replace(/\/+/g, "/");
export class App {}
export class Plugin {}
export class PluginSettingTab {}
export class Setting {}
