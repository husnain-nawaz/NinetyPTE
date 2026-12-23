import { EntitySchema } from 'typeorm';

export const UiControls = new EntitySchema({
  name: 'ui_controls',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    control_key: { type: 'varchar', length: 100, unique: true },
    feature_group: { type: 'varchar', length: 60, default: 'general' },
    label: { type: 'varchar', length: 120 },
    is_enabled: { type: 'tinyint', width: 1, default: 1 },
    config_json: { type: 'longtext', nullable: true },
    recycle_bin_json: { type: 'longtext', nullable: true },
    updated_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP', onUpdate: 'CURRENT_TIMESTAMP' },
  },
});

export const AdminAnnouncements = new EntitySchema({
  name: 'admin_announcements',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    title: { type: 'varchar', length: 180 },
    message_text: { type: 'text' },
    cta_label: { type: 'varchar', length: 80, nullable: true },
    cta_url: { type: 'varchar', length: 255, nullable: true },
    is_active: { type: 'tinyint', width: 1, default: 1 },
    updated_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP', onUpdate: 'CURRENT_TIMESTAMP' },
  },
});
