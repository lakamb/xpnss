/**
 * charts.js — управление графиками через Chart.js
 */

// Палитра цветов
const PALETTE = [
  '#6366f1', '#22d3ee', '#34d399', '#fbbf24', '#f87171',
  '#a78bfa', '#38bdf8', '#4ade80', '#fb923c', '#e879f9',
  '#818cf8', '#67e8f9', '#86efac', '#fde68a', '#fca5a5',
];

function color(i) {
  return PALETTE[i % PALETTE.length];
}

const CHART_DEFAULTS = {
  responsive: true,
  maintainAspectRatio: true,
  animation: { duration: 300 },
  plugins: {
    legend: {
      labels: { color: '#8892a4', font: { size: 11 } },
    },
    tooltip: {
      callbacks: {
        label: ctx => ` ${ctx.dataset.label ?? ''}: ${Number(ctx.raw).toLocaleString('ru-RU', { maximumFractionDigits: 0 })} ₽`,
      },
    },
  },
  scales: {
    x: {
      ticks: { color: '#8892a4', font: { size: 11 } },
      grid: { color: '#2a2f3e' },
    },
    y: {
      ticks: {
        color: '#8892a4',
        font: { size: 11 },
        callback: v => v.toLocaleString('ru-RU', { maximumFractionDigits: 0 }),
      },
      grid: { color: '#2a2f3e' },
    },
  },
};

function applyDefaults(cfg) {
  cfg.options = cfg.options || {};
  cfg.options = {
    ...CHART_DEFAULTS,
    ...cfg.options,
    plugins: { ...CHART_DEFAULTS.plugins, ...(cfg.options.plugins || {}) },
    scales: { ...CHART_DEFAULTS.scales, ...(cfg.options.scales || {}) },
  };
  return cfg;
}

// Registry of active Chart instances
const instances = {};

function destroyIfExists(id) {
  if (instances[id]) {
    instances[id].destroy();
    delete instances[id];
  }
}

/**
 * Bar chart — расходы по категориям.
 * @param {string} canvasId
 * @param {{ labels: string[], values: number[] }} data
 */
export function renderBarChart(canvasId, data) {
  destroyIfExists(canvasId);
  const ctx = document.getElementById(canvasId).getContext('2d');
  instances[canvasId] = new Chart(ctx, applyDefaults({
    type: 'bar',
    data: {
      labels: data.labels,
      datasets: [{
        label: 'Расходы',
        data: data.values,
        backgroundColor: data.labels.map((_, i) => color(i) + 'cc'),
        borderColor: data.labels.map((_, i) => color(i)),
        borderWidth: 1,
        borderRadius: 4,
      }],
    },
    options: {
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { maxRotation: 45, minRotation: 30 } },
      },
    },
  }));
}

/**
 * Line chart — расходы по дням.
 * @param {string} canvasId
 * @param {{ dates: string[], totals: number[] }} data
 */
export function renderLineTimeChart(canvasId, data) {
  destroyIfExists(canvasId);
  const ctx = document.getElementById(canvasId).getContext('2d');
  instances[canvasId] = new Chart(ctx, applyDefaults({
    type: 'line',
    data: {
      labels: data.dates,
      datasets: [{
        label: 'Расходы за день',
        data: data.totals,
        borderColor: '#6366f1',
        backgroundColor: '#6366f120',
        borderWidth: 2,
        pointRadius: 3,
        pointHoverRadius: 5,
        fill: true,
        tension: 0.3,
      }],
    },
    options: {
      plugins: { legend: { display: false } },
    },
  }));
}

/**
 * Line chart — расходы по месяцам, отдельная линия на категорию.
 * @param {string} canvasId
 * @param {{ months: string[], series: { category: string, data: number[] }[] }} data
 * @param {function} fmtMonth  — форматирование YYYY-MM → метка
 */
export function renderLineMonthChart(canvasId, data, fmtMonth) {
  destroyIfExists(canvasId);
  const ctx = document.getElementById(canvasId).getContext('2d');
  const labels = data.months.map(fmtMonth);
  const datasets = data.series.map((s, i) => ({
    label: s.category,
    data: s.data,
    borderColor: color(i),
    backgroundColor: color(i) + '30',
    borderWidth: 2,
    pointRadius: 3,
    pointHoverRadius: 5,
    fill: false,
    tension: 0.3,
  }));

  instances[canvasId] = new Chart(ctx, applyDefaults({
    type: 'line',
    data: { labels, datasets },
    options: {
      plugins: {
        legend: { position: 'bottom', labels: { boxWidth: 12, padding: 12 } },
      },
    },
  }));
}

/**
 * Bar chart — cashflow по месяцам.
 * @param {string} canvasId
 * @param {{ month: string, total: number }[]} rows
 * @param {function} fmtMonth
 */
export function renderCashflowChart(canvasId, rows, fmtMonth) {
  destroyIfExists(canvasId);
  const ctx = document.getElementById(canvasId).getContext('2d');
  instances[canvasId] = new Chart(ctx, applyDefaults({
    type: 'bar',
    data: {
      labels: rows.map(r => fmtMonth(r.month)),
      datasets: [{
        label: 'Расходы',
        data: rows.map(r => r.total),
        backgroundColor: '#6366f1cc',
        borderColor: '#6366f1',
        borderWidth: 1,
        borderRadius: 4,
      }],
    },
    options: {
      plugins: { legend: { display: false } },
    },
  }));
}
