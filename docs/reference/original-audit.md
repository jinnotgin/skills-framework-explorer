# Skills Framework Explorer — initial audit

**I’d recommend a substantial v2 update.** The underlying architecture is worth retaining, but the project should evolve from a data explorer into an enterprise analysis tool.

The design objective should be **maximum productivity, accuracy and confidence in the results**.

I’ve reviewed the codebase, inspected the bundled dataset, run the analysis engine against the actual data, and verified the existing tests and production build. No project files have been changed.

## 1. Current assessment

| Area | Assessment | Priority |
|---|---|---|
| Data freshness | Refresh due | High |
| Data integrity | Generally healthy, with exceptions | High |
| Analysis accuracy | Confirmed comparison limitations | Critical |
| Performance | Expensive initial processing | High |
| Enterprise usability | Substantial workflow improvements needed | High |
| Export and reporting | Limited | High |
| Code architecture | Good foundation | Medium |
| Automated testing | Passing, insufficient coverage | High |
| Accessibility | Gaps in keyboard interaction | Medium |

## 2. Data refresh

The current bundled dataset was generated on **30 April 2026**, almost eight months ago.

| Dataset | Current records |
|---|---:|
| Sectors | 39 |
| Job roles | 2,030 |
| Role-to-competency mappings | 44,527 |
| Knowledge and ability records | 150,034 |
| TSC-to-unique-skill mappings | 12,183 |
| Official unique skills | 2,201 |
| Work function and task records | 40,372 |

### What checked out

- All 44,527 competency assignments reference existing roles.
- All assignments resolve to skill mappings and corresponding proficiency records.
- No duplicate role, competency code and proficiency combinations were found.

### What needs investigation

- **30 roles across Arts and Design have no competency assignments.**
- The dataset's internal generation timestamp is empty, although a separate metadata file provides one.
- There is no reliable record of the official source workbook versions.
- The repository retains an older 2025 Q4 dataset.
- I haven't established the latest available official workbook release, so the precise changes since April remain unverified.

### Recommendation

Build a repeatable data refresh process that produces a validation report containing additions, removals, changed proficiency levels, missing mappings and source versions.

Every release should be traceable to its original workbooks.

## 3. Accuracy audit

This is where I would start development.

### 🔴 A. The gap comparison can hide differences

The current comparison logic evaluates the highest proficiency level on each side.

I reproduced this example using the actual dataset.

| Advocacy and Representation | Proficiency |
|---|---|
| Senior Youth Worker | 4 |
| Social Worker | 3, 4 |

The current **Gaps only** filter excludes this difference because both maximum levels are 4.

That behaviour may be appropriate for maximum-level comparisons, but the interface doesn't communicate that distinction.

I would introduce explicit comparison modes for:

- Missing skills
- Higher proficiency required
- Lower proficiency required
- Different proficiency combinations
- Identical requirements

[CompareView.vue:225](/Users/jin/Documents/GitHub/skills-framework-explorer/src/components/results/CompareView.vue:225)

### 🔴 B. Unique skill counts need clearer definitions

The official unique skills list contains **2,201 entries**.

Running the current analysis engine across all roles produces **3,534 distinct skill variants**.

The application deliberately separates skills with different competency definitions, even when their parent skill names match.

There is value in that distinction. However, enterprise users need to understand exactly what their numbers represent.

I would distinguish three concepts throughout the application.

- Official unique skills
- Skill definition variants
- Individual TSC and CCS requirements

[analysis.ts:340](/Users/jin/Documents/GitHub/skills-framework-explorer/src/lib/skills-framework/analysis.ts:340)

### 🟠 C. Identical role labels across sectors

I found three groups of ambiguous role labels.

For example, both of these appear as `Production Manager · Production` in the comparison selector.

- BioPharmaceuticals Manufacturing
- Food Manufacturing

The underlying identifiers are distinct, but users can select the wrong role without realising it.

[utils.ts:37](/Users/jin/Documents/GitHub/skills-framework-explorer/src/lib/skills-framework/utils.ts:37)

### 🟠 D. Missing data can be interpreted as a skills gap

Those 30 roles without competency assignments need an explicit **Data unavailable** state.

Otherwise, a comparison against another role could incorrectly suggest that every competency is missing.

### 🟠 E. Mapping fallback requires safeguards

The analysis engine falls back to matching competency codes without proficiency when an exact match cannot be found.

The current bundled data passes exact matching, but future workbook uploads could trigger that fallback silently.

Enterprise analysis should surface these exceptions and provide a downloadable validation report.

## 4. Performance and technical audit

The existing technology stack is sensible.

Vue 3, TypeScript, Pinia, IndexedDB and client-side processing remain a good fit for this product. I would retain them.

| Measurement | Result |
|---|---:|
| Existing automated tests | 18/18 passed |
| Production build | Passed |
| Compressed dataset | 6.5 MB |
| Uncompressed JSON | Approximately 148 MB |
| Main JavaScript bundle | 727 KB |
| Full role analysis in local Node benchmark | 4.87 seconds |

The benchmark measures the analysis function alone, excluding download, decompression, parsing and rendering.

### Main engineering opportunities

