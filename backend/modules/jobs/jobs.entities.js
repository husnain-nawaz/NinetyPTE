import { EntitySchema } from 'typeorm';

export const JobListings = new EntitySchema({
  name: 'job_listings',
  columns: {
    id: { type: 'varchar', length: 36, primary: true },
    data_json: { type: 'longtext' },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
    status: { type: 'enum', enum: ['active', 'inactive', 'trashed'], default: 'active' },
    revision: { type: 'int', unsigned: true, default: 1 },
  },
  indices: [{ name: 'idx_job_listings_created', columns: ['created_at', 'id'] }],
});

export const JobBoardSetup = new EntitySchema({
  name: 'job_board_setup',
  columns: { id: { type: 'tinyint', unsigned: true, primary: true } },
});

export const JobApplications = new EntitySchema({
  name: 'job_applications',
  columns: {
    job_id: { type: 'varchar', length: 36, primary: true },
    user_id: { type: 'int', unsigned: true, primary: true },
    data_json: { type: 'longtext' },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
  indices: [{ name: 'idx_job_applications_job_date', columns: ['job_id', 'created_at', 'user_id'] }],
});

export const JobResumes = new EntitySchema({
  name: 'job_resumes',
  columns: {
    id: { type: 'varchar', length: 36, primary: true },
    job_id: { type: 'varchar', length: 36 },
    user_id: { type: 'int', unsigned: true },
    country_code: { type: 'char', length: 2, nullable: true },
    mime_type: { type: 'varchar', length: 48 },
    byte_size: { type: 'int', unsigned: true },
    filename: { type: 'varchar', length: 210, nullable: true },
    flat_storage: { type: Boolean, default: false },
    state: { type: 'enum', enum: ['staged', 'queued', 'ready'], default: 'staged' },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
    last_attempt_at: { type: 'datetime', nullable: true },
  },
  indices: [
    { name: 'idx_job_resumes_worker', columns: ['state', 'last_attempt_at', 'created_at'] },
    { name: 'idx_job_resumes_applicant', columns: ['job_id', 'user_id', 'state'] },
  ],
});
