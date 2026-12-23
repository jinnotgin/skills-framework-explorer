<template>
  <span class="level-mark" :data-level="rank" :title="formatLevelHeading(level)">
    <span class="meter" aria-hidden="true"><i v-for="n in named ? 3 : 6" :key="n" :class="{ filled: n <= rank }"></i></span>
    {{ named ? formatLevelHeading(level) : formatLevelBadge(level) }}
  </span>
</template>
<script setup lang="ts">
import { computed } from 'vue';
import { formatLevelHeading, formatLevelBadge, getLevelSortValue } from '../../lib/skills-framework/utils';
const props = defineProps<{ level: string }>();
const named = computed(() => /^(Basic|Intermediate|Advanced)$/i.test(props.level));
const rank = computed(() => getLevelSortValue(props.level) ?? 0);
</script>
