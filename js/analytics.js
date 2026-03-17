/**
 * analytics.js — вычисление всех аналитических срезов из нормализованных транзакций.
 */

/** Форматирует число в читаемый вид */
export function fmt(n) {
  return n.toLocaleString('ru-RU', { maximumFractionDigits: 0 });
}

/** YYYY-MM → "Март 2026" */
export function fmtMonth(ym) {
  const [y, m] = ym.split('-');
  const d = new Date(+y, +m - 1, 1);
  return d.toLocaleString('ru-RU', { month: 'long', year: 'numeric' });
}

/** YYYY-MM-DD → "Март 2026" (ключ) */
function monthKey(date) {
  return date.slice(0, 7); // 'YYYY-MM'
}

/**
 * Сводка по категориям.
 * @param {object[]} transactions
 * @returns {{ category, total, avg, days }[]}
 */
export function summarizeByCategory(transactions) {
  const map = {};
  for (const tx of transactions) {
    if (!map[tx.category]) map[tx.category] = { total: 0, dates: new Set() };
    map[tx.category].total += tx.amount;
    map[tx.category].dates.add(tx.date);
  }
  return Object.entries(map).map(([category, v]) => ({
    category,
    total: v.total,
    days: v.dates.size,
    avg: v.total / v.dates.size,
  }));
}

/**
 * Сводка по месяцам × категориям.
 * @param {object[]} transactions
 * @returns {{ month, category, total }[]}
 */
export function summarizeByMonthCategory(transactions) {
  const map = {};
  for (const tx of transactions) {
    const mk = monthKey(tx.date);
    const key = `${mk}||${tx.category}`;
    map[key] = (map[key] || 0) + tx.amount;
  }
  return Object.entries(map)
    .map(([key, total]) => {
      const [month, category] = key.split('||');
      return { month, category, total };
    })
    .sort((a, b) => a.month.localeCompare(b.month) || a.category.localeCompare(b.category));
}

/**
 * Cashflow по месяцам (суммарные расходы).
 * @param {object[]} transactions
 * @returns {{ month, total }[]}
 */
export function cashflowByMonth(transactions) {
  const map = {};
  for (const tx of transactions) {
    const mk = monthKey(tx.date);
    map[mk] = (map[mk] || 0) + tx.amount;
  }
  return Object.entries(map)
    .map(([month, total]) => ({ month, total }))
    .sort((a, b) => a.month.localeCompare(b.month));
}

/**
 * Топ-N транзакций по сумме.
 * @param {object[]} transactions
 * @param {number} n
 * @returns {object[]}
 */
export function topTransactions(transactions, n = 10) {
  return [...transactions]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, n);
}

/**
 * Аномальные траты: дни, когда сумма > threshold × среднее по категории.
 * @param {object[]} transactions
 * @param {number} threshold
 * @returns {{ date, category, amount, avg, ratio }[]}
 */
export function anomalies(transactions, threshold = 2) {
  // Среднее по категории (по дням с расходами)
  const catStats = {};
  for (const tx of transactions) {
    if (!catStats[tx.category]) catStats[tx.category] = { sum: 0, days: new Set() };
    catStats[tx.category].sum += tx.amount;
    catStats[tx.category].days.add(tx.date);
  }
  const avgs = {};
  for (const [cat, s] of Object.entries(catStats)) {
    avgs[cat] = s.sum / s.days.size;
  }

  return transactions
    .filter(tx => tx.amount > threshold * avgs[tx.category])
    .map(tx => ({
      ...tx,
      avg: avgs[tx.category],
      ratio: tx.amount / avgs[tx.category],
    }))
    .sort((a, b) => b.ratio - a.ratio);
}

/**
 * KPI-данные.
 * @param {object[]} transactions
 * @returns {{ totalSpent, txCount, categoryCount, avgPerDay }}
 */
export function computeKpi(transactions) {
  const totalSpent = transactions.reduce((s, t) => s + t.amount, 0);
  const txCount = transactions.length;
  const categoryCount = new Set(transactions.map(t => t.category)).size;
  const days = new Set(transactions.map(t => t.date));
  const avgPerDay = days.size ? totalSpent / days.size : 0;
  return { totalSpent, txCount, categoryCount, avgPerDay };
}

/**
 * Суммы по категориям (для bar chart).
 * @param {object[]} transactions
 * @returns {{ labels: string[], values: number[] }}
 */
export function categoryTotals(transactions) {
  const map = {};
  for (const tx of transactions) {
    map[tx.category] = (map[tx.category] || 0) + tx.amount;
  }
  const sorted = Object.entries(map).sort((a, b) => b[1] - a[1]);
  return {
    labels: sorted.map(e => e[0]),
    values: sorted.map(e => e[1]),
  };
}

/**
 * Суммы по дням (line chart по времени).
 * @param {object[]} transactions
 * @returns {{ dates: string[], totals: number[] }}
 */
export function dailyTotals(transactions) {
  const map = {};
  for (const tx of transactions) {
    map[tx.date] = (map[tx.date] || 0) + tx.amount;
  }
  const sorted = Object.entries(map).sort((a, b) => a[0].localeCompare(b[0]));
  return {
    dates: sorted.map(e => e[0]),
    totals: sorted.map(e => e[1]),
  };
}

/**
 * Суммы по месяцам × категориям (для line chart по месяцам).
 * @param {object[]} transactions
 * @param {string[]} categories
 * @returns {{ months: string[], series: { category: string, data: number[] }[] }}
 */
export function monthlyCategoryMatrix(transactions, categories) {
  // Уникальные месяцы (отсортированные)
  const monthSet = new Set(transactions.map(tx => monthKey(tx.date)));
  const months = [...monthSet].sort();

  const series = categories.map(cat => {
    const data = months.map(m => {
      return transactions
        .filter(tx => tx.category === cat && monthKey(tx.date) === m)
        .reduce((s, tx) => s + tx.amount, 0);
    });
    return { category: cat, data };
  });

  return { months, series };
}
