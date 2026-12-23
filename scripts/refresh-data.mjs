import { workbookRelease } from './workbook-release.ts';
import { sheetNames as sheets, normalizeWorkbookRows } from '../src/lib/skills-framework/workbookSchema.ts';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import JSZip from 'jszip';
import XLSX from 'xlsx';

const base = 'public/data/skills-framework-data';
const portal = 'https://jobsandskills.swda.gov.sg/skills-frameworks';
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const key = (...values) => values.map((v) => String(v ?? '').trim()).join('|||');
const role = (r) => key(r.Sector, r.Track, r['Job Role']);
const level = (r) => key(r['TSC_CCS Code'], r['Proficiency Level']);
const assignment = (r) => key(role(r), level(r));
const difference = (a, b) => [...a].filter((item) => !b.has(item));
const counts = (data) => Object.fromEntries(Object.keys(sheets).map((k) => [k, data[k].length]));

async function validate(data) {
  for (const k of Object.keys(sheets)) if (!data[k]?.length) throw Error('Missing or empty sheet ' + sheets[k]);
  const roles = new Set(data.jobRoleDescriptions.map(role));
  const assigned = new Set(data.jobRoleTcsCcs.map(role));
  const assignments = new Set(data.jobRoleTcsCcs.map(assignment));
  const mappings = new Map();
  const parents = new Set(data.uniqueSkillsList.map((r) => key(r.parent_skill_title)));
  const exceptions = new Set();
  if (parents.has('') || parents.size !== data.uniqueSkillsList.length) throw Error('Missing or duplicate parent title');
  for (const r of data.tscToUnique) {
    const id = key(r.tsc_code, r.proficiency_level);
    if (!key(r.tsc_code) || !key(r.proficiency_level)) throw Error('Invalid mapping key ' + id);
    const title = key(r.parent_skill_title);
    if (!title && r.mapping_status !== 'unmapped') throw Error('Blank updated title ' + id);
    if (!title) continue;
    if (!parents.has(title)) exceptions.add('Mapping only: ' + id + ' / ' + title);
    if (!mappings.has(id)) mappings.set(id, new Set());
    mappings.get(id).add(title);
  }
  const details = new Set(data.tscKAndA.map(level));
  if (roles.size !== data.jobRoleDescriptions.length || assignments.size !== data.jobRoleTcsCcs.length)
    throw Error('Duplicate role or assignment');
  let multipleParents = 0;
  for (const r of data.jobRoleTcsCcs) {
    if (!key(r['Job Role']) || !key(r['TSC_CCS Code']) || !key(r['Proficiency Level']) || !roles.has(role(r)))
      throw Error('Incomplete assignment ' + assignment(r));
    if (!details.has(level(r))) exceptions.add('Missing detail: ' + assignment(r));
    if (!mappings.has(level(r))) exceptions.add('Missing mapping: ' + assignment(r));
    if (mappings.get(level(r))?.size > 1) multipleParents++;
  }
  if (data.jobRoleCwfKt.some((r) => !roles.has(role(r)))) throw Error('Unmatched work function');
  const unavailable = difference(roles, assigned);
  for (const id of unavailable) exceptions.add('No assignments: ' + id);
  const issues = [...exceptions].sort();
  const known = JSON.parse(await readFile('scripts/known-data-issues.json', 'utf8'));
  const unexpected = issues.filter((i) => !known.includes(i));
  if (unexpected.length) {
    console.error(unexpected);
    throw Error('New data exceptions. Review the reported source rows before accepting an update.');
  }
  return { counts: counts(data), unavailable, multipleParents, issues };
}

async function get(url) {
  if (new URL(url).protocol !== 'https:') throw Error('HTTPS required');
  const response = await fetch(url, { signal: AbortSignal.timeout(90000) });
  if (!response.ok)
    throw Error(url + ' returned ' + response.status + '. Configure SKILLS_WORKBOOK_URLS with three official links.');
  return response;
}

async function discover() {
  if (process.env.SKILLS_WORKBOOK_URLS) return JSON.parse(process.env.SKILLS_WORKBOOK_URLS);
  return [
    'https://file.go.gov.sg/jobsandskills-skillsfuture-skills-framework-dataset.xlsx',
    'https://file.go.gov.sg/jobsandskills-skillsfuture-unique-skills-list.xlsx',
    'https://file.go.gov.sg/jobsandskills-skillsfuture-tsc-to-unique-skills-mapping.xlsx',
  ];
}

