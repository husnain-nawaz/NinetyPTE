// Models bind scalar fields explicitly. Reject nested request values before they reach the driver.
export function scalarFields(fields) {
  for (const [key, value] of Object.entries(fields)) {
    if (value == null) fields[key] = null;
    else if (typeof value !== 'string' && typeof value !== 'boolean' && !Number.isFinite(value) &&
        !Buffer.isBuffer(value) && !(value instanceof Date && Number.isFinite(value.getTime()))) {
      const error = new Error('Invalid database parameter.');
      error.statusCode = 400;
      throw error;
    }
  }
  return fields;
}
