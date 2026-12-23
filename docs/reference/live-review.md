# Live usability review before the second workbench pass

Claude Opus 5.6 reviewed the app at 8f2c47d using 1440 × 900 and 390 × 844 browser viewports. The phone check used a resized browser. The review covered role selection, skill navigation, a Design Product Manager and Design Facilitator comparison, search recovery, matrix and download checks.

## Acceptance checks

- Audit Emerging Technology Synthesis at levels 3 and 4, including the trailing code suffix. Check other same-title pairs and preserve legitimate distinctions.
- Retain role headers on scroll. Show how two requirements differ, with counts, consistent level encoding and explicit missing data.
- Make Back undo opening roles and skills. Keep reader navigation, deep links, flags and focus restoration consistent across entry points.
- Isolate searches by view, offer a reset on empty states and explain non-title matches.
- Identify role, date, filters and exact competency codes in exports. Distinguish copying displayed columns from exporting detailed requirements.
- Keep selected roles accessible, allow recovery after clearing, and avoid displaying global counts as filtered counts.
- Keep the compact index, docked desktop reader and full reading mode. Reduce mobile wrapping and toolbar height. Align navigation, density and focus styles across devices.
- Explain framework terminology and enlarge small controls.

The review did not exercise workspace changes, workbook uploads, screen readers, physical phones or desktop spreadsheet applications.

## Outcome

All eight acceptance checks were implemented and rechecked in a browser at 1440 × 900 and 390 × 844. A second independent review then found gaps in three of them: chips overflowed or looked identical for long and shared role names match reasons hid the variant's sector and code, and some phone controls were small. These and the review's other findings were then fixed.

A role with a few unmatched requirements can now be compared. The gap is named on screen and in exports. A role is marked N/A only when it has no requirements or more than half are unmatched. In the bundled release, 24 roles moved from blocked to comparable; 1 remains N/A for unmatched data and 29 have no published requirements. A measured first-load progress bar was added at the same time. The exclusions above still apply.