async function refresh(old) {
  const overrides = JSON.parse(await readFile('scripts/workbook-versions.json', 'utf8'));
  const local = process.argv.slice(2);
  const files = local.length ? local : await discover();
  if (!Array.isArray(files) || files.length !== 3) throw Error('Expected three official workbooks. Set SKILLS_WORKBOOK_URLS.');
  const raw = {};
  const sources = [];
  for (const file of files) {
    const response = local.length ? null : await get(file);
    const bytes = response ? Buffer.from(await response.arrayBuffer()) : await readFile(file);
    const sha256 = hash(bytes);
    const auditDir = process.env.SKILLS_AUDIT_DIR;
    if (auditDir) {
      await mkdir(auditDir, { recursive: true });
      await writeFile(join(auditDir, sha256 + '.xlsx'), bytes);
    }
    const workbook = XLSX.read(bytes, { type: 'buffer' });
    const names = [];
    for (const [k, aliases] of Object.entries(sheets)) {
      const name = aliases.find((n) => workbook.SheetNames.includes(n));
      if (!name) continue;
      if (raw[k]) throw Error('Duplicate sheet ' + name);
      raw[k] = XLSX.utils.sheet_to_json(workbook.Sheets[name], { defval: null });
      names.push(name);
    }
    if (!names.length) throw Error('Unrecognised workbook');
    const kind = names.some((name) => sheets.jobRoleDescriptions.includes(name)) ? 'framework'
      : names.some((name) => sheets.uniqueSkillsList.includes(name)) ? 'unique' : 'tscMap';
    const release = workbookRelease(kind, workbook.Props?.ModifiedDate, response?.headers.get('last-modified'), overrides[sha256]);
    sources.push({ file: local.length ? file.split('/').pop() : file.split('?')[0], sha256, kind, ...release, sheets: names });
  }
  const data = normalizeWorkbookRows(raw);
  const report = await validate(data);
  const changed = Object.keys(sheets).filter((k) => hash(JSON.stringify(old[k])) !== hash(JSON.stringify(data[k])));
  if (!changed.length) {
    // A publisher can reissue a workbook without changing the normalized rows.
    const meta = JSON.parse(await readFile(base + '.meta.json', 'utf8'));
    if (JSON.stringify(meta.sources) === JSON.stringify(sources)) return console.log('No data changes');
    await writeFile(base + '.meta.json', JSON.stringify({ ...meta, sources }, null, 2) + '\n');
    return console.log('Updated workbook metadata only');
  }
  const changes = {};
  for (const [k, id] of [
    ['jobRoleDescriptions', role],
    ['jobRoleTcsCcs', assignment],
  ]) {
    const before = new Set(old[k].map(id)),
      after = new Set(data[k].map(id));
    changes[k] = { added: difference(after, before), removed: difference(before, after) };
  }
  const generatedAt = new Date().toISOString();
  const zip = new JSZip();
  zip.file('skills-framework-data.json', JSON.stringify({ generatedAt, ...data }));
  const archive = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  const meta = { generatedAt, portal, sources, sha256: hash(archive), counts: report.counts };
  await writeFile(base + '.json.zip', archive);
  await writeFile(base + '.meta.json', JSON.stringify(meta, null, 2) + '\n');
  await writeFile(
    'docs/data-changes.json',
    JSON.stringify({ generatedAt, previous: counts(old), changed, ...report, changes }, null, 2) + '\n',
  );
  console.log({ changed, previous: counts(old), current: report.counts });
}

const bytes = await readFile(base + '.json.zip');
const archive = await JSZip.loadAsync(bytes);
const old = JSON.parse(await archive.file(/^[^/]+\.json$/)[0].async('string'));
if (process.argv[2] === '--check') {
  const meta = JSON.parse(await readFile(base + '.meta.json', 'utf8'));
  if (meta.sha256 && meta.sha256 !== hash(bytes)) throw Error('Incorrect archive digest');
  if (old.generatedAt && meta.generatedAt !== old.generatedAt) throw Error('Timestamp mismatch');
  console.log(await validate(old));
} else await refresh(old);
