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
 * [PRIVATE] A generic helper to find a specific cell by record ID and header name, and update its value.
 * @param {string} sheetName The name of the sheet to modify.
 * @param {string} recordId The unique ID of the row to find.
 * @param {string} fieldToUpdate The header name of the column to update.
 * @param {any} newValue The new value to write to the cell.
 * @returns {boolean} True if the update was successful, false otherwise.
 */
function updateCell_(sheetName, recordId, fieldToUpdate, newValue) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet) return false;

  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idColIndex = headers.indexOf('id'); // Assumes the unique ID column is always 'id'
  const fieldColIndex = headers.indexOf(fieldToUpdate);

  if (idColIndex === -1 || fieldColIndex === -1) {
    return false; // ID or Field column not found
  }

  for (let i = 1; i < data.length; i++) {
    if (data[i][idColIndex] === recordId) {
      // Found the correct row, now update the correct column.
      sheet.getRange(i + 1, fieldColIndex + 1).setValue(newValue);
      return true;
    }
  }

  return false; // Record ID not found
}

/**
 * [PRIVATE] A generic helper to append a data object as a new row to any sheet.
 * It matches the object's keys to the sheet's headers to ensure correct column order.
 * @param {string} sheetName The name of the sheet to append to.
 * @param {Object} dataObject The object containing the data for the new row.
 */
function appendRow_(sheetName, dataObject) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet) {
    throw new Error(`Sheet "${sheetName}" not found.`);
  }

  // Get headers from the sheet to determine column order.
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  
  // Map the data object to an array in the same order as the headers.
  const newRow = headers.map(header => dataObject[header] || ''); // Use empty string for missing properties

  // Append the new row to the sheet.
  sheet.appendRow(newRow);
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
 */
function updateTaskStatus(taskId, newStatus) {
  return updateCell_('Tasks', taskId, 'status', newStatus);
}

/**
 * [PUBLIC] Adds a new case to the 'OnboardingCases' sheet.
 * @param {Object} caseData A simple object with the new case's data.
 * @returns {Object} The full case object that was created.
 */
function addCase(caseData) {
  // 1. Validate mandatory fields for a new case.
  const mandatoryFields = {
    firstName: caseData.firstName,
    lastName: caseData.lastName,
    privateEmail: caseData.privateEmail,
    internStartingDate: caseData.internStartingDate
  };
  for (const [field, value] of Object.entries(mandatoryFields)) {
    if (!value) {
      throw new Error(`Mandatory field "${field}" is missing.`);
    }
  }

  // 2. Prepare the full data object with defaults.
  const newCase = {
    id: `C-${Date.now()}`,
    first_name: caseData.firstName,
    last_name: caseData.lastName,
    full_name: `${caseData.firstName} ${caseData.lastName}`,
    private_email: caseData.privateEmail,
    iban: caseData.iban || '',
    status: 'In Vorbereitung',
    intern_starting_date: caseData.internStartingDate,
    supervisor: caseData.supervisor || '',
    checklist: '[]',
    assigned_devices: '[]',
    notes: caseData.notes || '',
    uploaded_documents: '[]'
  };

  // 3. Call the helper to write the data to the sheet.
  appendRow_('OnboardingCases', newCase);

  // 4. Return the complete object that was created.
  return newCase;
}

/**
 * [PUBLIC] Appends a new Google Drive document ID to a specific case's record.
 */
function addDocument(caseId, documentId) {
  // READ the existing data first.
  const allCases = getAllData_('OnboardingCases');
  const targetCase = allCases.find(c => c.id === caseId);

  if (!targetCase) {
    return false; // Case not found
  }
  
  //PREPARE the new value (the append logic).
  let docIds = [];
  if (targetCase.uploaded_documents && targetCase.uploaded_documents.length > 2) {
    docIds = JSON.parse(targetCase.uploaded_documents);
  }
  docIds.push(documentId);
  const updatedDocsJson = JSON.stringify(docIds);

  // WRITE the new value using our central helper.
  return updateCell_('OnboardingCases', caseId, 'uploaded_documents', updatedDocsJson);
}

/**
 * [PUBLIC] Adds a new task to the 'Tasks' sheet.
 * @param {Object} taskData An object containing the new task's data.
 * - Required properties: owner, dueDate.
 * @returns {Object} The full task object that was created.
 * @throws {Error} If a mandatory field is missing.
 */
function addTask(taskData) {
  // 1. [TASK-SPECIFIC LOGIC] Validate mandatory fields.
  const mandatoryFields = {
    owner: taskData.owner,
    dueDate: taskData.dueDate
  };
  for (const [field, value] of Object.entries(mandatoryFields)) {
    if (!value) {
      throw new Error(`Mandatory field "${field}" is missing.`);
    }
  }

  // 2. [TASK-SPECIFIC LOGIC] Prepare the full task object with defaults.
  const newTask = {
    id: `T-${Date.now()}`, // Generate a unique Task ID
    owner: taskData.owner,
    due_date: taskData.dueDate,
    status: 'Pending' // Set a default status for all new tasks
  };

  // 3. [GENERIC LOGIC] Call the helper to write the data to the sheet.
  appendRow_('Tasks', newTask);

  // 4. Return the complete object that was created.
  return newTask;
}



// Export public functions
module.exports = { 
  getOnboardings,
  getOnboardingDetails,
  getInventory,
  updateTaskStatus,
  addCase,
  addDocument,
  addTask 
};