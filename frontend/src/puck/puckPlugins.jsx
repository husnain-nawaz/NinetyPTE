import { Braces, Heading as HeadingIcon, LayoutTemplate } from 'lucide-react';
import {
  HeadingAuditPluginPanel,
  JsonToolsPluginPanel,
  TemplatesPluginPanel,
} from './PuckPluginPanels';

export const templatesPlugin = {
  name: 'templates',
  label: 'Templates',
  icon: <LayoutTemplate className="size-4" />,
  render: () => <TemplatesPluginPanel />,
};

export const headingAnalyzerPlugin = {
  name: 'headings',
  label: 'Headings',
  icon: <HeadingIcon className="size-4" />,
  render: () => <HeadingAuditPluginPanel />,
};

export const jsonToolsPlugin = {
  name: 'json-tools',
  label: 'JSON',
  icon: <Braces className="size-4" />,
  render: () => <JsonToolsPluginPanel />,
};
