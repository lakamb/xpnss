/**
 * normalizer.js — преобразование сырых строк CSV в нормализованный формат транзакций.
 *
 * Структура таблицы:
 *   col A — день недели (игнорируется)
 *   col B — дата (dd.MM.yyyy)
 *   col C+ — категории расходов (заголовок в строке 0)
 *
 * Результат: { transactions: Transaction[], categories: string[] }
 * Transaction: { date: string (ISO), category: string, amount: number }
 */

/**
 * Парсит дату в формате dd.MM.yyyy → 'YYYY-MM-DD'
 * Возвращает null если строка не является датой.
 * @param {string} str
 * @returns {string|null}
 */
function parseDate(str) {
  if (!str) return null;
  const m = str.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!m) return null;
  const [, d, mo, y] = m;
  return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

/**
 * Парсит числовое значение из ячейки.
 * Убирает пробелы, знак ₽, тысячные разделители.
 * @param {string} str
 * @returns {number|null}
 */
function parseAmount(str) {
  if (!str || str.trim() === '') return null;
  const cleaned = str.replace(/[₽\s\u00a0]/g, '').replace(',', '.');
  const n = parseFloat(cleaned);
  return isNaN(n) ? null : n;
}

/**
 * Главная функция нормализации.
 * @param {string[][]} rows — двумерный массив из parseCsv
 * @returns {{ transactions: object[], categories: string[] }}
 */
export function normalizeRows(rows) {
  if (!rows || rows.length < 2) {
    return { transactions: [], categories: [] };
  }

  // Первая строка — заголовки
  const header = rows[0];

  // Определяем категории (col C и далее, индекс >= 2)
  const categories = [];
  const categoryIndices = [];
  for (let i = 2; i < header.length; i++) {
    const name = header[i]?.trim();
    if (name) {
      categories.push(name);
      categoryIndices.push(i);
    }
  }

  const transactions = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];

    // col B — дата
    const dateStr = row[1]?.trim();
    const date = parseDate(dateStr);
    if (!date) continue; // пропускаем строки без корректной даты

    for (let ci = 0; ci < categoryIndices.length; ci++) {
      const colIdx = categoryIndices[ci];
      const amount = parseAmount(row[colIdx]);
      if (amount === null || amount === 0) continue;

      transactions.push({
        date,
        category: categories[ci],
        amount,
      });
    }
  }

  return { transactions, categories };
}

/**
 * Применяет фильтры к массиву транзакций.
 * @param {object[]} transactions
 * @param {{ from?: string, to?: string, categories?: string[] }} filters
 * @returns {object[]}
 */
export function applyFilters(transactions, filters = {}) {
  return transactions.filter(tx => {
    if (filters.from && tx.date < filters.from) return false;
    if (filters.to   && tx.date > filters.to)   return false;
    if (filters.categories?.length && !filters.categories.includes(tx.category)) return false;
    return true;
  });
}
