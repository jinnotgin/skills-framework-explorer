import { BriefcaseBusiness, Columns2, Info, Layers } from 'lucide-vue-next';

export const primaryViews = [
  { path: '/roles', label: 'Roles', icon: BriefcaseBusiness },
  { path: '/compare', label: 'Compare', icon: Columns2 },
  { path: '/skills', label: 'Skills', icon: Layers },
];

export const aboutView = { path: '/about', label: 'About', icon: Info };
export const views = [...primaryViews, aboutView];