- Index competencies by role instead of repeatedly filtering large arrays.
- Move expensive initial analysis away from the main UI thread.
- Review the need to precompute every role on initial load.
- Split heavyweight workbook dependencies from the initial application bundle.
- Consolidate duplicated desktop and mobile role-selection logic.
- Add regression tests using representative production data.
- Add end-to-end tests covering selection, comparison, filtering and exports.

The current analysis algorithm repeatedly scans competency rows for individual roles, which is an important optimisation opportunity.

[analysis.ts:480](/Users/jin/Documents/GitHub/skills-framework-explorer/src/lib/skills-framework/analysis.ts:480)

## 5. UI direction — enterprise productivity

I would approach this as professional software used repeatedly by HR teams, workforce planners, L&D professionals, consultants and curriculum designers.

Useful design references would be **Excel, Power BI, AG Grid and SAP Fiori**.

### Design principles

| Element | Proposed direction |
|---|---|
| Information density | High, with adjustable compactness |
| Navigation | Persistent and predictable |
| Typography | Compact, highly legible |
| Colour | Neutral surfaces with restrained functional colour |
| Tables | Sortable, filterable, resizable |
| Interaction | Keyboard-first, efficient mouse workflows |
| Animation | Minimal |
| Borders | Thin, consistent separators |
| Rounded corners | Subtle |
| Feedback | Explicit selection, processing and data states |
| Empty states | Concise, actionable instructions |

I would remove decorative emoji, oversized empty states, unnecessary whitespace and repetitive explanatory copy.

### Proposed application structure

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Skills Framework Explorer                   Dataset ▾   Export ▾    │
├──────────────┬─────────────────────────────────────┬─────────────────┤
│ ROLE FILTERS │ Roles  Skills  Compare  Matrix      │ INSPECTOR       │
│              ├─────────────────────────────────────┤                 │
│ Search       │ Search    Filters   Columns   View  │ Skill details   │
│              ├─────────────────────────────────────┤                 │
│ Sector       │ Skill             Type   Level  Gap │ Description     │
│ Track        │ ─────────────────────────────────── │                 │
│ Job Role     │                                     │ Proficiency     │
│              │                                     │                 │
│ ☑ Role A     │       Dense results table           │ Knowledge       │
│ ☑ Role B     │                                     │                 │
│ ☐ Role C     │                                     │ Abilities       │
│              │                                     │                 │
│              │                                     │ Related TSCs    │
├──────────────┴─────────────────────────────────────┴─────────────────┤
│ 2 roles selected    64 skills    12 differences    Data version     │
└──────────────────────────────────────────────────────────────────────┘
```

The entire workspace should be resizable, with collapsible side panels and independently scrollable results.

### Most valuable workflow improvements

**1. Persistent role selection**

Users should be able to add and remove roles without repeatedly opening a selection interface and running another analysis.

**2. Multi-role competency matrix**

Potentially the most valuable new feature.

| Skill | Role A | Role B | Role C | Role D |
|---|---:|---:|---:|---:|
| Project Management | 3 | 4 | 5 | 5 |
| Stakeholder Management | 2 | 3 | 4 | 5 |
| Data Analytics | — | 3 | 3 | 4 |
| Strategic Planning | — | — | 4 | 5 |

*Illustrative data.*

This supports career pathway planning, competency benchmarking, curriculum mapping and workforce development.

**3. Professional exports**

Currently, the application exposes a JSON dataset export for uploaded data. It needs analysis-level exports.

- Excel competency matrices
- Role comparison reports
- Skills gap reports
- Knowledge and abilities extracts
- CSV exports of filtered results
- Copy selected rows directly into Excel

**4. Global search**

Search across roles, sectors, tracks, skill titles, competency codes, knowledge and abilities.

**5. Saved workspaces**

Allow users to save role selections, filters, column configurations and comparison settings locally.

**6. Data provenance**

Every competency should be traceable back to its source sector, code, proficiency, mapping and dataset version.

## 6. Recommended implementation sequence

| Phase | Scope |
|---|---|
| **1 — Data integrity** | Acquire latest workbooks, establish provenance, validate and compare releases |
| **2 — Accuracy** | Correct comparison semantics, clarify skill identities, handle incomplete data |
| **3 — Engineering** | Optimise indexing, processing, caching and regression coverage |
| **4 — Enterprise UI** | Rebuild workspace layout, navigation, tables, filters and inspector |
| **5 — Productivity** | Multi-role matrix, Excel exports, saved workspaces, keyboard shortcuts |
| **6 — Verification** | End-to-end testing, accessibility, performance and data reconciliation |

## 7. What I would preserve

- Fully client-side operation
- Local workbook uploads
- IndexedDB caching
- Shareable URL state
- Existing role-centric and skill-centric perspectives
- Detailed knowledge and ability inspection
- Static hosting compatibility

These are valuable foundations for an enterprise tool, particularly for organisations that prefer local data processing.

---

**My recommendation is to treat this as a major version upgrade.** The highest-value outcome is a dependable competency analysis workbench where someone can select dozens of roles, identify meaningful differences, inspect their source requirements and produce a usable Excel report in minutes.

The UI assessment above is based on the component implementation and workflow logic. A rendered visual and interaction audit is still outstanding, as is verification against the latest official workbooks.

No changes have been made to the repository.
