# Plugin Health

An Obsidian plugin that shows how healthy your installed community plugins are: how recently each one was released, how widely it is used, whether it works on mobile, and whether it is still in Obsidian's official plugin directory.

This is **version 0.1, a first prototype** for the design phase of our SECO group project (ITU, autumn 2026). It is meant for us to try out, analyse and make design decisions about, and is not a finished product. The open design decisions are in [DESIGN.md](DESIGN.md).

## What it does

Click the heart-pulse icon in the left ribbon, or run **Plugin Health: Open overview** from the command palette (Cmd/Ctrl+P). A panel opens in the right sidebar and gives each installed community plugin one status:

| Status | Meaning (defaults, adjustable in settings) |
|---|---|
| **Removed** | Removed from the official directory, with the reason Obsidian gives |
| **Stale** | No release for more than 12 months |
| **Quiet** | Last release between 6 and 12 months ago |
| **Active** | Released within the last 6 months |
| **Not in directory** | Never listed: installed by hand, through BRAT, or your own plugin |
| **No data** | Listed, but there are no release statistics yet |

Each plugin also shows its download count, whether it is desktop-only, the installed version, and whether a newer version exists. Click a status chip at the top to show only that status.

**Data and privacy:** the plugin reads the installed plugins' `manifest.json` files in your vault and downloads three public files from Obsidian's registry on GitHub ([obsidianmd/obsidian-releases](https://github.com/obsidianmd/obsidian-releases)): `community-plugins.json`, `community-plugin-stats.json` and `community-plugins-removed.json`. Nothing about you or your vault is sent. GitHub sees an ordinary download request. The data is cached for 24 hours.

## Install it in Obsidian

> Use a **test vault** while we work on this, not your main vault. To create one, go to Obsidian → *Open another vault* → *Create new vault*.

The repository is private, so you must be added as a collaborator on GitHub before you can see it.

### Option A: download the files (no programming tools needed)

1. Go to the [latest release](../../releases/latest) and download **`main.js`**, **`manifest.json`** and **`styles.css`**.
2. Open your vault's folder. Its settings folder `.obsidian` is hidden:
   - **macOS Finder:** press **Cmd+Shift+.** (full stop) to show hidden files.
   - **Windows Explorer:** *View* → *Show* → *Hidden items*.
   - In Obsidian, you can also go to *Settings → Community plugins* and click the folder icon next to "Installed plugins". This opens `.obsidian/plugins` directly.
3. Inside `.obsidian/plugins/`, create a folder named exactly **`plugin-health`**. If `plugins` doesn't exist, create it too.
4. Put the three files into it:
   ```
   <your vault>/.obsidian/plugins/plugin-health/
   ├── main.js
   ├── manifest.json
   └── styles.css
   ```
5. In Obsidian, open **Settings → Community plugins**:
   - If you see **Turn on community plugins** (Restricted mode), click it.
   - Click the **reload** icon next to "Installed plugins".
   - Switch on **Plugin Health**.
6. Click the heart-pulse icon in the left ribbon.

To update to a newer version, replace the three files, then turn the plugin off and on again under *Community plugins*.

### Option B: clone and build (for changing the code)

Requires [Node.js](https://nodejs.org) 18 or newer and git.

```bash
# Clone straight into the test vault's plugin folder
cd "<your vault>/.obsidian/plugins"
git clone https://github.com/Tomas74581/obsidian-plugin-health.git plugin-health
cd plugin-health
npm install
npm run build      # creates main.js
```

Then follow step 5 above.

While developing, `npm run dev` rebuilds `main.js` whenever a file in `src/` changes. Reload Obsidian to pick up the change: open the command palette and run *Reload app without saving*, or turn the plugin off and on again.

### Mobile

Obsidian's mobile apps can run the plugin, but there is no easy way to copy files into `.obsidian` on a phone. If you sync your vault (Obsidian Sync, iCloud and so on), install it on desktop and sync community plugins to the phone.

## Evaluation: the rules applied to the whole directory

`npm run evaluate` applies the plugin's status rules (the same code in `src/health.ts`) to every plugin in Obsidian's official directory, without any vault. It reads only the public registry on GitHub and prints:

1. the status of every listed plugin today, also split into plugins listed a year ago and plugins added since;
2. downloads per status, and the stale plugins with over a million downloads;
3. how the counts change with other thresholds;
4. a back-test: the directory as it was a year ago, and what has happened to each status since (removed, delisted, released again);
5. how many delisted plugins appear on Obsidian's removed list.

Results are saved to `evaluation/results-<date>.json`. The registry changes daily, so state the data date when using the numbers.

## Code overview

| File | Does |
|---|---|
| `src/main.ts` | Plugin entry point: commands, ribbon icon, caching, startup notice |
| `src/installed.ts` | Reads installed plugins from `.obsidian/plugins/*/manifest.json` |
| `src/registry.ts` | Downloads the public registry files and keeps the entries for installed plugins |
| `src/health.ts` | Decides each plugin's status: **the rules we may want to change live here** |
| `src/view.ts` | The sidebar panel: summary, filter, sorting, cards and table |
| `src/settings.ts` | Settings tab: thresholds, layout, colour-coding, startup notice |
| `styles.css` | Colours and layout; all colours come from the active Obsidian theme |

The plugin uses only Obsidian's public plugin API, as any third-party developer would.
