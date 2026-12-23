import type { GlobalSkillAnalysis, UniqueSkillAnalysis, SkillTsc } from './types';

export function delimited(rows: string[][], separator: string) {
  return rows
    .map((row) =>
      row
        .map((value) => {
          const text = /^\s*[=+@-]/.test(value) ? "'" + value : value;
          if (separator === '\t') return text.replace(/[\t\r\n]+/g, ' ');
          return '"' + text.replaceAll('"', '""') + '"';
        })
        .join(separator),
    )
    .join('\r\n');
}

export function requirements(skills: (GlobalSkillAnalysis | UniqueSkillAnalysis)[], unmapped: SkillTsc[] = []) {
  return [
    ['Skill', 'Variant', 'Code', 'Sector', 'Type', 'Level', 'Description', 'Knowledge', 'Abilities'],
    ...skills.flatMap((s) =>
      s.tscs.map((t) => [
        s.title,
        s.subtitle,
        t.code,
        t.sector,
        t.type,
        t.proficiency,
        t.proficiencyDescription,
        t.knowledgeItems.join('\n'),
        t.abilityItems.join('\n'),
      ]),
    ),
    ...unmapped.map((t) => [
      t.title,
      'Unmapped requirement',
      t.code,
      t.sector,
      t.type,
      t.proficiency,
      t.proficiencyDescription,
      t.knowledgeItems.join('\n'),
      t.abilityItems.join('\n'),
    ]),
  ];
}

export function skillCodes(skill?: Pick<UniqueSkillAnalysis, 'tscs'> | null) {
  return [...new Set(skill?.tscs.map((t) => t.code))].join(', ');
}

export function roleRequirements(roles: { label: string; skills: UniqueSkillAnalysis[]; unmapped?: SkillTsc[] }[]) {
  const rows = [['Role', ...requirements([])[0]]];
  for (const role of roles) {
    for (const row of requirements(role.skills, role.unmapped).slice(1)) rows.push([role.label, ...row]);
  }
  return rows;
}

export interface ReportScope {
  name: string;
  roles: string[];
  filter: string;
  date: string;
  source: string;
  note?: string;
}

export function reportFilename(scope: ReportScope, format: 'Excel' | 'Summary' | 'Requirements') {
  const clean = (s: string) =>
    s
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .slice(0, 36)
      .replace(/^-|-$/g, '');
  const roles = scope.roles.length <= 2 ? scope.roles.map(clean).join('_') : scope.roles.length + '-roles';
  return (
    [scope.name, roles, clean(scope.filter), scope.date, format === 'Excel' ? '' : format].filter(Boolean).join('_') +
    (format === 'Excel' ? '.xlsx' : '.csv')
  );
}

export function csvRows(rows: string[][], scope: ReportScope) {
  const selected = scope.roles.length <= 2 ? scope.roles.join(' / ') : scope.roles.length + ' roles';
  return rows.map((row, i) => [
    ...row,
    ...(i ? [selected, scope.filter, scope.date, scope.source] : ['Selection', 'Filter', 'Export date (UTC)', 'Dataset']),
    ...(scope.note ? [i ? scope.note : 'Left out (no published mapping)'] : []),
  ]);
}
