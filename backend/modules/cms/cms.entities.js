import { EntitySchema } from 'typeorm';

export const JobListings = new EntitySchema({
  name: 'job_listings',
  columns: {
    id: { type: 'varchar', length: 36, primary: true },
    data_json: { type: 'longtext' },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
  indices: [{ name: 'idx_job_listings_created', columns: ['created_at', 'id'] }],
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

export const PuckPages = new EntitySchema({
  name: 'puck_pages',
  columns: {
    path: { type: 'varchar', length: 191, primary: true },
    data_json: { type: 'longtext' },
  },
});

export const PuckPageRecycleBin = new EntitySchema({
  name: 'puck_page_recycle_bin',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    path: { type: 'varchar', length: 191 },
    name: { type: 'varchar', length: 191 },
    data_json: { type: 'longtext' },
    deleted_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
});

export const SeoRedirectSettings = new EntitySchema({
  name: 'seo_redirect_settings',
  columns: {
    id: { type: 'tinyint', unsigned: true, primary: true },
    data_json: { type: 'longtext' },
  },
});

export const BlogPosts = new EntitySchema({
  name: 'blog_posts',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    slug: { type: 'varchar', length: 160, unique: true },
    title: { type: 'varchar', length: 255 },
    category: { type: 'varchar', length: 80, default: 'PTE Strategy' },
    excerpt: { type: 'text', nullable: true },
    content_html: { type: 'longtext', nullable: true },
    read_minutes: { type: 'tinyint', unsigned: true, default: 5 },
    is_published: { type: 'tinyint', width: 1, default: 1 },
    published_at: { type: 'datetime', nullable: true },
    updated_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP', onUpdate: 'CURRENT_TIMESTAMP' },
  },
});

export const StudyToolsItems = new EntitySchema({
  name: 'study_tools_items',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    track: { type: 'enum', enum: ['academic', 'core', 'both'], default: 'both' },
    tool_type: { type: 'enum', enum: ['templates', 'collocations', 'materials', 'vocab', 'weightage', 'pattern'] },
    title: { type: 'varchar', length: 200 },
    category: { type: 'varchar', length: 80, nullable: true },
    payload_json: { type: 'longtext', nullable: true },
    sort_order: { type: 'int', default: 0 },
    is_active: { type: 'tinyint', width: 1, default: 1 },
    updated_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP', onUpdate: 'CURRENT_TIMESTAMP' },
  },
});

export const StrategyVideos = new EntitySchema({
  name: 'strategy_videos',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    track: { type: 'enum', enum: ['academic', 'core', 'both'], default: 'both' },
    category: { type: 'varchar', length: 80, default: 'Guide' },
    title: { type: 'varchar', length: 220 },
    duration_label: { type: 'varchar', length: 24, default: '05:00' },
    video_url: { type: 'varchar', length: 512 },
    thumbnail_url: { type: 'varchar', length: 512, nullable: true },
    sort_order: { type: 'int', default: 0 },
    is_active: { type: 'tinyint', width: 1, default: 1 },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
});
