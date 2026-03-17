/**
 * app.js — главный контроллер приложения.
 */

import { loadRawRows } from './loader.js';
import { normalizeRows, applyFilters } from './normalizer.js';
import {
  fmt, fmtMonth,
  summarizeByCategory, summarizeByMonthCategory,
  cashflowByMonth, topTransactions, anomalies,
  computeKpi, categoryTotals, dailyTotals, monthlyCategoryMatrix,
} from './analytics.js';
import {
  renderBarChart, renderLineTimeChart,
  renderLineMonthChart, renderCashflowChart,
} from './charts.js';

// ─── State ──────────────────────────────────────────────────────────
const state = {
  allTransactions: [],
  categories: [],
  filtered: [],
  filters: { from: '', to: '', categories: [] },
  sortSummary: { col: 'total', dir: 'desc' },
  lastUrl: '',
};

// ─── DOM refs ────────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const btnLoad    = $('btnLoad');
const btnRefresh = $('btnRefresh');
const btnReset   = $('btnReset');
const sheetsUrl  = $('sheetsUrl');
const statusBar  = $('statusBar');
const filtersSection = $('filtersSection');
const mainContent    = $('mainContent');
const filterFrom  = $('filterFrom');
const filterTo    = $('filterTo');
const categoryChips = $('categoryChips');
const drillModal  = $('drillModal');
const drillTitle  = $('drillTitle');
const drillTable  = $('drillTable');
const btnDrillClose = $('btnDrillClose');
const kpiRow = $('kpiRow');

// ─── Status helpers ──────────────────────────────────────────────────
function showStatus(msg, type = 'loading') {
  statusBar.className = `status-bar ${type}`;
  statusBar.innerHTML = type === 'loading'
    ? `<span class="spinner"></span>${msg}`
    : msg;
  statusBar.classList.remove('hidden');
}
function hideStatus() { statusBar.classList.add('hidden'); }

// ─── Load data ───────────────────────────────────────────────────────
async function loadData() {
  const url = sheetsUrl.value.trim();
  if (!url) { showStatus('Введите ссылку на Google Sheets', 'error'); return; }

  btnLoad.disabled = true;
  btnRefresh.disabled = true;
  showStatus('Загружаем данные из Google Sheets…');

  try {
    const rows = await loadRawRows(url);
    const { transactions, categories } = normalizeRows(rows);

    if (!transactions.length) {
      showStatus('Данные не найдены или таблица пустая', 'error');
      return;
    }

    state.allTransactions = transactions;
    state.categories = categories;
    state.lastUrl = url;
    state.filters = { from: '', to: '', categories: [] };

    // Определяем диапазон дат для фильтров
    const dates = transactions.map(t => t.date).sort();
    filterFrom.value = dates[0];
    filterTo.value   = dates[dates.length - 1];
    filterFrom.min   = dates[0];
    filterFrom.max   = dates[dates.length - 1];
    filterTo.min     = dates[0];
    filterTo.max     = dates[dates.length - 1];

    renderChips();
    applyAndRender();

    filtersSection.classList.remove('hidden');
    mainContent.classList.remove('hidden');
    showStatus(`Загружено ${transactions.length} транзакций по ${categories.length} категориям`, 'success');
    setTimeout(hideStatus, 3000);

    btnRefresh.disabled = false;
  } catch (err) {
    showStatus(`Ошибка: ${err.message}`, 'error');
    console.error(err);
  } finally {
    btnLoad.disabled = false;
  }
}

// ─── Chips ───────────────────────────────────────────────────────────
function renderChips() {
  categoryChips.innerHTML = '';
  state.categories.forEach(cat => {
    const chip = document.createElement('span');
    chip.className = 'chip active';
    chip.textContent = cat;
    chip.dataset.cat = cat;
    chip.addEventListener('click', () => {
      const active = state.filters.categories;
      if (active.includes(cat)) {
        state.filters.categories = active.filter(c => c !== cat);
        chip.classList.remove('active');
      } else {
        state.filters.categories.push(cat);
        chip.classList.add('active');
      }
      applyAndRender();
    });
    categoryChips.appendChild(chip);
  });
}

