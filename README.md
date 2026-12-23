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

- Explore job roles by sector and track
- Analyse selected roles into a role-centric skills view
- Compare two analysed roles side by side
- Browse the same results from a skill-centric view
- Inspect proficiency levels, knowledge, abilities, related TSCs, and critical work functions

## Data Sources

The app supports two client-side data paths:

- Preloaded zip asset at `data/skills-framework-data.json.zip`
- Preloaded metadata asset at `data/skills-framework-data.meta.json`
- Manual upload of the official SkillsFuture XLSX workbooks:
  - Skills Framework Dataset workbook with `Job Role_Description`, `Job Role_TCS_CCS`, `TSC_CCS_K&A`
  - TSC to Unique Skill Mapping workbook with `TSC to Unique Skill Mapping`
  - Unique Skills List workbook with `Unique Skills List`


## Deployment Base Path

- Use `APP_BASE_PATH` to set the deployed base path for both routing/assets and preloaded dataset fetching.
- Example for GitHub Pages project sites: `APP_BASE_PATH=skills-framework-explorer`.
- Leave it unset for root deployment (`/`).
- Use `APP_ROUTER_MODE=hash` on static hosts without SPA rewrite support, such as GitHub Pages project sites.
- Leave `APP_ROUTER_MODE` unset to use standard history routing.

## Notes

- Firebase & Github Pages now serves the Vite build output from `dist/`.
- The previous single-file implementation is preserved at `legacy/index-legacy.html` as a migration reference.

## Dataset maintenance

Run `node scripts/refresh-data.mjs --check` to validate the archive and list unavailable roles.
Run `node scripts/refresh-data.mjs framework.xlsx mapping.xlsx skills.xlsx` with all three official workbooks to prepare a local update. Review the manifest and `docs/data-changes.json`. A level change appears as one removed and one added assignment.

The weekly Monday 07:17 Singapore check also supports manual dispatch. Set the repository Actions variable `SKILLS_WORKBOOK_URLS` to a JSON array of three public HTTPS workbook URLs from the publisher. Without it the job attempts discovery of three direct government XLSX links on the [Jobs-Skills Portal](https://jobsandskills.skillsfuture.gov.sg/skills-frameworks). Portal access and link format are unconfirmed. A blocked or ambiguous listing fails the job. Enable GitHub Actions PR creation to allow the separate proposal job on main. Only reviewed changes merged into main enter the existing Pages deployment.

See the [audit transcript](docs/reference/original-audit.md) and [delivery plan](docs/enterprise-workbench.md).
