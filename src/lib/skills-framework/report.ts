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