function syncChips() {
  categoryChips.querySelectorAll('.chip').forEach(chip => {
    const active = state.filters.categories;
    const allActive = active.length === 0;
    chip.classList.toggle('active', allActive || active.includes(chip.dataset.cat));
  });
}

// ─── Apply filters & render ───────────────────────────────────────────
function applyAndRender() {
  const catFilter = state.filters.categories.length === state.categories.length
    ? []
    : state.filters.categories;

  state.filtered = applyFilters(state.allTransactions, {
    from: filterFrom.value || undefined,
    to:   filterTo.value   || undefined,
    categories: catFilter,
  });

  renderKpi();
  renderActiveTab();
}

// ─── KPI ──────────────────────────────────────────────────────────────
function renderKpi() {
  const { totalSpent, txCount, categoryCount, avgPerDay } = computeKpi(state.filtered);
  kpiRow.innerHTML = [
    { label: 'Всего расходов', value: `${fmt(totalSpent)} ₽` },
    { label: 'Транзакций',     value: txCount },
    { label: 'Категорий',      value: categoryCount },
    { label: 'Среднее в день', value: `${fmt(avgPerDay)} ₽` },
  ].map(k => `
    <div class="kpi-card">
      <div class="kpi-label">${k.label}</div>
      <div class="kpi-value">${k.value}</div>
    </div>
  `).join('');
}

// ─── Tabs ─────────────────────────────────────────────────────────────
let activeTab = 'summary';

document.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    activeTab = btn.dataset.tab;
    document.getElementById(`tab-${activeTab}`).classList.add('active');
    renderTab(activeTab);
  });
});

function renderActiveTab() { renderTab(activeTab); }

function renderTab(tab) {
  switch (tab) {
    case 'summary':   renderSummary(); break;
    case 'monthly':   renderMonthly(); break;
    case 'cashflow':  renderCashflow(); break;
    case 'charts':    renderCharts(); break;
    case 'analytics': renderAnalytics(); break;
  }
}

// ─── Summary table ────────────────────────────────────────────────────
function renderSummary() {
  let rows = summarizeByCategory(state.filtered);
  const { col, dir } = state.sortSummary;
  rows.sort((a, b) => {
    const v = col === 'category'
      ? a[col].localeCompare(b[col])
      : a[col] - b[col];
    return dir === 'asc' ? v : -v;
  });

  const tbody = document.querySelector('#summaryTable tbody');
  tbody.innerHTML = rows.map(r => `
    <tr class="clickable" data-category="${escHtml(r.category)}">
      <td>${escHtml(r.category)}</td>
      <td class="num">${fmt(r.total)} ₽</td>
      <td class="num">${fmt(r.avg)} ₽</td>
      <td class="num">${r.days}</td>
    </tr>
  `).join('');

  // Update sort icons
  document.querySelectorAll('#summaryTable .sort-icon').forEach(el => {
    el.className = 'sort-icon';
  });
  const th = document.querySelector(`#summaryTable [data-col="${col}"] .sort-icon`);
  if (th) th.className = `sort-icon ${dir}`;

  // Drill-down on row click
  tbody.querySelectorAll('tr.clickable').forEach(tr => {
    tr.addEventListener('click', () => showDrill(tr.dataset.category));
  });
}

// Sort click handlers
document.querySelectorAll('#summaryTable .sortable-col').forEach(th => {
  th.addEventListener('click', () => {
    const col = th.dataset.col;
    if (state.sortSummary.col === col) {
      state.sortSummary.dir = state.sortSummary.dir === 'asc' ? 'desc' : 'asc';
    } else {
      state.sortSummary.col = col;
      state.sortSummary.dir = col === 'category' ? 'asc' : 'desc';
    }
    renderSummary();
  });
});

// ─── Monthly table ────────────────────────────────────────────────────
function renderMonthly() {
  const rows = summarizeByMonthCategory(state.filtered);
  const tbody = document.querySelector('#monthlyTable tbody');
  tbody.innerHTML = rows.map(r => `
    <tr>
      <td>${fmtMonth(r.month)}</td>
      <td>${escHtml(r.category)}</td>
      <td class="num">${fmt(r.total)} ₽</td>
    </tr>
  `).join('') || '<tr><td colspan="3" style="color:var(--muted);text-align:center">Нет данных</td></tr>';
}

