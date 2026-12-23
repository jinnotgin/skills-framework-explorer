<template>
  <nav
    aria-label="Views"
    class="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-default)] bg-[var(--surface-default)] pl-[calc(8px+var(--safe-left))] pr-[calc(8px+var(--safe-right))] pt-2 pb-[calc(8px+var(--safe-bottom))] lg:hidden"
  >
    <div class="grid grid-cols-3 gap-2">
      <RouterLink
        v-for="view in primaryViews"
        :key="view.path"
        class="bottom-nav-btn"
        active-class="active"
        :to="view.path"
        @mouseenter="prefetchRouteComponents(view.path)"
        @focus="prefetchRouteComponents(view.path)"
      >
        <component :is="view.icon" class="h-4 w-4" />
        <span>{{ view.label }}</span>
      </RouterLink>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router';

import { primaryViews } from '../../lib/views';
import { prefetchRouteComponents } from '../../router';
</script>
