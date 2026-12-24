import { getDataSource } from '../../config/database.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';

function publicListing(row) {
  const postedDaysAgo = Math.max(0, Math.floor((Date.now() - new Date(row.created_at).getTime()) / 86_400_000));
  return { ...parseJsonColumn(row.data_json), id: row.id, postedDaysAgo };
}

export async function listJobListings() {
  const source = await getDataSource('cms');
  const rows = await source.getRepository('job_listings').find({ order: { created_at: 'DESC', id: 'DESC' } });
  return rows.map(publicListing);
}

export async function createJobListing(id, job) {
  const source = await getDataSource('cms');
  const listings = source.getRepository('job_listings');
  const data = serializeJsonParam(job);
  try {
    await listings.insert({ id, data_json: data });
  } catch (error) {
    if (error.code !== 'ER_DUP_ENTRY') throw error;
  }
  const saved = await listings.findOneByOrFail({ id });
  return saved.data_json === data ? publicListing(saved) : null;
}
