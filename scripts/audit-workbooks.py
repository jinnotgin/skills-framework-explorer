"""Cross-check the shipped Q3-format archive using an independent XLSX reader.

Install openpyxl, then pass the directory containing the three original downloads.
"""
from collections import Counter
from hashlib import sha256
from pathlib import Path
import json
import sys
import zipfile

import openpyxl

root = Path(__file__).resolve().parents[1] / 'public' / 'data'
manifest = json.loads((root / 'skills-framework-data.meta.json').read_text())
archive = root / 'skills-framework-data.json.zip'


def require(condition, context):
    if not condition:
        raise ValueError(context)


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def normalize(value):
    return '' if value is None else str(value).replace('\r\n', '\n').strip()


def check_rows(sheet, rows, fields=None):
    source = sheet.values
    headers = next(source)
    pairs = fields or {name: name for name in headers if name}
    require(set(pairs) <= set(headers), f'Changed columns in {sheet.title}')
    positions = [(headers.index(key), value) for key, value in pairs.items()]
    count = 0
    for index, cells in enumerate(source, 2):
        if all(cell is None for cell in cells):
            continue
        require(count < len(rows), f'Extra row in {sheet.title} at {index}')
        for pos, key in positions:
            expected = cells[pos]
            if key == 'parent_skill_title' and expected == 'No mapping':
                expected = ''
            require(normalize(expected) == normalize(rows[count].get(key)),
                    f'Mismatch in {sheet.title} at row {index}, column {headers[pos]}')
        count += 1
    require(count == len(rows), f'Row count mismatch in {sheet.title}')
    print(sheet.title, count, 'rows verified')


require(digest(archive) == manifest['sha256'], 'Archive checksum mismatch')
with zipfile.ZipFile(archive) as bundle:
    data = json.loads(bundle.read('skills-framework-data.json'))
names = {
    'Job Role_Description': 'jobRoleDescriptions',
    'Job Role_TSC_CCS': 'jobRoleTcsCcs',
    'Job Role_CWF_KT': 'jobRoleCwfKt',
    'TSC_CCS_K&A': 'tscKAndA',
    'Unique Skills List': 'uniqueSkillsList',
    'data': 'tscToUnique',
}
verified = set()
for item in manifest['sources']:
    file = Path(sys.argv[1]) / (item['sha256'] + '.xlsx')
    if not file.exists():
        file = Path(sys.argv[1]) / Path(item['file']).name
    require(digest(file) == item['sha256'], f'Unexpected source version for {file.name}')
    book = openpyxl.load_workbook(file, read_only=True, data_only=True)
    for name in item['sheets']:
        fields = None
        if name == 'data':
            fields = {'skills_framework_skill_code': 'tsc_code',
                      'skills_framework_skill_pl': 'proficiency_level',
                      'skills_framework_skill_title': 'skill_11k_title',
                      'Unique skill_updated_skill_title': 'parent_skill_title',
                      'Unique skill_previous_skill_title': 'previous_title',
                      'Unique skill_updated_sector_tagging': 'sector_tagging'}
        check_rows(book[name], data[names[name]], fields)
        verified.add(name)
    book.close()
require(verified == set(names), 'Not all sheets were checked')
master = {r['skill_title'].strip(): r for r in data['uniqueSkillsList']}
for link in data['tscToUnique']:
    title = link['parent_skill_title']
    if title in master:
        for key in ('skill_type', 'CASL Skills', 'Emerging Skills', 'parent_skill_description'):
            require(normalize(master[title][key]) == normalize(link[key]), f'Master mismatch for {title}: {key}')
print('Mapping status', Counter(r['mapping_status'] for r in data['tscToUnique']))
