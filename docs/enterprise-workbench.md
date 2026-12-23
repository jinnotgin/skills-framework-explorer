# Skills Framework Explorer v2 audit and delivery plan

23 December 2026 • baseline v13, main before enterprise-workbench

The product should help workforce planners, HR teams, curriculum designers and training providers find roles, check competency requirements and deliver a defensible report quickly. Preserve client-side processing, workbook uploads, IndexedDB, URL state, role analysis, skill browsing, side-by-side comparisons, proficiency details, knowledge, abilities, work functions and static deployment.

## Baseline

The bundled manifest dates the build to 30 April 2026. Its internal timestamp is empty and workbook release dates are unknown. The repository also holds a 2025 Q4 snapshot. Verify the source workbooks before declaring a refresh.

| Measure | Count |
|---|---:|
| Sectors | 39 |
| Roles | 2,030 |
| Role assignments | 44,527 |
| Knowledge and ability records | 150,034 |
| Mapping records | 12,183 |
| Official unique skills list rows | 2,201 |
| Work function and task rows | 40,372 |
| Derived skill variants | 3,534 |

All assignments matched a role, code and proficiency mapping, and a knowledge and ability record. No duplicate role/code/level assignments were found. Thirty Arts and Design roles had no assignments. A missing record cannot establish a skills gap.

The build and 18 tests passed. The 6.5 MB archive expands to about 148 MB of JSON. A local Node benchmark took 4.87 seconds for full role analysis alone. The initial JS bundle measured 727 KB. UI findings came from source review.

## Accuracy risks

1. Comparing maxima hides level differences. Advocacy and Representation requires 4 for Senior Youth Worker and 3 and 4 for Social Worker. Separate missing, shared, higher maximum, changed sets and identical requirements. These describe roles, never an individual's capabilities.
2. Distinguish official parent titles from definition variants and TSC/CCS requirements. Preserve codes, sectors, levels and source version in reports.
3. Three role and track labels collide across sectors, including Production Manager in Food Manufacturing and BioPharmaceuticals Manufacturing.
4. Mark unavailable roles and incomplete mappings. Avoid silently falling back from a missing proficiency to another level.

## Delivery sequence

1. Verify all three official workbooks, capture filenames, versions, checksums and dates, validate joins and publish a release diff before replacing data.
2. Correct comparison semantics and test missing data, role identity and variant handling.
3. Index assignments by role, avoid unnecessary recomputation, split heavy workbook code, investigate worker processing and profile cold and warm startup.
4. Use a compact, neutral workspace with persistent role selection, independent scrolling, keyboard controls, collapsible panels, dense tables and explicit dataset status. Preserve mobile access. Remove ornamental empty states. Prioritise readable labels, predictable focus and low interaction cost.
5. Add a multi-role matrix, search by code and content, filtered CSV and Excel reports, clipboard output and local saved workspaces. Extend column control, sorting and density options based on real workflow needs.
6. Verify deep links, uploads, caches, reports, role switching and responsive layouts. Reconcile exports against source data and track performance on representative devices.

## Acceptance workflow

Select roles from multiple sectors, change the selection without reopening a modal, compare two roles, inspect supporting statements, scan the matrix, export the filtered selection, then reopen the workspace. Check the same path with unavailable roles and workbook uploads. A user must be able to identify the source and scope of a result at every step.
