import { Table, TableColumn, TableForeignKey, TableIndex } from 'typeorm';
import { getDataSource } from '../config/database.js';
import { learningTables } from '../modules/learning-data/learningDataPolicy.js';

const establishedLearningTables = new Set();

async function ensureLearningColumns(runner, name) {
  const definition = learningTables[name];
  if (!definition || establishedLearningTables.has(name)) return;
  const { age = 'created_at', owner = 'user_id', indexes, replaceUnique, composite } = definition;
  const existing = await runner.getTable(name);
  if (!existing.findColumnByName('learning_reset_id')) {
    try {
      await runner.addColumn(name, new TableColumn({ name: 'learning_reset_id', type: 'bigint', unsigned: true, default: 0 }));
    } catch (error) {
      if (error.code !== 'ER_DUP_FIELDNAME') throw error;
    }
  }
  if (!existing.findColumnByName('learning_recheck_at')) {
    try {
      await runner.addColumn(name, new TableColumn({ name: 'learning_recheck_at', type: 'datetime', isNullable: true }));
    } catch (error) {
      if (error.code !== 'ER_DUP_FIELDNAME') throw error;
    }
  }
  const needed = {
    idx_learning_age: [age], idx_learning_reset_rows: ['learning_reset_id'],
    idx_learning_retention: ['learning_recheck_at', age],
    idx_learning_owner: [owner, age], ...indexes,
  };
  for (const [indexName, columnNames] of Object.entries(needed)) {
    if (existing.indices.some(index => index.name === indexName ||
      columnNames.every((column, position) => index.columnNames[position] === column))) continue;
    try {
      await runner.createIndex(name, new TableIndex({ name: indexName, columnNames }));
    } catch (error) {
      if (error.code !== 'ER_DUP_KEYNAME') throw error;
    }
  }
  if (replaceUnique) {
    const [oldName, columns] = replaceUnique;
    const newName = `${oldName}_reset`;
    if (existing.indices.some(index => index.name === oldName)) {
      try {
        await runner.query(`ALTER TABLE \`${name}\` DROP INDEX \`${oldName}\`, ADD UNIQUE KEY \`${newName}\` (${[...columns, 'learning_reset_id'].join(', ')})`);
      } catch (error) {
        if (error.code !== 'ER_CANT_DROP_FIELD_OR_KEY' || !(await runner.getTable(name)).indices.some(index => index.name === newName)) throw error;
      }
    }
  }
  if (composite && !existing.primaryColumns.some(column => column.name === 'learning_reset_id')) {
    await runner.query(`ALTER TABLE \`${name}\` DROP PRIMARY KEY, ADD PRIMARY KEY (${[...composite, 'learning_reset_id'].join(', ')})`);
  }
  establishedLearningTables.add(name);
}

// Only add fields introduced after the original release to an existing installation.
const addedColumns = {
  learning_data_resets: ['recovery_reference', 'purged_at', 'kind', 'active_profile_user_id', 'replacement_user_id', 'recovery_email',
    'requested_by_name', 'archive_storage', 'purge_storage', 'archive_measured_at'],
  mock_blueprints: ['published_json', 'display_order', 'archived_at'],
  mock_sessions: ['exam_json', 'exam_key', 'expires_at'],
  users: ['flagged_at', 'account_deleted_at', 'dashboard_restricted', 'dashboard_restricted_until',
    'student_restricted', 'student_restricted_until', 'moderation_version', 'session_version',
    'profile_address', 'profile_photo_key', 'profile_photo', 'website_administrator', 'profile_restarted',
    'referrer_user_id', 'signup_referral_code', 'referral_code', 'referral_first_used_at', 'account_number_key', 'audio_privacy'],
  user_profiles: ['dashboard_preferences_json'],
  questions: ['audio_url', 'image_url', 'image_type', 'video_url', 'prompt_document_json', 'published_tracks', 'core_inherited', 'core_link_draft'],
  media_assets: ['storage_path', 'original_name', 'trashed_at', 'purge_started_at', 'recording_origin_owner_id', 'recording_move_path'],
  ai_evaluations: ['recording_url', 'community_score_state'],
  community_answers: ['category'],
  promo_coupons: ['trashed_at', 'starts_at', 'max_uses_per_user', 'audience', 'new_user_days', 'eligible_user_ids', 'is_draft', 'system_key'],
  discount_redemptions: ['audience', 'welcome_user_id', 'offer_id'],
  exam_voucher_orders: ['trashed_at', 'payment_id', 'issued_at', 'issued_by', 'expires_on', 'staff_note'],
  payment_transactions: ['trashed_at', 'checkout_key', 'discount_coupon_id', 'discount_code', 'discount_saved', 'discount_offer_id'],
  payment_confirmations: ['discount_coupon_id', 'discount_account_key', 'welcome_discount_account_key'],
  user_subscriptions: [],
  ui_controls: ['recycle_bin_json'],
  dashboard_roles: ['trashed_at', 'system_key'],
  contact_messages: ['phone', 'category', 'staff_note', 'trashed_at', 'revision', 'submission_key'],
  support_cases: ['retention_state', 'trashed_at', 'trash_reason', 'agent_bin_dismissals', 'reason_code'],
  support_case_events: ['activity_class'],
  job_resumes: ['country_code', 'flat_storage', 'purge_requested_at'],
  job_listings: ['status', 'revision'],
  job_applications: ['stage', 'revision'],
  job_application_updates: ['recycled_application_id', 'notice_title'],
};

