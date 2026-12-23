import type { CompareFilter, CompareSkillRow, RoleAnalysis, SkillTsc } from './types';

export function incomplete(role: RoleAnalysis) {
  return !role.tscs.length || role.tscs.some((t) => !t.parentSkillTitle || !t.proficiency);
}

export function matchesComparison(row: CompareSkillRow, filter: CompareFilter) {
  const { skill1: a, skill2: b, prof1, prof2 } = row;
  if (filter === 'role1') return !!a && !b;
  if (filter === 'role2') return !!b && !a;
  if (!a || !b) return filter === 'diff' || filter === 'all';
  const equal =
    a.proficiencyLevels.length === b.proficiencyLevels.length &&
    a.proficiencyLevels.every((level) => b.proficiencyLevels.includes(level));
  if (filter === 'equal') return equal;
  if (filter === 'diff' || filter === 'levels') return !equal;
  if (filter === 'higher' || filter === 'lower') {
    if (prof1.length !== a.proficiencyLevels.length || prof2.length !== b.proficiencyLevels.length) return false;
    return filter === 'higher' ? Math.max(...prof1) > Math.max(...prof2) : Math.max(...prof1) < Math.max(...prof2);
  }
  return true;
}

type SearchableSkill = { title: string; subtitle: string; description: string; tscs: SkillTsc[] };

export function matchField(skill: SearchableSkill, query: string) {
  const q = query.trim().toLowerCase();
  const includes = (text: string) => text.toLowerCase().includes(q);
  if (!q || includes(skill.title)) return 'title';
  if (includes(skill.subtitle)) return 'reference';
  if (includes(skill.description)) return 'description';
  for (const t of skill.tscs) {
    if ([t.code, t.title, t.sector].some(includes)) return 'competency';
    if (includes(t.proficiencyDescription)) return 'level description';
    if (t.knowledgeItems.some(includes)) return 'knowledge';
    if (t.abilityItems.some(includes)) return 'abilities';
  }
  return '';
}

export function matchesSkill(skill: SearchableSkill, query: string) {
  return !!matchField(skill, query);
}

export function matchHint(skill: SearchableSkill, query: string) {
  const field = matchField(skill, query);
  return field && field !== 'title' ? 'Matched ' + field : '';
}

export function differenceLabel(row: CompareSkillRow) {
  if (!row.skill1) return 'Only in role 2';
  if (!row.skill2) return 'Only in role 1';
  if (matchesComparison(row, 'equal')) return 'Same';
  if (matchesComparison(row, 'higher')) return 'Role 1 higher';
  if (matchesComparison(row, 'lower')) return 'Role 2 higher';
  return 'Mixed levels';
}
