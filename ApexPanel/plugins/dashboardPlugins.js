import { lazy } from 'react';
import { FolderOpen, SearchCheck, SquarePen } from 'lucide-react';

export const DASHBOARD_PLUGINS = {
  'puck-editor': {
    label: 'Puck Editor',
    Icon: SquarePen,
    Panel: lazy(() => import('./puck/PuckEditorPanel')),
    fullscreen: true,
  },
  'file-manager': {
    label: 'File Manager',
    Icon: FolderOpen,
    Panel: lazy(() => import('./file-manager/FileManagerPanel')),
    wide: true,
  },
  'power-seo': {
    label: 'Power SEO',
    Icon: SearchCheck,
    Panel: lazy(() => import('./power-seo/PowerSeoPanel')),
    wide: true,
  },
};
