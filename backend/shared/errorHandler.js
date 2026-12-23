const INTERNAL_ERROR_LEAK_RE =
  /internal\s+server\s+error|sql|mysql|typeorm|econn|enotfound|etimedout|stack\s*trace|gemini_api_key|\.env\b|hostinger|request\s+failed\s*\(\d+\)|route\s+not\s+found|syntaxerror|typeerror|referenceerror|cannot\s+read\s+propert/i;
const TEMPORARY_SERVICE_ERRORS = new Set([
  'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'EPIPE', 'PROTOCOL_CONNECTION_LOST',
  'ER_CON_COUNT_ERROR', 'ER_TOO_MANY_USER_CONNECTIONS', 'ER_USER_LIMIT_REACHED', 'ER_SERVER_SHUTDOWN',
  'ER_LOCK_WAIT_TIMEOUT', 'ER_LOCK_DEADLOCK',
]);

function resolvePublicError(err) {
  if (err?.type === 'entity.too.large') {
    return {
      statusCode: 413,
      message: 'Your recording or file is too large to submit. Please try a shorter one.',
    };
  }
  if (err?.type === 'entity.parse.failed') {
    return {
      statusCode: 400,
      message: 'We could not process your request. Please refresh the page and try again.',
    };
  }

  const code = err?.driverError?.code || err?.code || err?.cause?.code;
  const statusCode = Number(err?.statusCode) || (TEMPORARY_SERVICE_ERRORS.has(code) ? 503 : 500);
  if (typeof err?.userMessage === 'string' && err.userMessage.trim()) {
    return { statusCode, message: err.userMessage.trim() };
  }

  if (statusCode >= 500) {
    if (statusCode === 504) {
      return { statusCode, message: 'This is taking longer than expected. Please try again.' };
    }
    if (statusCode === 503) {
      return { statusCode, message: 'This service is temporarily busy. Please try again in a moment.' };
    }
    return { statusCode, message: 'Something went wrong on our side. Please try again in a moment.' };
  }

  const rawMsg = typeof err?.message === 'string' ? err.message.trim() : '';
  if (!rawMsg || INTERNAL_ERROR_LEAK_RE.test(rawMsg)) {
    return { statusCode, message: 'Unable to complete your request. Please try again.' };
  }
  return { statusCode, message: rawMsg };
}

/**
 * Handles unmatched API routes cleanly without exposing server routing internals.
 */
export function notFoundHandler(_req, res) {
  return res.status(404).json({
    success: false,
    message: 'The requested service could not be found.',
  });
}

/**
 * Centralized Express error middleware returning user-safe JSON error payloads
 * while logging full technical details on the server.
 */
export function errorHandler(err, req, res, _next) {
  const { statusCode, message } = resolvePublicError(err);
  if (statusCode === 503) {
    res.setHeader('Cache-Control', 'no-store');
    if (!res.hasHeader('Retry-After')) res.setHeader('Retry-After', '2');
  }
  if (statusCode >= 500) {
    console.error(`[NinetyPTE API ${statusCode}] ${req?.method || ''} ${req?.originalUrl || ''}:`, err?.message || err);
  }
  return res.status(statusCode).json({
    success: false,
    message,
  });
}
