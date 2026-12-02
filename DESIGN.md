# Design decisions for the group

Version 0.1 makes a first choice on each point below, so we have something concrete to look at. **None of these choices are final.** We decide them together, and the reasons we give become the design rationale in the report. Where the plugin has a setting for a choice, you can switch between the variants and compare them yourself.

## Why the plugin exists (from our analysis)

1. **Technical:** plugins run without a sandbox, so the architecture does not control what a plugin does.
2. **Governance:** control is placed at the official directory instead, through review, automated scanning (since May 2026) and removal.
3. **Users:** whatever the directory does not catch is left to the user, who decides which plugins to trust with little information. Nothing in Obsidian tells you that a plugin you rely on has stopped being maintained or has been removed.

Plugin Health gives the user the information that the directory already has but does not show for installed plugins.

## Decisions to make

### 1. What counts as "healthy"?

v0.1 uses **time since the last release**, with two thresholds: active up to 6 months, stale after 12 months, quiet in between. You can change them in *Settings → Plugin Health*.

Something to discuss: in a test vault, **Dataview** comes out as *Stale* (last release about 1.6 years ago) while having 5.3 million downloads. A mature, finished plugin may simply not need releases. Options:
- keep time since release, but word it more carefully (see 2);
- combine release age with downloads or other signals;
- add GitHub activity (commits, open issues), which needs the GitHub API, with rate limits and a request per plugin;
- show the facts without a status at all.

### 2. Judgment or information?

v0.1 gives a verdict ("Stale") **and** the fact ("Last release 1.6 years ago"). Alternatives: facts only, or softer words ("No recent releases"). A verdict is quicker to read, but it can be unfair to a plugin and may make users worry about something harmless.

### 3. Colour-coding

v0.1 uses traffic-light colours: green active, yellow quiet, orange stale, red removed, purple not in directory, grey no data. The colours come from the user's theme. The status is always shown as an **icon and a word too**, so it does not depend on colour alone (colour blindness, accessibility). *Setting: Colour-coding on/off.*

Questions: are six colours too many? Should "not in directory" be a warning colour or neutral? It is not bad in itself; it means the plugin was not reviewed by Obsidian.

### 4. Layout

*Setting: Layout → Cards / Table.*
- **Cards** (default) fit the narrow right sidebar.
- **Table** is easier to compare and sort, but needs a wide pane. Drag the panel into the main area to try it.

### 5. Where and when the user sees it

v0.1 is a **panel that the user opens** (ribbon icon or command). The **startup notice** is opt-in. *Setting: Warn on startup.*
Alternatives: a status-bar counter, a section on the *Community plugins* settings page, or a warning only when something changes (a plugin is removed). This is the trade-off between awareness and being annoying.

### 6. Plugins outside the directory

Plugins installed by hand or through BRAT are shown as **Not in directory**. This links to the supervisor's question about **alternatives to the official store**: such plugins were never reviewed or scanned, and the directory's information does not cover them.

### 7. What we do not show (yet)

- **Disclosures.** Obsidian's developer policies require plugins to disclose network use, accounts, payments and access to files outside the vault, but only in the README, not in a machine-readable field. Showing this automatically would need a manifest change that Obsidian owns.
- **Permissions like the app stores.** Obsidian says it cannot reliably restrict plugins to specific permissions, so a permission list would describe a plugin but not limit it.
- **Ratings or reviews.** These would need user accounts or tracking, which clashes with the manifesto's "Private". v0.1 deliberately uses only public data that needs no user data.

### 8. Scope: an addition, or a change to the directory?

v0.1 is a community plugin, an addition built on the open part of the ecosystem. The bigger version would show the same information **in the official directory before installing** a plugin. Only Obsidian can build that, so it would be a mock-up and future work.

## Questions to settle with screenshots or a short test

- Can a user say which of their plugins they should worry about within 10 seconds?
- Do users understand "Quiet" vs "Stale"?
- Would they change anything (update, replace, remove a plugin) after seeing it?
- Does the startup notice help or annoy?
