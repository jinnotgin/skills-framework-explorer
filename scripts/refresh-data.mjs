import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import JSZip from 'jszip';
import XLSX from 'xlsx';

const base = 'public/data/skills-framework-data';
const portal = 'https://jobsandskills.skillsfuture.gov.sg/skills-frameworks';
const sheets = {
  jobRoleDescriptions: 'Job Role_Description', jobRoleTcsCcs: 'Job Role_TCS_CCS',
  tscKAndA: 'TSC_CCS_K&A', jobRoleCwfKt: 'Job Role_CWF_KT',
  tscToUnique: 'TSC to Unique Skill Mapping', uniqueSkillsList: 'Unique Skills List',
};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const key = (...values) => values.map(v => String(v ?? '').trim()).join('|||');
const role = r => key(r.Sector, r.Track, r['Job Role']);
const level = r => key(r['TSC_CCS Code'], r['Proficiency Level']);
const assignment = r => key(role(r), level(r));
const difference = (a, b) => [...a].filter(item => !b.has(item));
const counts = data => Object.fromEntries(Object.keys(sheets).map(k => [k, data[k].length]));

function validate(data) {
  for (const k of Object.keys(sheets)) if (!data[k]?.length) throw Error('Missing or empty sheet ' + sheets[k]);
  const roles = new Set(data.jobRoleDescriptions.map(role));
  const assigned = new Set(data.jobRoleTcsCcs.map(role));
  const assignments = new Set(data.jobRoleTcsCcs.map(assignment));
  const mappings = new Map();
  for (const r of data.tscToUnique) {
    const id = key(r.tsc_code, r.proficiency_level);
    if (!key(r.parent_skill_title) || (mappings.has(id) && mappings.get(id) !== key(r.parent_skill_title)))
      throw Error('Missing or conflicting parent for ' + id);
    mappings.set(id, key(r.parent_skill_title));
  }
  const details = new Set(data.tscKAndA.map(level));
  if (roles.size !== data.jobRoleDescriptions.length || assignments.size !== data.jobRoleTcsCcs.length)
    throw Error('Duplicate role or assignment');
  for (const r of data.jobRoleTcsCcs) {
    if (!key(r['Job Role']) || !key(r['TSC_CCS Code']) || !key(r['Proficiency Level']) ||
        !roles.has(role(r)) || !details.has(level(r)) || !mappings.has(level(r)))
      throw Error('Incomplete assignment ' + assignment(r));
  }
  if (data.jobRoleCwfKt.some(r => !roles.has(role(r)))) throw Error('Unmatched work function');
  const parents = new Set(data.uniqueSkillsList.map(r => key(r.parent_skill_title)));
  if (parents.has('') || difference(new Set(mappings.values()), parents).length) throw Error('Unmatched parent skill');
  return { counts: counts(data), unavailable: difference(roles, assigned) };
}

async function get(url) {
  if (new URL(url).protocol !== 'https:') throw Error('HTTPS required');
  const response = await fetch(url, { signal: AbortSignal.timeout(90000) });
  if (!response.ok) throw Error(url + ' returned ' + response.status + '. Configure SKILLS_WORKBOOK_URLS with three official links.');
  return response;
}

async function discover() {
  if (process.env.SKILLS_WORKBOOK_URLS) return JSON.parse(process.env.SKILLS_WORKBOOK_URLS);
  const html = await (await get(portal)).text();
  const links = [...html.matchAll(/href=["']([^"']+\.xlsx(?:\?[^"']*)?)["']/gi)]
    .map(m => new URL(m[1].replaceAll('&amp;', '&'), portal))
    .filter(u => u.hostname.endsWith('.gov.sg') && /skill|tsc/i.test(u.pathname));
  return [...new Set(links.map(u => u.href))];
}

async function refresh(old) {
  const local = process.argv.slice(2);
  const files = local.length ? local : await discover();
  if (!Array.isArray(files) || files.length !== 3) throw Error('Expected three official workbooks. Set SKILLS_WORKBOOK_URLS.');
  const data = {};
  const sources = [];
  for (const file of files) {
    const bytes = local.length ? await readFile(file) : Buffer.from(await (await get(file)).arrayBuffer());
    const workbook = XLSX.read(bytes, { type: 'buffer' });
    const names = [];
    for (const [k, name] of Object.entries(sheets)) {
      if (!workbook.SheetNames.includes(name)) continue;
      if (data[k]) throw Error('Duplicate sheet ' + name);
      data[k] = XLSX.utils.sheet_to_json(workbook.Sheets[name], { defval: null });
      names.push(name);
    }
    if (!names.length) throw Error('Unrecognised workbook');
    sources.push({ file: local.length ? file.split('/').pop() : file.split('?')[0], sha256: hash(bytes), sheets: names });
  }
  const report = validate(data);
  const changed = Object.keys(sheets).filter(k => hash(JSON.stringify(old[k])) !== hash(JSON.stringify(data[k])));
  if (!changed.length) return console.log('No data changes');
  const changes = {};
  for (const [k, id] of [['jobRoleDescriptions', role], ['jobRoleTcsCcs', assignment]]) {
    const before = new Set(old[k].map(id)), after = new Set(data[k].map(id));
    changes[k] = { added: difference(after, before), removed: difference(before, after) };
  }
  const generatedAt = new Date().toISOString();
  const zip = new JSZip();
  zip.file('skills-framework-data.json', JSON.stringify({ generatedAt, ...data }));
  const archive = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  const meta = { generatedAt, sources, sha256: hash(archive), counts: report.counts };
  await writeFile(base + '.json.zip', archive);
  await writeFile(base + '.meta.json', JSON.stringify(meta, null, 2) + '\n');
  await writeFile('docs/data-changes.json', JSON.stringify({ generatedAt, previous: counts(old), changed, ...report, changes }, null, 2) + '\n');
  console.log({ changed, previous: counts(old), current: report.counts });
}

const bytes = await readFile(base + '.json.zip');
const archive = await JSZip.loadAsync(bytes);
const old = JSON.parse(await archive.file(/^[^/]+\.json$/)[0].async('string'));
if (process.argv[2] === '--check') {
  const meta = JSON.parse(await readFile(base + '.meta.json', 'utf8'));
  if (meta.sha256 && meta.sha256 !== hash(bytes)) throw Error('Incorrect archive digest');
  if (old.generatedAt && meta.generatedAt !== old.generatedAt) throw Error('Timestamp mismatch');
  console.log(validate(old));
} else await refresh(old);
