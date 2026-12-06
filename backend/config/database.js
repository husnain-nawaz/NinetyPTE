import { DataSource } from 'typeorm';
import { User } from '../modules/auth/user.entity.js';
import { DB_DEFINITIONS, env } from './env.js';

const sources = new Map();

function resolveDbConfig(dbKey = 'auth') {
  const config = env.databases[dbKey];
  if (!config) {
    throw new Error(`Unknown database key "${dbKey}"`);
  }
  return config;
}

function configureDataSource(config, database) {
  return new DataSource({
    type: 'mysql',
    host: config.host,
    port: config.port,
    username: config.user,
    password: config.password,
    database,
    entities: config.key === 'auth' && database ? [User] : [],
    invalidWhereValuesBehavior: { null: 'throw', undefined: 'throw' },
    poolSize: config.connectionLimit,
    connectTimeout: 5000,
    charset: 'utf8mb4',
    timezone: 'Z',
    synchronize: false,
    logging: false,
    multipleStatements: false,
    extra: { stringifyObjects: true, flags: ['-LOCAL_FILES'] },
  });
}

export function getDataSource(dbKey = 'auth') {
  if (!sources.has(dbKey)) {
    const cfg = resolveDbConfig(dbKey);
    const source = configureDataSource(cfg, cfg.database);
    const initialized = source.initialize().catch((error) => {
      if (sources.get(dbKey) === initialized) sources.delete(dbKey);
      throw error;
    });
    sources.set(dbKey, initialized);
  }
  return sources.get(dbKey);
}

export function getSqlParameters(values) {
  return values.map((value) => {
    if (value == null) return null;
    if (typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value) ||
        Buffer.isBuffer(value) || (value instanceof Date && Number.isFinite(value.getTime()))) return value;
    const error = new Error('Invalid database parameter.');
    error.statusCode = 400;
    throw error;
  });
}

// Retain tuple-shaped results for existing feature SQL while routing every statement through TypeORM.
export async function runSql(target, statement, values = []) {
  const parameters = getSqlParameters(values);
  return [await target.query(statement, parameters)];
}

export function getDatabase(dbKey = 'auth') {
  return {
    async run(statement, values = []) {
      return runSql(await getDataSource(dbKey), statement, values);
    },
  };
}

/**
 * Creates the target MySQL schema when missing on self-hosted/local MySQL instances.
 */
export async function ensureDatabaseExists(dbKey = 'auth') {
  const cfg = resolveDbConfig(dbKey);
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(cfg.database)) {
    throw new Error('Invalid configured database name.');
  }
  const bootstrap = await configureDataSource(cfg, undefined).initialize();

  try {
    await bootstrap.query(
      `CREATE DATABASE IF NOT EXISTS \`${cfg.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    await bootstrap.destroy();
  }
}

/**
 * Verifies live connectivity for one configured database key.
 */
export async function verifyDatabaseConnection(dbKey = 'auth') {
  const queryMetadata = async () => {
    const [rows] = await getDatabase(dbKey).run(
      'SELECT DATABASE() AS databaseName, VERSION() AS mysqlVersion, NOW() AS serverTime'
    );
    return rows[0];
  };

  try {
    return await queryMetadata();
  } catch (err) {
    if (err.code === 'ER_BAD_DB_ERROR') {
      await ensureDatabaseExists(dbKey);
      await closeDatabasePool(dbKey);
      return queryMetadata();
    }
    throw err;
  }
}

/**
 * Checks connectivity for all 15 feature databases sequentially to stay friendly to shared connection caps.
 */
export async function verifyAllDatabaseConnections() {
  const results = [];
  for (const def of DB_DEFINITIONS) {
    const cfg = env.databases[def.key];
    try {
      const info = await verifyDatabaseConnection(def.key);
      results.push({
        key: def.key,
        label: def.label,
        database: info.databaseName,
        connected: true,
        version: info.mysqlVersion,
      });
    } catch (err) {
      results.push({
        key: def.key,
        label: def.label,
        database: cfg.database,
        connected: false,
        error: err.message,
      });
    }
  }
  return {
    total: results.length,
    connectedCount: results.filter((r) => r.connected).length,
    databases: results,
  };
}

/**
 * Closes one pool cleanly or all active pools during graceful shutdown.
 */
export async function closeDatabasePool(dbKey = null) {
  const keys = dbKey ? [dbKey] : [...sources.keys()];
  for (const key of keys) {
    const pending = sources.get(key);
    sources.delete(key);
    const source = await pending?.catch(() => null);
    if (source?.isInitialized) await source.destroy();
  }
}
