import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { PTE_JOB_LISTINGS } from '../../shared/publicJobListings.js';

let jobTablesReady;

export function ensureJobTables() {
  jobTablesReady ??= ensureTables('cms', ['job_listings', 'job_applications']).catch((error) => {
    jobTablesReady = undefined;
    throw error;
  });
  return jobTablesReady;
}

function publicListing(row) {
  const postedDaysAgo = Math.max(0, Math.floor((Date.now() - new Date(row.created_at).getTime()) / 86_400_000));
  return { ...parseJsonColumn(row.data_json), id: row.id, postedDaysAgo };
}

export async function listJobListings() {
  await ensureJobTables();
  const source = await getDataSource('cms');
  const rows = await source.getRepository('job_listings').find({ order: { created_at: 'DESC', id: 'DESC' } });
  return rows.map(publicListing);
}

export async function createJobListing(id, job) {
  await ensureJobTables();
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

export async function getJobApplicationStore(id) {
  if (!PTE_JOB_LISTINGS.some((job) => String(job.id) === id) && !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(id)) return null;
  await ensureJobTables();
  const source = await getDataSource('cms');
  if (id.length === 36 && !await source.getRepository('job_listings').existsBy({ id })) return null;
  return source.getRepository('job_applications');
}

export async function saveJobApplication(store, jobId, user, application) {
  try {
    await store.insert({
      job_id: jobId,
      user_id: user.id,
      data_json: serializeJsonParam({ ...application, name: user.name, email: user.email }),
    });
    return true;
  } catch (error) {
    if (error.code !== 'ER_DUP_ENTRY') throw error;
    return false;
  }
}

export async function listJobApplications(store, jobId, page) {
  const pageSize = 20;
  const [rows, total] = await store.findAndCount({
    where: { job_id: jobId }, order: { created_at: 'DESC', user_id: 'DESC' }, skip: (page - 1) * pageSize, take: pageSize,
  });
  return {
    items: rows.map((row) => ({ ...parseJsonColumn(row.data_json), userId: row.user_id, createdAt: row.created_at })),
    page, pageSize, total, totalPages: Math.ceil(total / pageSize),
  };
}
