import { getAllCountries, getCountryForTimezone } from 'countries-and-timezones';

export const countryOptions = Object.values(getAllCountries()).sort((a, b) => a.name.localeCompare(b.name));
export const countryNames = new Intl.DisplayNames(['en'], { type: 'region' });

export function inferCountryFromTimeZone() {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return timeZone ? getCountryForTimezone(timeZone)?.id || null : null;
}
