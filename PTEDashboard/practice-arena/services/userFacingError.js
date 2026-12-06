const TECHNICAL_ERROR_RE =
  /internal\s+server\s+error|request\s+failed\s*\(\d+\)|http\s*5\d{2}|bad\s+gateway|service\s+unavailable|gateway\s+time-?out|failed\s+to\s+fetch|networkerror|load\s+failed|unexpected\s+token|unexpected\s+end\s+of\s+json|syntaxerror|typeerror|referenceerror|sqlite|mysql|typeorm|econn|enotfound|etimedout|stack\s*trace|gemini_api_key|\.env\b/i;

/**
 * Converts any technical/network/server exception into a plain, helpful user message
 * so developer or internal errors never appear in student-facing UI.
 */
export function toFriendlyUserError(
  errOrMessage,
  fallback = 'Something went wrong. Please try again in a moment.'
) {
  const raw =
    typeof errOrMessage === 'string'
      ? errOrMessage.trim()
      : typeof errOrMessage?.message === 'string'
        ? errOrMessage.message.trim()
        : '';

  if (!raw) return fallback;
  if (/failed\s+to\s+fetch|networkerror|load\s+failed|internet|offline/i.test(raw)) {
    return 'Unable to connect right now. Please check your internet connection and try again.';
  }
  if (/abort|timed?\s*out|504/i.test(raw)) {
    return 'This is taking longer than expected. Please try again in a moment.';
  }
  if (TECHNICAL_ERROR_RE.test(raw) || /<\s*!doctype|<\s*html/i.test(raw)) {
    return fallback;
  }
  return raw;
}
