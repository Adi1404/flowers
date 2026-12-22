// Dates as plain 'YYYY-MM-DD' strings in her local calendar.

export const pad2 = n => String(n).padStart(2, '0');
export const ymdOf = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const todayYmd = () => ymdOf(new Date());

const parts = s => s.split('-').map(Number);
export const utcOf = s => { const [y, m, d] = parts(s); return Date.UTC(y, m - 1, d); };
export const dayIndex = (start, date) => Math.round((utcOf(date) - utcOf(start)) / 86400000) + 1;
export const addDays = (s, k) => {
  const t = new Date(utcOf(s) + k * 86400000);
  return `${t.getUTCFullYear()}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())}`;
};
export const isValidYmd = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(utcOf(s));

const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MO = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const weekday = s => WD[new Date(utcOf(s)).getUTCDay()];
export const longDate = s => { const [, m, d] = parts(s); return `${weekday(s)}, ${d} ${MO[m - 1]}`; };
export const shortDate = s => { const [, m, d] = parts(s); return `${d} ${MO[m - 1].slice(0, 3)}`; };
export const monthDay = s => s.slice(5);

export function msToMidnight(now = new Date()) {
  const t = new Date(now);
  t.setHours(24, 0, 0, 0);
  return t - now;
}

export function countdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return `${pad2(h)}:${pad2(m)}:${pad2(sec)}`;
}
