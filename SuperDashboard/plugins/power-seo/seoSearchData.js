function csvRecords(text) {
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (char === '"') {
      if (quoted && source[index + 1] === '"') { value += '"'; index += 1; }
      else quoted = !quoted;
    } else if (!quoted && (char === ',' || char === '\n')) {
      row.push(value.trim());
      value = '';
      if (char === '\n') { rows.push(row); row = []; }
    } else value += char;
  }
  if (quoted) throw new Error('The CSV has an unclosed quoted field.');
  return [...rows, [...row, value.trim()]].filter((record) => record.some(Boolean));
}

export function readSearchConsoleCsv(text, kind) {
  const [header, ...rows] = csvRecords(text);
  const columns = header?.map((cell) => cell.toLowerCase());
  const keyName = kind === 'pages' ? 'url' : 'query';
  const key = columns?.findIndex((label) => (kind === 'pages' ? ['top pages', 'page', 'url'] : ['top queries', 'query']).includes(label));
  const metrics = ['clicks', 'impressions', 'ctr', 'position'];
  if (!(key >= 0) || metrics.some((metric) => !columns.includes(metric))) throw new Error(`Use the Search Console ${kind === 'pages' ? 'Pages' : 'Queries'} CSV with its standard columns.`);
  const result = rows.flatMap((row) => {
    const label = row[key];
    if (!label) return [];
    if (kind === 'pages') {
      try { if (!['https:', 'http:'].includes(new URL(label).protocol)) return []; } catch { return []; }
    }
    const values = Object.fromEntries(metrics.map((metric) => {
      const raw = row[columns.indexOf(metric)] || '';
      const number = Number(raw.replace(/[%,\s]/g, ''));
      return [metric, raw ? metric === 'ctr' && raw.includes('%') ? number / 100 : number : NaN];
    }));
    if (Object.values(values).some((value) => !Number.isFinite(value) || value < 0) || values.ctr > 1) return [];
    return [{ [keyName]: label, ...values }];
  });
  if (!result.length) throw new Error('No valid Search Console data rows were found.');
  return result;
}
