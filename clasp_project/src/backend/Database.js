/**
 * @file This file contains the Data Access Layer.
 * It is responsible for all low-level CRUD (Create, Read, Update, Delete)
 * operations on the Google Sheet. It contains no business logic.
 */

/**
 * A generic function to read all data from any given sheet and convert it to JSON.
 * @private
 * @param {string} sheetName The name of the sheet to read data from.
 * @returns {Array<Object>} An array of objects representing the rows.
 * @throws {Error} If the sheet is not found or is invalid.
 */
export function getAllRows_(sheetName) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet) throw new Error(`Sheet with name "${sheetName}" not found.`);
  const values = sheet.getDataRange().getValues();
  if (!values || values.length <= 1) return [];
  const headers = values.shift();
  const data = values.map(row => {
    let obj = {};
    headers.forEach((header, index) => {
      obj[header] = row[index];
    });
    return obj;
  });

  return data;
}

/**
 * Finds a single row in any sheet by its ID.
 * @private
 * @param {string} sheetName The name of the sheet to search.
 * @param {string} recordId The ID of the row to find.
 * @returns {Object|null} The found row as an object, or null.
 */
export function getRowById_(sheetName, recordId) {
  const allRows = getAllRows_(sheetName);
  return allRows.find(row => row.id === recordId) || null;
}

/**
 * Makes a value safe to write to a cell. Strings that start with = + - @
 * (or a tab/carriage return) would be interpreted by Sheets as a formula,
 * so form input like "=IMPORTXML(...)" gets a leading apostrophe, which
 * Sheets stores as plain text and does not display.
 * @private
 * @param {any} value The value to write.
 * @returns {any} The value, escaped if it is a formula-like string.
 */
export function toSafeCellValue_(value) {
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

/**
 * A generic helper to find a specific cell by record ID and header name, and update its value.
 * @private
 * @param {string} sheetName The name of the sheet to modify.
 * @param {string} recordId The unique ID of the row to find.
 * @param {string} fieldToUpdate The header name of the column to update.
 * @param {any} newValue The new value to write to the cell.
 * @returns {boolean} True if the update was successful, false otherwise.
 */
export function updateCell_(sheetName, recordId, fieldToUpdate, newValue) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet) return false;
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idColIndex = headers.indexOf('id');
  const fieldColIndex = headers.indexOf(fieldToUpdate);
  if (idColIndex === -1 || fieldColIndex === -1) return false;

  for (let i = 1; i < data.length; i++) {
    if (data[i][idColIndex] === recordId) {
      sheet.getRange(i + 1, fieldColIndex + 1).setValue(toSafeCellValue_(newValue));
      return true;
    }
  }
  return false;
}

/**
 * A generic helper to append a data object as a new row to any sheet.
 * It matches the object's keys to the sheet's headers to ensure correct column order.
 * @private
 * @param {string} sheetName The name of the sheet to append to.
 * @param {Object} dataObject The object containing the data for the new row.
 */
export function appendRow_(sheetName, dataObject) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet) throw new Error(`Sheet "${sheetName}" not found.`);
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const newRow = headers.map(header => toSafeCellValue_(dataObject[header] || ''));

  sheet.appendRow(newRow);
}

/**
 * Deletes a row from a sheet based on its unique record ID.
 * @private
 * @param {string} sheetName The name of the sheet to delete from.
 * @param {string} recordId The id of the record to be deleted
 * @returns true if successful, false otherwise
 */
export function deleteRow_(sheetName, recordId) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet) return false;
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idColIndex = headers.indexOf('id');
  if (idColIndex === -1) return false;

  // Loop backwards when deleting to avoid row index issues.
  for (let i = data.length - 1; i >= 1; i--) {
    if (data[i][idColIndex] === recordId) {
      sheet.deleteRow(i + 1);
      return true;
    }
  }
  return false;
}