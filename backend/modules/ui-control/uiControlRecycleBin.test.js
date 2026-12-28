import assert from 'node:assert/strict';
import test from 'node:test';
import { DASHBOARD_CONTENT_KEY, DASHBOARD_VIDEO_LIMIT } from '../../shared/dashboardContent.js';
import { archiveRemovedItems, isRecyclableCollection, removeUiRecycleItem, restoreUiItem } from './uiControlRecycleBin.js';

const published = {
  id: 'guide', title: 'Speaking guide', published: true, publishedAt: '2026-11-01T00:00:00Z',
  url: '/api/media/file/video123', thumbnailUrl: '/api/media/file/cover123', track: 'both',
};

test('deleting a guide archives it and restoration requires a fresh publication', () => {
  assert.equal(isRecyclableCollection(DASHBOARD_CONTENT_KEY, 'videos'), true);
  const other = { id: 'other', published: false };
  const afterDelete = { videos: [other], revision: 2, social: { youtube: 'https://youtube.com/@example' } };
  const bin = {};
  archiveRemovedItems(DASHBOARD_CONTENT_KEY, bin, { videos: [published, other] }, afterDelete);
  assert.deepEqual(bin.videos.map(({ record }) => record), [published]);
  assert.ok(Number.isFinite(Date.parse(bin.videos[0].deletedAt)));

  const restored = restoreUiItem(afterDelete, bin, 'videos', published.id);
  assert.deepEqual(restored.videos, [other, { ...published, published: false }]);
  assert.equal(restored.revision, 3);
  assert.deepEqual(restored.social, afterDelete.social);
  assert.deepEqual(bin.videos, []);
});

test('archived guide IDs and the video limit are enforced before changing the bin', () => {
  const entry = { record: published, deletedAt: '2026-12-01T00:00:00Z' };
  const bin = { videos: [entry] };
  assert.throws(() => archiveRemovedItems(DASHBOARD_CONTENT_KEY, bin, { videos: [] }, { videos: [published] }), { statusCode: 409 });
  const fullLibrary = { videos: Array.from({ length: DASHBOARD_VIDEO_LIMIT }, (_, index) => ({ id: String(index) })) };
  assert.throws(() => restoreUiItem(fullLibrary, bin, 'videos', published.id), { statusCode: 409 });
  assert.deepEqual(bin.videos, [entry]);
});

test('permanent deletion only affects an archived guide and ends recovery', () => {
  const bin = { videos: [{ record: published }] };
  assert.throws(() => removeUiRecycleItem(bin, 'videos', 'active'), { statusCode: 404 });
  removeUiRecycleItem(bin, 'videos', published.id);
  assert.throws(() => restoreUiItem({ videos: [] }, bin, 'videos', published.id), { statusCode: 404 });
});