// ─── Cashflow ─────────────────────────────────────────────────────────
function renderCashflow() {
  const rows = cashflowByMonth(state.filtered);
  const tbody = document.querySelector('#cashflowTable tbody');
  tbody.innerHTML = rows.map(r => `
    <tr>
      <td>${fmtMonth(r.month)}</td>
      <td class="num">${fmt(r.total)} ₽</td>
    </tr>
  `).join('') || '<tr><td colspan="2" style="color:var(--muted);text-align:center">Нет данных</td></tr>';

  if (rows.length) renderCashflowChart('cashflowChart', rows, fmtMonth);
}

// ─── Charts ───────────────────────────────────────────────────────────
function renderCharts() {
  const catData = categoryTotals(state.filtered);
  if (catData.labels.length) renderBarChart('barChart', catData);

  const dayData = dailyTotals(state.filtered);
  if (dayData.dates.length) renderLineTimeChart('lineTimeChart', dayData);

  // Для line month chart используем только категории, присутствующие в filtered
  const activeCats = [...new Set(state.filtered.map(t => t.category))];
  const matrix = monthlyCategoryMatrix(state.filtered, activeCats);
  if (matrix.months.length) renderLineMonthChart('lineMonthChart', matrix, fmtMonth);
}

// ─── Analytics ────────────────────────────────────────────────────────
function renderAnalytics() {
  // Top 10
  const top = topTransactions(state.filtered, 10);
  const topTbody = document.querySelector('#topTable tbody');
  topTbody.innerHTML = top.map((t, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${t.date}</td>
      <td>${escHtml(t.category)}</td>
      <td class="num">${fmt(t.amount)} ₽</td>
    </tr>
  `).join('') || '<tr><td colspan="4" style="color:var(--muted);text-align:center">Нет данных</td></tr>';

  // Anomalies
  const anom = anomalies(state.filtered, 2);
  const anomTbody = document.querySelector('#anomalyTable tbody');
  anomTbody.innerHTML = anom.map(a => {
    const cls = a.ratio >= 3 ? 'anomaly-high' : 'anomaly-mid';
    return `
      <tr>
        <td>${a.date}</td>
        <td>${escHtml(a.category)}</td>
        <td class="num ${cls}">${fmt(a.amount)} ₽</td>
        <td class="num">${fmt(a.avg)} ₽</td>
        <td class="num ${cls}">${a.ratio.toFixed(1)}×</td>
      </tr>
    `;
  }).join('') || '<tr><td colspan="5" style="color:var(--muted);text-align:center">Аномалий не обнаружено</td></tr>';
}

// ─── Drill-down ───────────────────────────────────────────────────────
function showDrill(category) {
  const rows = state.filtered
    .filter(t => t.category === category)
    .sort((a, b) => a.date.localeCompare(b.date));

  drillTitle.textContent = `${category} — детализация`;
  const tbody = drillTable.querySelector('tbody');
  tbody.innerHTML = rows.map(r => `
    <tr>
      <td>${r.date}</td>
      <td class="num">${fmt(r.amount)} ₽</td>
    </tr>
  `).join('');

  drillModal.classList.remove('hidden');
}

btnDrillClose.addEventListener('click', () => drillModal.classList.add('hidden'));
drillModal.querySelector('.modal-backdrop').addEventListener('click', () => drillModal.classList.add('hidden'));
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') drillModal.classList.add('hidden');
});

// ─── Filters events ───────────────────────────────────────────────────
filterFrom.addEventListener('change', applyAndRender);
filterTo.addEventListener('change', applyAndRender);

btnReset.addEventListener('click', () => {
  const dates = state.allTransactions.map(t => t.date).sort();
  filterFrom.value = dates[0];
  filterTo.value   = dates[dates.length - 1];
  state.filters.categories = [];
  syncChips();
  applyAndRender();
});

// ─── Load button ─────────────────────────────────────────────────────
btnLoad.addEventListener('click', loadData);
btnRefresh.addEventListener('click', loadData);
sheetsUrl.addEventListener('keydown', e => { if (e.key === 'Enter') loadData(); });

// ─── Auto-load on start ───────────────────────────────────────────────
loadData();

// ─── Helpers ─────────────────────────────────────────────────────────
function escHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