export async function readWithSchemaRecovery(read, ensureSchema) {
  try {
    return await read();
  } catch (error) {
    if (!['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR'].includes(error.driverError?.code ?? error.code)) throw error;
    await ensureSchema();
    return read();
  }
}

export async function ensureTables(dbKey, names) {
  const source = await getDataSource(dbKey);
  const runner = source.createQueryRunner();
  try {
    for (const name of names) {
      const metadata = source.getMetadata(name);
      const table = Table.create(metadata, source.driver);
      table.foreignKeys = metadata.foreignKeys.map(key => TableForeignKey.create(key, source.driver));
      for (const column of table.columns) {
        if (['varchar', 'char', 'text', 'longtext'].includes(column.type)) {
          column.charset = 'utf8mb4';
          column.collation ??= 'utf8mb4_unicode_ci';
        }
      }
      try {
        await runner.createTable(table, true);
      } catch (error) {
        if (error.code !== 'ER_TABLE_EXISTS_ERROR') throw error;
      }
      await ensureLearningColumns(runner, name);
      if (!addedColumns[name]) continue;
      const existing = await runner.getTable(name);
      for (const columnName of addedColumns[name]) {
        if (existing.findColumnByName(columnName)) continue;
        try {
          await runner.addColumn(name, table.findColumnByName(columnName));
        } catch (error) {
          if (error.code !== 'ER_DUP_FIELDNAME') throw error;
        }
      }
      if (['users', 'payment_confirmations', 'exam_voucher_orders', 'contact_messages'].includes(name)) {
        for (const index of table.indices) {
          if (existing.indices.some(({ name }) => name === index.name)) continue;
          try {
            await runner.createIndex(name, index);
          } catch (error) {
            if (error.code !== 'ER_DUP_KEYNAME') throw error;
          }
        }
      }
      if (name === 'contact_messages') {
        const current = existing.findColumnByName('status').enum;
        const statuses = table.findColumnByName('status').enum;
        if (current.join(',') !== statuses.join(',')) {
          if (!current.every((status, index) => status === statuses[index])) {
            throw new Error('Unexpected contact message status enum.');
          }
          await runner.query(`ALTER TABLE contact_messages MODIFY status ENUM(${statuses.map(status => `'${status}'`).join(',')}) NOT NULL DEFAULT 'new'`);
        }
      }
      if (name === 'support_case_events' && !existing.indices.some(({ name }) => name === 'idx_support_event_author_date')) {
        try {
          await runner.createIndex(name, table.indices.find(({ name }) => name === 'idx_support_event_author_date'));
        } catch (error) {
          if (error.code !== 'ER_DUP_KEYNAME') throw error;
        }
      }
      if (name === 'learning_data_resets') {
        for (const index of ['uq_active_profile_deletion', 'idx_learning_reset_requested', 'idx_profile_replacement', 'idx_recovery_email', 'idx_reset_storage_audit']) {
          if (existing.indices.some(({ name }) => name === index)) continue;
          try {
            await runner.createIndex(name, table.indices.find(({ name }) => name === index));
          } catch (error) {
            if (error.code !== 'ER_DUP_KEYNAME') throw error;
          }
        }
      }
      if (name === 'user_subscriptions' && Number(existing.findColumnByName('created_at').precision ?? 0) < 3) {
        await runner.query('ALTER TABLE user_subscriptions MODIFY created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)');
      }
      if (name === 'media_assets') {
        const purposes = existing.findColumnByName('purpose').enum;
        if (!purposes.includes('resource')) {
          if (purposes.join(',') !== 'question_audio,user_recording,video,image') {
            throw new Error('Unexpected media purpose enum. Review the existing media schema before adding resources.');
          }
          // Append the enum value in place. Keep the existing ordinals and default.
          await runner.query("ALTER TABLE media_assets MODIFY purpose ENUM('question_audio','user_recording','video','image','resource') NOT NULL DEFAULT 'user_recording', ALGORITHM=INPLACE, LOCK=NONE");
        }
      }
      if (name === 'questions') {
        const difficulty = existing.findColumnByName('difficulty');
        if (!difficulty.isNullable || (difficulty.default != null && difficulty.default !== 'NULL')) {
          const optional = difficulty.clone();
          optional.isNullable = true;
          optional.default = undefined;
          optional.charset = undefined;
          optional.collation = undefined;
          await runner.changeColumn(name, difficulty, optional);
        }
      }
    }
  } finally {
    await runner.release();
  }
}
