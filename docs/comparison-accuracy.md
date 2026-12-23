# Comparison accuracy audit · 23 December 2026

## Finding

Product Manager and Design Facilitator in Design / Business share Emerging Technology Synthesis. The framework gives the manager level 4 (`DSN-SNA-4011-1.1-1`) and the facilitator level 3 (`DSN-SNA-3011-1.1`). Levels 3 and 5 use the base revision and levels 4 and 6 append `-1`. All four have the same framework title, description, sector, type and category. Previously the comparison displayed two missing assignments. It now displays one level difference. Each role retains its own code, proficiency description, knowledge and ability items.

## Method and limits

I examined all 12,326 mapping rows in the [bundled release](../public/data/skills-framework-data.meta.json). For numeric codes whose first competency digit matches the assigned level, I grouped by parent title, code prefix, remaining three digits and dotted revision. All 172 groups containing mixed trailing suffixes paired a base code with `-1`, had disjoint level sets and shared the framework metadata above.

The analysis reconciles these pairs only if the parent metadata also agrees. This is an inference from the published records. It does not establish a general meaning for suffixes. The rule does not remove other suffixes or collapse different revisions. The existing independent test for identical complete proficiency content across families still applies. Comparisons explicitly label remaining same-title variants and expose their codes.

## Results

- The global index changed from 3,516 to 3,360 variants across 2,054 assigned parent titles. The number of reconciled mapping groups differs from the change in index size because the index includes only assigned variants and already combines identical content.
- Among 525 titles with multiple variants I checked all 4,851 remaining same-title pairs. Only 89 shared a sector. Of these, 66 also shared a source title and description. For example, 360 Degree Camera Operations spans revisions 1.1 and 1.2. The source title alone cannot establish whether those revisions have equivalent requirements.
- The Design comparison now shows 41 variants, 34 differences and 12 shared skills at different levels. The previous counts were 42, 35 and 11.
- The cache schema changed to 6. Deep links to a formerly split variant can require selecting the skill again.

Run `npx vitest run tests/unit/analysis.test.ts tests/unit/bundled-data.test.ts tests/unit/preloaded-repository.test.ts` to verify the source example, negative cases, assignment reconciliation and cache behavior.
