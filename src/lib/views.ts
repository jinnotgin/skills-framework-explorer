import { BriefcaseBusiness, Columns2, Layers } from 'lucide-vue-next';

// Shared by the desktop rail and the phone tab bar so order and icons agree.
export const views = [
  { path: '/roles', label: 'Roles', icon: BriefcaseBusiness },
  { path: '/compare', label: 'Compare', icon: Columns2 },
  { path: '/skills', label: 'Skills', icon: Layers },
];
