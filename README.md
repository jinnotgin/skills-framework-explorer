# Skills Framework Explorer

Vue 3 single-page app for exploring Singapore's SkillsFuture Skills Framework data. The app stays fully client-side: it ships with a preloaded dataset and can also parse the official XLSX workbooks directly in the browser.

## Stack

- Vue 3 + TypeScript
- Vite
- Pinia
- Vue Router
- Tailwind CSS
- JSZip + SheetJS (`xlsx`)
- Vitest

## Development

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
```

Unit tests:

```bash
npm test
```

## What the App Does

- Explore job roles by sector and track, with several of each at once
- Analyse selected roles into a role-centric skills view
- Compare two or more roles side by side, filter by what differs and focus on some of them
- Browse the same results from a skill-centric view
- Inspect proficiency levels, knowledge, abilities, related TSCs, and critical work functions

## Data Sources

The app supports two client-side data paths:

- Preloaded zip asset at `data/skills-framework-data.json.zip`
- Preloaded metadata asset at `data/skills-framework-data.meta.json`
- Manual upload of the official SkillsFuture XLSX workbooks:
  - Skills Framework Dataset workbook with `Job Role_Description`, `Job Role_TSC_CCS` (previously `Job Role_TCS_CCS`), `TSC_CCS_K&A`
  - TSC to Unique Skill Mapping workbook with `data` (previously `TSC to Unique Skill Mapping`)
  - Unique Skills List workbook with `Unique Skills List`


## Deployment Base Path

- Use `APP_BASE_PATH` to set the deployed base path for both routing/assets and preloaded dataset fetching.
- Example for GitHub Pages project sites: `APP_BASE_PATH=skills-framework-explorer`.
- Leave it unset for root deployment (`/`).
- Use `APP_ROUTER_MODE=hash` on static hosts without SPA rewrite support, such as GitHub Pages project sites.
- Leave `APP_ROUTER_MODE` unset to use standard history routing.

- `APP_SITE_URL` sets the full address used for the social preview image. It defaults to the GitHub Pages site.

## Install and offline use

Browsers can install the app from `public/manifest.webmanifest`. Production builds also write `sw.js` (from `src/sw.js`), which keeps the app's own files for offline use. It loads pages from the network first, so a deploy shows on the next load. The framework data stays in IndexedDB, so the first visit needs a connection and later ones do not.

The icons and social card are drawn from `public/favicon.svg` and `scripts/brand/og.html`. Run `node scripts/brand/render.mjs` after changing either.

## Notes

- Firebase & Github Pages now serves the Vite build output from `dist/`.
- The previous single-file implementation is preserved at `legacy/index-legacy.html` as a migration reference.

## Dataset maintenance

Run `node scripts/refresh-data.mjs --check` to validate the archive and list unavailable roles.
Run `node scripts/refresh-data.mjs framework.xlsx mapping.xlsx skills.xlsx` with all three official workbooks to prepare a local update. Review the manifest and `docs/data-changes.json`. A level change appears as one removed and one added assignment.

On Node 24, run `node scripts/refresh-data.mjs` to fetch the three public workbook links from the [Jobs-Skills Portal](https://jobsandskills.swda.gov.sg/skills-frameworks). The 23 December 2026 import used the Q3 2026 framework, September 2026 unique skills and June 2026 mapping. The manifest date records ingestion. It is not a publisher release date.

Each refresh records a version and its source for each workbook, even when the rows are unchanged. The refresh estimates the framework quarter and the other two release months from the XLSX modification date (UTC), falling back to the HTTP Last-Modified header. Missing dates show “Version unavailable”. To use a confirmed publisher label, add the workbook SHA-256 and label to `scripts/workbook-versions.json` and rerun the refresh. Overrides apply only to that exact file.

The scheduled workflow checks each Monday at 07:17 Singapore time and supports manual dispatch. It uses the three official download URLs by default. If the publisher moves them, override `SKILLS_WORKBOOK_URLS` with a JSON array of three public HTTPS URLs. Enable PR creation by GitHub Actions in repository settings. Only reviewed changes merged into main enter the existing Pages deployment.

For each assignment, match code and proficiency exactly. Preserve all distinct updated titles, counting the assignment once. Prefer the unique skills master for descriptions and flags. Mark titles absent from that master as mapping only. Never substitute previous titles or treat “No mapping” as a skill. New unresolved joins and newly empty roles fail validation. Investigate the affected keys against the workbook before editing `scripts/known-data-issues.json`. Remove resolved exceptions when reviewing each release.

## Workbench

Roles is a full-page finder: search, tick any number of sectors, and tick roles to select them. Open a role to read its profile, which does not change the selection. The selected roles stay in a bar on every page, where Add roles opens the same finder. Skills shows the selected roles or all skills, which can be narrowed to several sectors. Use / to focus the search on the current page and Escape to close the skill reader. Compare puts each selected role in its own column, with filters for what differs or matches and a focus list for looking at a few of them; its exports include every matching row and compared role across pages. Saved workspaces stay in local browser storage and reference role keys, so load the same source before restoring. Workbooks are processed on the device.

See the [audit transcript](docs/reference/original-audit.md) and [delivery plan](docs/enterprise-workbench.md).
