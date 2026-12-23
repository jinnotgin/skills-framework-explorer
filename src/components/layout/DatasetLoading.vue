<template>
  <div class="loading">
    <h2>{{ firstLoad ? 'Setting up the dataset' : 'Opening the dataset' }}</h2>
    <p v-if="firstLoad">This runs once per data release. Later visits open from a copy saved in this browser.</p>
    <div
      class="track"
      role="progressbar"
      aria-label="Dataset loading"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="percent ?? undefined"
      :aria-valuetext="label"
    >
      <i v-if="percent !== null" :style="{ transform: `scaleX(${percent / 100})` }"></i>
      <i v-else class="waiting"></i>
    </div>
    <div class="status">
      <span>{{ label }}</span>
      <b v-if="percent !== null">{{ percent }}%</b>
    </div>
    <ol v-if="firstLoad">
      <li v-for="(step, i) in steps" :key="step.phase" :class="{ done: i < active, now: i === active }">
        <Check v-if="i < active" :size="14" /><span v-else class="dot"></span>{{ step.name }}
      </li>
    </ol>
  </div>
</template>
<script setup lang="ts">
import { computed } from 'vue';
import { Check } from 'lucide-vue-next';
import { overallPercent } from '../../lib/skills-framework/loadProgress';
import { useDatasetStore } from '../../stores/dataset';

const store = useDatasetStore();
const steps = [
  { phase: 'download', name: 'Download', label: 'Downloading the framework data' },
  { phase: 'unpack', name: 'Unpack', label: 'Unpacking' },
  { phase: 'analyse', name: 'Analyse', label: 'Matching roles to skills' },
  { phase: 'save', name: 'Save', label: 'Saving a copy in this browser' },
] as const;
const progress = computed(() => store.preloadProgress);
const firstLoad = computed(() => store.syncState !== 'checking');
const active = computed(() => steps.findIndex((s) => s.phase === progress.value?.phase));
const percent = computed(() => (progress.value ? overallPercent(progress.value) : null));
const megabytes = (n: number) => (n / 1e6).toFixed(1);
const label = computed(() => {
  const p = progress.value;
  if (!p) return firstLoad.value ? 'Starting download' : 'Checking the saved copy';
  const text = steps[active.value].label;
  if (p.phase !== 'download' || !p.loaded) return text;
  return `${text} · ${megabytes(p.loaded)}${p.total ? ' of ' + megabytes(p.total) : ''} MB`;
});
</script>
<style scoped>
.loading {
  width: min(100% - 48px, 460px);
  margin: 16vh auto 0;
}
h2 {
  font-size: 20px;
  font-weight: 670;
  letter-spacing: -0.5px;
}
p {
  margin-top: 6px;
  color: var(--text-secondary);
  line-height: 1.6;
}
.track {
  height: 8px;
  margin: 24px 0 9px;
  overflow: hidden;
  border-radius: 4px;
  background: var(--surface-track);
}
.track i {
  display: block;
  width: 100%;
  height: 100%;
  background: var(--primary);
  transform-origin: left;
  transition: transform 0.2s ease-out;
}
.track .waiting {
  width: 30%;
  animation: slide 1.2s ease-in-out infinite alternate;
}
@keyframes slide {
  to {
    transform: translateX(233%);
  }
}
.status {
  display: flex;
  justify-content: space-between;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}
.status b {
  color: var(--text-primary);
  font-weight: 620;
}
ol {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 22px;
  margin-top: 24px;
  color: var(--text-muted);
  font-size: 12px;
}
li {
  display: flex;
  align-items: center;
  gap: 6px;
}
li svg {
  color: var(--primary);
}
.dot {
  width: 8px;
  height: 8px;
  margin: 3px;
  border: 1.5px solid currentColor;
  border-radius: 50%;
}
.now {
  color: var(--text-primary);
  font-weight: 620;
}
.now .dot {
  border-color: var(--primary);
  background: var(--primary);
}
@media (prefers-reduced-motion: reduce) {
  .track i {
    transition: none;
  }
  .track .waiting {
    width: 100%;
    opacity: 0.4;
    animation: none;
  }
}
</style>
