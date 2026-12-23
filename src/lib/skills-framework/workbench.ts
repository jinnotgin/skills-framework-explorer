import type { CompareFilter, CompareSkillRow, GlobalSkillAnalysis, RoleAnalysis, SkillTsc } from './types';
import { sortLevels } from './utils';

export function unmatched(role: RoleAnalysis) {
  return role.tscs.filter((t) => !t.parentSkillTitle || !t.proficiency);
}

export function incomplete(role: RoleAnalysis) {
  return !role.tscs.length || unmatched(role).length > 0;
}

/** Too little published data to compare. A smaller gap is compared with a warning instead. */
export function unusable(role: RoleAnalysis) {
  return !role.tscs.length || unmatched(role).length * 2 > role.tscs.length;
}

/** Names what a comparison leaves out, for the screen and for exports. */
export function gapNote(roles: { label: string; role: RoleAnalysis }[]) {
  return roles
    .filter(({ role }) => !unusable(role) && unmatched(role).length)
    .map(({ label, role }) => `${label}: ${unmatched(role).map((t) => `${t.title} (${t.code})`).join(', ')}`)
    .join('; ');
}

/** Requirement rows after a code that maps to several skills is repeated under each one. */
export function skillLinks(roles: RoleAnalysis[]) {
  return roles.reduce((total, role) => total + role.uniqueSkills.reduce((n, skill) => n + skill.tscs.length, 0), 0);
}

/** Finds roles where every typed word appears in the title, sector or track. Closest title first. */
export function findRoles<T extends { role: string; sector: string; track: string }>(roles: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return roles;
  const words = q.split(/\s+/);
  const rank = (role: T) => {
    const title = role.role.toLowerCase();
    if (title === q) return 0;
    if (title.startsWith(q)) return 1;
    if (title.includes(q)) return 2;
    return words.every((word) => title.includes(word)) ? 3 : 4;
  };
  return roles
    .filter((role) => {
      const text = [role.role, role.sector, role.track].join(' ').toLowerCase();
      return words.every((word) => text.includes(word));
    })
    .map((role) => ({ role, rank: rank(role) }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ role }) => role);
}

/** Narrows a skill to the roles in the chosen sectors, with only the levels those roles need. */
export function scopeSkill(skill: GlobalSkillAnalysis, sectors: string[]): GlobalSkillAnalysis | null {
  if (!sectors.length) return skill;
  const roles = skill.roles.filter((r) => sectors.includes(r.sector));
  if (!roles.length) return null;
  const proficiencyLevels = sortLevels(roles.flatMap((r) => r.proficiencies));
  return { ...skill, roles, proficiencyLevels, tscs: skill.tscs.filter((t) => proficiencyLevels.includes(t.proficiency)) };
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

const FIELD_RANK = ['reference', 'competency', 'description', 'level description', 'knowledge', 'abilities'];

/** Lower is closer: exact title, title prefix, title, then code and content. -1 means no match. */
export function matchRank(skill: SearchableSkill, query: string) {
  const field = matchField(skill, query);
  if (!field) return -1;
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  if (field !== 'title') return 3 + FIELD_RANK.indexOf(field);
  const title = skill.title.toLowerCase();
  return title === q ? 0 : title.startsWith(q) ? 1 : 2;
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
