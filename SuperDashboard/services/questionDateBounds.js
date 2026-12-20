export function questionDateBounds(dateFrom, dateThrough) {
  const createdFrom = dateFrom ? new Date(`${dateFrom}T00:00:00`).toISOString() : undefined;
  if (!dateThrough) return { createdFrom };

  const [year, month, day] = dateThrough.split('-').map(Number);
  const followingDay = new Date(0);
  followingDay.setFullYear(year, month - 1, day + 1);
  followingDay.setHours(0, 0, 0, 0);
  return { createdFrom, createdBefore: followingDay.toISOString() };
}
