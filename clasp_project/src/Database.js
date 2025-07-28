/**
 * [PRIVATE] A generic function to read all data from any given sheet and convert it to JSON.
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
    return [];
  }
  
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
 * [PRIVATE] Retrieves an array of task objects based on an array of task IDs.
 * @param {Array<string>} idArray An array of task IDs to find.
 * @returns {Array<Object>} An array of the found task objects.
 */
function getTasksDetailsFromIdArray_(idArray) {
  if (!idArray || idArray.length === 0) {
    return [];
  }
  const allTasks = getAllData_('Tasks');
  return allTasks.filter(task => idArray.includes(task.id));
}

/**
 * [PRIVATE] Retrieves an array of device objects based on an array of device IDs.
 * @param {Array<string>} idArray An array of device IDs to find.
 * @returns {Array<Object>} An array of the found device objects.
 */
function getDevicesDetailsFromIdArray_(idArray){
  // Look for devices in the IT_Inventory_Example table.
  if (!idArray || idArray.length === 0) {
    return [];
  }
  const allDevices = getAllData_('IT_Inventory_Example');
  // Assumes the inventory sheet has a unique column named 'id'.
  return allDevices.filter(device => idArray.includes(device.id));
}

/**
 * [PUBLIC] A specific function to get all items from the 'OnboardingCases' sheet.
 * @returns {Array<Object>} An array of onboarding case objects.
 */
function getOnboardings() {
  const SHEET_NAME = 'OnboardingCases';
  return getAllData_(SHEET_NAME);
}

/**
 * [PUBLIC] Fetches details related to a single case, populating nested data.
 * @param {String} caseId The ID of the case to find.
 * @returns {Object|null} An object representing the onboarding case, or null if not found.
 */
function getOnboardingDetails(caseId) {
  const allCases = getOnboardings();
  const caseDetails = allCases.find(c => c.id === caseId);

  if (!caseDetails) {
    return null; // Return null if no case matches the ID.
  }

  // The checklist column stores task ids. Replace them with full task objects.
  if (caseDetails.checklist && caseDetails.checklist.length > 2) { // Check for non-empty array string "[]"
    const taskIds = JSON.parse(caseDetails.checklist);
    caseDetails.checklist = getTasksDetailsFromIdArray_(taskIds);
  } else {
    caseDetails.checklist = [];
  }
  
  // The assigned_devices column stores device ids. Replace them with full device objects.
  if (caseDetails.assigned_devices && caseDetails.assigned_devices.length > 2) {
    const deviceIds = JSON.parse(caseDetails.assigned_devices);
    caseDetails.assigned_devices = getDevicesDetailsFromIdArray_(deviceIds);
  } else {
    caseDetails.assigned_devices = [];
  }
  
  // The uploaded_documents contains Drive file IDs. Replace them with full URLs.
  if (caseDetails.uploaded_documents && caseDetails.uploaded_documents.length > 2) {
    const docIds = JSON.parse(caseDetails.uploaded_documents);
    caseDetails.uploaded_documents = docIds.map(id => `https://drive.google.com/file/d/${id}`);
  } else {
    caseDetails.uploaded_documents = [];
  }

  return caseDetails;
}

/**
 * [PUBLIC] Fetches Inventory from the local database sheet.
 * @returns {Array<Object>} An array of Objects representing inventory items.
 */
function getInventory() {
  // This function will be changed in the future to access data from the Podio API.
  return getAllData_('IT_Inventory_Example');
}

/**
 * [PUBLIC] Updates the status of a task in the db.
 * @param {String} taskId The id of the task to be updated.
 * @param {String} newStatus The new status of the task.
 * @returns {boolean} True if the update was successful, false otherwise.
 */
function updateTaskStatus(taskId, newStatus){
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Tasks');
  if (!sheet) return false;

  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idColIndex = headers.indexOf('id');
  const statusColIndex = headers.indexOf('status');

  // Ensure 'id' and 'status' columns exist
  if (idColIndex === -1 || statusColIndex === -1) {
    return false;
  }

  // Find the row to update. Loop starts at 1 to skip header.
  for (let i = 1; i < data.length; i++) {
    if (data[i][idColIndex] === taskId) {
      // Update the status in the sheet. Note: Range indexes are 1-based.
      // Row index is i + 1, Column index is statusColIndex + 1.
      sheet.getRange(i + 1, statusColIndex + 1).setValue(newStatus);
      return true; // Return true on successful update.
    }
  }

  return false; // Return false if the task ID was not found.
}

// Export public functions for use in tests and other modules.
module.exports = { 
  getOnboardings,
  getOnboardingDetails,
  getInventory,
  updateTaskStatus
};