import { AudioLines, Film, FolderOpen, Image, LayoutGrid } from 'lucide-react';

export const FILE_COLLECTIONS = [
  { id: 'all', label: 'All files', Icon: LayoutGrid, accent: 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300' },
  { id: 'image', label: 'Images', Icon: Image, accent: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' },
  { id: 'question_audio', label: 'Audio', Icon: AudioLines, accent: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
  { id: 'video', label: 'Videos', Icon: Film, accent: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' },
  { id: 'general', label: 'General', Icon: FolderOpen, accent: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' },
];

export function getFileCollection(id) {
  return FILE_COLLECTIONS.find((collection) => collection.id === id) ?? FILE_COLLECTIONS[0];
}
