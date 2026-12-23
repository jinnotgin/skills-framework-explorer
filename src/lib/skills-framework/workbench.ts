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

export function matchesSkill(skill: { title: string; subtitle: string; description: string; tscs: SkillTsc[] }, query: string) {
  const includes = (text: string) => text.toLowerCase().includes(query);
  return (
    !query ||
    [skill.title, skill.subtitle, skill.description].some(includes) ||
    skill.tscs.some((t) =>
      [t.code, t.title, t.sector, t.proficiencyDescription, ...t.knowledgeItems, ...t.abilityItems].some(includes),
    )
  );
}
