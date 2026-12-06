import { verifyAllDatabaseConnections } from '../../config/database.js';
import { initializeDatabase } from '../../database/initDatabase.js';
import { sendSuccess } from '../../shared/apiResponse.js';
import { listUiControls } from '../ui-control/uiControl.model.js';

/**
 * GET /api/health — checks connectivity across all configured NinetyPTE MySQL/MariaDB databases.
 */
export async function getSystemHealth(req, res) {
  const detailed = req.user?.role === 'superadmin';
  res.setHeader('Cache-Control', 'no-store');
  try {
    const dbInfo = await initializeDatabase();
    const cluster = await verifyAllDatabaseConnections();
    const uiControls = await listUiControls().catch(() => []);
    const allConnected = cluster.connectedCount === cluster.total;

    return sendSuccess(
      res,
      {
        status: allConnected ? 'up' : 'partial',
        service: 'ninetypte-backend',
        database: {
          connected: cluster.connectedCount > 0,
          connectedDatabases: cluster.connectedCount,
          totalDatabases: cluster.total,
          ...(detailed && {
            name: dbInfo.databaseName,
            mysqlVersion: dbInfo.mysqlVersion,
            serverTime: dbInfo.serverTime,
            cluster: cluster.databases,
          }),
        },
        uiControlsCount: uiControls.length,
      },
      allConnected
        ? `All ${cluster.total} NinetyPTE databases and API server are connected`
        : `${cluster.connectedCount}/${cluster.total} NinetyPTE databases connected`
    );
  } catch (err) {
    return sendSuccess(
      res,
      {
        status: 'degraded',
        service: 'ninetypte-backend',
        database: {
          connected: false,
          ...(detailed && { error: err.message }),
        },
        uiControlsCount: 0,
      },
      'API server is running, waiting for MySQL connection'
    );
  }
}
