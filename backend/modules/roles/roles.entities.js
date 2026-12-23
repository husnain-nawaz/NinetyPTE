import { EntitySchema } from 'typeorm';

export const DashboardRole = new EntitySchema({
  name: 'dashboard_roles',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    name: { type: 'varchar', length: 80, unique: true },
    permissions: { type: 'simple-json' },
    system_key: { type: 'varchar', length: 40, nullable: true, unique: true },
    trashed_at: { type: 'datetime', nullable: true },
  },
});

export const DashboardRoleAssignment = new EntitySchema({
  name: 'dashboard_role_assignments',
  columns: {
    user_id: { type: 'int', unsigned: true, primary: true },
    role_id: { type: 'int', unsigned: true, primary: true },
  },
  foreignKeys: [
    { target: 'User', columnNames: ['user_id'], referencedColumnNames: ['id'], onDelete: 'CASCADE' },
    { target: 'dashboard_roles', columnNames: ['role_id'], referencedColumnNames: ['id'], onDelete: 'CASCADE' },
  ],
});
