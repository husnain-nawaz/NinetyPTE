import { EntitySchema } from 'typeorm';
import { JOB_APPLICATION_BIN, JOB_RECRUITMENT_STAGES } from '../../shared/jobListings.js';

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

export const JobListingHistory = new EntitySchema({
  name: 'job_listing_history',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    job_id: { type: 'varchar', length: 36 },
    actor_id: { type: 'int', unsigned: true },
    actor_name: { type: 'varchar', length: 120, nullable: true },
    title: { type: 'varchar', length: 80 },
    message: { type: 'text' },
    reason: { type: 'text', nullable: true },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
  indices: [{ name: 'idx_job_listing_history_time', columns: ['job_id', 'created_at', 'id'] }],
});

export const JobApplications = new EntitySchema({
  name: 'job_applications',
  columns: {
    job_id: { type: 'varchar', length: 36, primary: true },
    user_id: { type: 'int', unsigned: true, primary: true },
    data_json: { type: 'longtext' },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
    stage: { type: 'enum', enum: Object.keys(JOB_RECRUITMENT_STAGES), default: 'applied' },
    revision: { type: 'int', unsigned: true, default: 1 },
  },
  indices: [{ name: 'idx_job_applications_job_date', columns: ['job_id', 'created_at', 'user_id'] }],
});

export const JobApplicationRecycleBin = new EntitySchema({
  name: 'job_application_recycle_bin',
  columns: {
    id: { type: 'varchar', length: 36, primary: true },
    job_id: { type: 'varchar', length: 36 },
    user_id: { type: 'int', unsigned: true },
    data_json: { type: 'longtext' },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
    stage: { type: 'enum', enum: Object.keys(JOB_RECRUITMENT_STAGES) },
    revision: { type: 'int', unsigned: true },
    trashed_at: { type: 'datetime' },
    bin_source: { type: 'enum', enum: Object.values(JOB_APPLICATION_BIN), default: JOB_APPLICATION_BIN.appliedUsers },
  },
  indices: [
    { name: 'idx_job_application_bin_date', columns: ['trashed_at', 'id'] },
    { name: 'idx_job_application_bin_job_date', columns: ['job_id', 'trashed_at', 'id'] },
  ],
});

export const JobApplicationUpdates = new EntitySchema({
  name: 'job_application_updates',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    job_id: { type: 'varchar', length: 36 },
    user_id: { type: 'int', unsigned: true },
    updated_by: { type: 'int', unsigned: true },
    job_title: { type: 'varchar', length: 180 },
    stage: { type: 'enum', enum: Object.keys(JOB_RECRUITMENT_STAGES) },
    comment: { type: 'text' },
    notice_title: { type: 'varchar', length: 80, nullable: true },
    is_read: { type: Boolean, default: false },
    dismissed: { type: Boolean, default: false },
    recycled_application_id: { type: 'varchar', length: 36, nullable: true },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
  indices: [
    { name: 'idx_job_update_application', columns: ['job_id', 'user_id', 'id'] },
    { name: 'idx_job_update_inbox', columns: ['user_id', 'dismissed', 'id'] },
  ],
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
    purge_requested_at: { type: 'datetime', nullable: true },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
    last_attempt_at: { type: 'datetime', nullable: true },
  },
  indices: [
    { name: 'idx_job_resumes_worker', columns: ['state', 'last_attempt_at', 'created_at'] },
    { name: 'idx_job_resumes_applicant', columns: ['job_id', 'user_id', 'state'] },
  ],
});
