import { lazy } from 'react';
import { ChartNoAxesColumn, FolderOpen, SearchCheck, SquarePen } from 'lucide-react';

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
  charts: {
    label: 'Charts',
    Icon: ChartNoAxesColumn,
    Panel: lazy(() => import('./chart-js/ChartsPanel')),
    hideLoadingShimmer: true,
  },
  'power-seo': {
    label: 'Power SEO',
    Icon: SearchCheck,
    Panel: lazy(() => import('./power-seo/PowerSeoPanel')),
    hideLoadingShimmer: true,
    wide: true,
  },
};
