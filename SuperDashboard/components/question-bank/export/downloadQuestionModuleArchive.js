import { questionArchiveName } from '../../../../backend/shared/questionExport.js';
import { fetchWithServiceRetry } from '../../../../frontend/src/utils/fetchWithServiceRetry';

export async function downloadQuestionModuleArchive({ track, skill, taskSlug, linked, signal }) {
  const query = new URLSearchParams({ skill, taskType: taskSlug, linked });
  const url = `/api/questions/${encodeURIComponent(track)}/export.zip?${query}`;
  const response = await fetchWithServiceRetry(url, { method: 'HEAD', credentials: 'same-origin', cache: 'no-store', signal });
  if (!response.ok || !response.headers.get('Content-Type')?.startsWith('application/zip')) {
    const messages = {
      401: 'Sign in again to download question archives.',
      403: 'Question archives require administrator access.',
      400: 'Choose a valid track, question module, and ZIP format.',
    };
    throw new Error(messages[response.status] || 'Could not start the question ZIP download. Try again.');
  }
  if (signal.aborted) return;
  const link = document.createElement('a');
  link.href = url;
  link.download = questionArchiveName({ track, skill, taskSlug, linked });
  link.click();
}
