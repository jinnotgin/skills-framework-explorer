import { BriefcaseBusiness, Columns2, Layers, Table2 } from 'lucide-vue-next';

// Shared by the desktop rail and the phone tab bar so order and icons agree.
export const views = [
  { path: '/roles', label: 'Roles', icon: BriefcaseBusiness },
  { path: '/skills', label: 'Skills', icon: Layers },
  { path: '/compare', label: 'Compare', icon: Columns2 },
  { path: '/matrix', label: 'Matrix', icon: Table2 },
];
