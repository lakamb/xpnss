/**
 * loader.js — загрузка данных из Google Sheets через публичный CSV-экспорт
 */

/**
 * Извлекает spreadsheet ID из любого формата URL Google Sheets.
 * @param {string} url
 * @returns {string} spreadsheetId
 */
export function extractSpreadsheetId(url) {
  const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (!match) throw new Error('Не удалось извлечь spreadsheet ID из ссылки');
  return match[1];
}

/**
 * Загружает CSV из Google Sheets (публичный экспорт).
 * Работает с листами, у которых открыт доступ "по ссылке".
 * @param {string} spreadsheetId
 * @param {number|string} gid  — идентификатор листа (0 для первого)
 * @returns {Promise<string>} raw CSV text
 */
export async function fetchSheetCsv(spreadsheetId, gid = 0) {
  const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv&gid=${gid}`;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Ошибка загрузки данных: ${resp.status} ${resp.statusText}`);
  }
  return resp.text();
}

/**
 * Парсит CSV-строку в двумерный массив строк.
 * Поддерживает значения в кавычках, содержащие запятые/переносы строк.
 * @param {string} csv
 * @returns {string[][]}
 */
export function parseCsv(csv) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    const next = csv[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  // last field / row
  if (field || row.length) {
    row.push(field.trim());
    if (row.some(c => c !== '')) rows.push(row);
  }

  return rows;
}

/**
 * Полный пайплайн: URL → сырой массив строк CSV.
 * @param {string} url  Google Sheets URL
 * @returns {Promise<string[][]>}
 */
export async function loadRawRows(url) {
  const id = extractSpreadsheetId(url);
  const csv = await fetchSheetCsv(id);
  return parseCsv(csv);
}
