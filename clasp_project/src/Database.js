/**
 *  [PRIVATE] A generic function to read all data from any given sheet and convert it to JSON.
 * @param {string} sheetName The name of the sheet to read data from.
 * @returns {Array<Object>} An array of objects representing the rows.
 * @throws {Error} If the sheet is not found or is invalid.
 */
function getAllData_(sheetName) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  
  if (!sheet) {
    throw new Error(`Sheet with name "${sheetName}" not found.`);
  }

  const values = sheet.getDataRange().getValues();

  if (!values || values.length <= 1) {
    return []; // Return empty array if sheet is empty or has only a header
  }
  
  const headers = values.shift(); // Get and remove the header row
  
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
 * [PRIVATE] Finds a specific task by its ID from the "Tasks" sheet.
 * @param {string} taskId The ID of the task to find.
 * @returns {Object|null} The task object if found, otherwise null.
 */
function getTaskDetail_(taskId) {
  // Handle invalid input gracefully.
  if (!taskId) {
    return null;
  }
  const tasks = getAllData_('Tasks');
  // Use the .find() method to search for the task.
  const task = tasks.find(t => t.id === taskId);
  return task || null;
}

/**
 * A specific function to get all items from the 'OnboardingCases' sheet.
 * This avoids errors from typos in the sheet name.
 * @returns {Array<Object>} An array of onboarding case objects.
 */
function getOnboardings() {
  const SHEET_NAME = 'OnboardingCases';
  return getAllData_(SHEET_NAME);
}

// Export both functions for use in tests and other modules.
module.exports = { 
  getAllData_,
  getTaskDetail_,
  getOnboardings
};
