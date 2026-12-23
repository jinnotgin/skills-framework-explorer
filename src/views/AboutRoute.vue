<template>
  <article class="about">
    <h2>About Skills Framework Explorer</h2>
    <p class="intro">
      What skills would you carry into a new role, and where would you need to go deeper?
    </p>
    <p>
      Singapore’s Skills Framework spreads the answers across several spreadsheets.
      I built this tool to bring them together so you can compare roles side by side
      and see what each proficiency level asks you to know and do.
    </p>
    <p>
      For example, two accounting roles might both list Accounting Standards.
      Open the skill in <RouterLink to="/compare">Compare</RouterLink> and choose a level
      to see how the work changes between roles.
    </p>

    <h3>Data sources and attribution</h3>
    <p>
      The Skills and Workforce Development Agency (SWDA) publishes the three workbooks
      used in this independent project on Singapore’s
      <a href="https://jobsandskills.swda.gov.sg/skills-frameworks" target="_blank" rel="noreferrer">Jobs-Skills Portal ↗</a>.
      The Explorer links their records to compare roles and proficiency levels.
    </p>
    <dl>
      <dt>Skills Framework Dataset</dt>
      <dd>Describes job roles, their tasks and the knowledge and abilities required at each level.</dd>
      <dt>Unique Skills List</dt>
      <dd>Gives skills common names and descriptions across sectors.</dd>
      <dt>TSC to Unique Skill Mapping</dt>
      <dd>Links each technical skill and competency (TSC) and its proficiency level to the skills you see in the Explorer.</dd>
    </dl>
    <p>
      In a comparison, “Not listed” means the data has no entry for that skill in the role.
      “N/A” means there’s too little usable data to compare the role.
    </p>
    <div class="source">
      <span v-if="data.importMode === 'upload'">You’re exploring your own files, processed in this browser.</span>
      <span v-else-if="data.hasDataset">You’re exploring the bundled data<span v-if="data.generatedAt">, built on {{ data.generatedAt.slice(0, 10) }}</span>.</span>
      <span v-else>Choose the bundled data or your own workbooks.</span>
      <button @click="ui.setDataModalOpen(true)">View data files</button>
    </div>
    <p class="credit">Built by <a :href="APP_AUTHOR_URL">{{ APP_AUTHOR_NAME }}</a> · <a :href="APP_REPO_URL">Source code</a></p>
  </article>
</template>

<script setup lang="ts">
import { APP_AUTHOR_NAME, APP_AUTHOR_URL, APP_REPO_URL } from '../lib/appMeta';
import { useDatasetStore } from '../stores/dataset';
import { useUiStore } from '../stores/ui';

const data = useDatasetStore();
const ui = useUiStore();
</script>

<style scoped>
.about {
  width: min(100%, 680px);
  margin: 0 auto;
  padding: clamp(8px, 4vw, 40px) 0 32px;
  color: var(--text-secondary);
  font-size: 15px;
  line-height: 1.65;
}
h2, h3, dt, .intro { color: var(--text-primary); }
h2 { font-size: clamp(24px, 4vw, 32px); font-weight: 680; letter-spacing: -0.03em; line-height: 1.2; }
h3 { margin-top: 32px; font-size: 20px; font-weight: 650; }
.intro { font-size: 18px; margin-top: 20px; }
p { margin-top: 12px; }
dl {
  margin: 18px 0;
  padding: 4px 20px 16px;
  background: var(--surface-default);
  border: 1px solid var(--border-default);
  border-radius: 10px;
}
dt { padding-top: 12px; font-weight: 600; }
dd + dt { margin-top: 12px; border-top: 1px solid var(--border-default); }
a, button { color: var(--primary-strong); font-weight: 550; text-decoration: underline; text-underline-offset: 3px; }
.source { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; margin-top: 24px; padding: 14px; background: var(--primary-soft); border-radius: 8px; font-size: 14px; }
.credit { margin-top: 24px; font-size: 13px; }
</style>
