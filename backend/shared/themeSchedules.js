const COUNTRY_CODE = /^[A-Z]{2}$/;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
const MAX_SCHEDULES = 200;
const validCountries = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });

function scheduleError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

function parseScheduleTime(value) {
  if (typeof value !== 'string' || !ISO_UTC.test(value)) return null;
  const time = new Date(value);
  if (!Number.isFinite(time.getTime())) return null;
  const iso = time.toISOString();
  return iso === value || iso.replace('.000Z', 'Z') === value ? iso : null;
}

export function findThemeScheduleConflict(candidate, schedules) {
  if (!candidate.enabled) return null;
  const startsAt = Date.parse(candidate.startsAt);
  const endsAt = Date.parse(candidate.endsAt);
  for (const schedule of schedules) {
    if (!schedule.enabled || schedule.id === candidate.id) continue;
    if (startsAt >= Date.parse(schedule.endsAt) || endsAt <= Date.parse(schedule.startsAt)) continue;
    const countries = candidate.countries.filter((code) => schedule.countries.includes(code));
    if (countries.length) return { schedule, countries };
  }
  return null;
}

export function getThemeScheduleConflictMessage({ schedule, countries }) {
  return `This schedule overlaps with “${schedule.name}” in ${countries.join(', ')}. Change the dates or countries, or pause the other schedule.`;
}

export function validateThemeSchedules(input, themeIds) {
  if (!Array.isArray(input) || input.length > MAX_SCHEDULES) {
    throw scheduleError(`Use a list of up to ${MAX_SCHEDULES} theme schedules.`);
  }

  const ids = new Set();
  const schedules = [];
  for (const item of input) {
    const id = typeof item?.id === 'string' ? item.id.trim() : '';
    const name = typeof item?.name === 'string' ? item.name.trim() : '';
    if (!id || id.length > 64 || ids.has(id)) throw scheduleError('Each theme schedule needs a unique ID.');
    if (!name || name.length > 80) throw scheduleError('Enter an event name of up to 80 characters.');
    if (!themeIds.has(item.themeId)) {
      throw scheduleError(`Choose an available theme for “${name}” before saving. Themes used by schedules cannot be deleted.`, 409);
    }

    const countries = Array.isArray(item.countries)
      ? [...new Set(item.countries.map((code) => typeof code === 'string' ? code.trim().toUpperCase() : ''))]
      : [];
    if (!countries.length || countries.some((code) => !COUNTRY_CODE.test(code) || code === 'ZZ' || !validCountries.of(code))) {
      throw scheduleError(`Choose valid countries for “${name}”.`);
    }

    const startsAt = parseScheduleTime(item.startsAt);
    const endsAt = parseScheduleTime(item.endsAt);
    if (!startsAt || !endsAt || Date.parse(startsAt) >= Date.parse(endsAt)) {
      throw scheduleError(`Choose a valid end time after the start time for “${name}”.`);
    }
    if (typeof item.enabled !== 'boolean') throw scheduleError('Choose whether the schedule is enabled.');

    const schedule = { id, name, themeId: item.themeId, countries, startsAt, endsAt, enabled: item.enabled };
    const conflict = findThemeScheduleConflict(schedule, schedules);
    if (conflict) throw scheduleError(getThemeScheduleConflictMessage(conflict), 409);
    ids.add(id);
    schedules.push(schedule);
  }
  return schedules;
}

export function getThemeScheduleStatus(schedule, now) {
  if (!schedule.enabled) return 'Paused';
  if (now < Date.parse(schedule.startsAt)) return 'Scheduled';
  if (now >= Date.parse(schedule.endsAt)) return 'Ended';
  return 'Active';
}

export function getActiveThemeSchedule(schedules, country, now) {
  if (!country) return null;
  return schedules.find((schedule) => schedule.countries.includes(country) && getThemeScheduleStatus(schedule, now) === 'Active') || null;
}
