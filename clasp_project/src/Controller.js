/**
 * @file This file contains the Control/Service Layer.
 * It is responsible for all business logic and acts as the main API
 * for the frontend (WebApp.gs) or triggers (Code.gs).
 */

/**
 * [PUBLIC] Gets a simple list of all onboarding cases.
 * @returns {Array<Object>} An array of onboarding case objects.
 */
function getOnboardings() {
  return getAllRows_('OnboardingCases');
}

/**
 * [PUBLIC] Fetches and assembles the complete details for a single onboarding case.
 * @param {String} caseId The ID of the case to find.
 * @returns {Object|null} A fully populated object for the onboarding case.
 */
function getOnboardingDetails(caseId) {
  const caseDetails = getRowById_('OnboardingCases', caseId);
  if (!caseDetails) return null;

  // Business Logic: Populate the checklist with full task objects.
  if (caseDetails.checklist && caseDetails.checklist.length > 2) {
    const taskIds = JSON.parse(caseDetails.checklist);
    const allTasks = getAllRows_('Tasks');
    caseDetails.checklist = allTasks.filter(task => taskIds.includes(task.id));
  } else {
    caseDetails.checklist = [];
  }
  
  // Business Logic: Populate assigned devices with full device objects.
  if (caseDetails.assigned_devices && caseDetails.assigned_devices.length > 2) {
    const deviceIds = JSON.parse(caseDetails.assigned_devices);
    const allDevices = getAllRows_('IT_Inventory_Example');
    caseDetails.assigned_devices = allDevices.filter(device => deviceIds.includes(device.id));
  } else {
    caseDetails.assigned_devices = [];
  }
  
  // Business Logic: Convert document IDs to full URLs.
  if (caseDetails.uploaded_documents && caseDetails.uploaded_documents.length > 2) {
    const docIds = JSON.parse(caseDetails.uploaded_documents);
    caseDetails.uploaded_documents = docIds.map(id => `https://drive.google.com/file/d/${id}`);
  } else {
    caseDetails.uploaded_documents = [];
  }

  return caseDetails;
}

/**
 * [PUBLIC] Fetches inventory. This is the place to decide whether to use a local sheet or an external API.
 * @returns {Array<Object>} An array of inventory items.
 */
function getPodioInventory() {
  // For now, it gets data from the local sheet. In the future, you can swap this
  // line with a call to your `APIs.gs` file without changing any other code.
  return getAllRows_('IT_Inventory_Example');
}

/**
 * [PUBLIC] Updates the status of a task.
 */
function updateTaskStatus(taskId, newStatus) {
  return updateCell_('Tasks', taskId, 'status', newStatus);
}

/**
 * [PUBLIC] Adds a new case after validating and preparing the data.
 * @returns {Object} The full case object that was created.
 */
function addCase(caseData) {
  const mandatoryFields = {
    firstName: caseData.firstName,
    lastName: caseData.lastName,
    privateEmail: caseData.privateEmail,
    internStartingDate: caseData.internStartingDate
  };
  for (const [field, value] of Object.entries(mandatoryFields)) {
    if (!value) throw new Error(`Mandatory field "${field}" is missing.`);
  }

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

  appendRow_('OnboardingCases', newCase);
  return newCase;
}

/**
 * [PUBLIC] Appends a new document ID to a case's record.
 */
function addDocument(caseId, documentId) {
  const targetCase = getRowById_('OnboardingCases', caseId);
  if (!targetCase) return false;
  
  let docIds = [];
  if (targetCase.uploaded_documents && targetCase.uploaded_documents.length > 2) {
    docIds = JSON.parse(targetCase.uploaded_documents);
  }
  docIds.push(documentId);
  const updatedDocsJson = JSON.stringify(docIds);

  return updateCell_('OnboardingCases', caseId, 'uploaded_documents', updatedDocsJson);
}

/**
 * [PUBLIC] Adds a new task after validating and preparing the data.
 */
function addTask(taskData) {
  const mandatoryFields = { owner: taskData.owner, dueDate: taskData.dueDate };
  for (const [field, value] of Object.entries(mandatoryFields)) {
    if (!value) throw new Error(`Mandatory field "${field}" is missing.`);
  }

  const newTask = {
    id: `T-${Date.now()}`,
    owner: taskData.owner,
    due_date: taskData.dueDate,
    status: 'Pending'
  };

  appendRow_('Tasks', newTask);
  return newTask;
}

 /**
 * [PUBLIC] High-level function to process a new onboarding case from a form.
 * This is the main entry point for the process.
 */
function processNewOnboardingCase(caseData) {
  // First, call the existing addCase logic to create the case object.
  const newCase = addCase(caseData);

  // After the case is successfully created, send the welcome email.
  sendWelcomeEmail_(newCase.private_email, newCase.first_name);

  return newCase;
}

/**
 * [PUBLIC] Handles the business logic for uploading a file and assigning it to a case.
 * @param {string} caseId The ID of the case.
 * @param {Blob} fileBlob The file blob object from a form or trigger.
 * @returns {boolean} True if successful.
 */
function uploadAndAssignDocument(caseId, fileBlob) {
  // 1. Call the API layer to save the file and get its ID.
  const newFileId = saveFileToDrive_(caseId, fileBlob);

  if (!newFileId) {
    console.error(`Failed to save file for case ${caseId}`);
    return false;
  }

  // 2. Call the existing database logic to append the new ID to the record.
  return addDocument(caseId, newFileId);
}

module.exports = {
    getOnboardings,
    getOnboardingDetails,
    getPodioInventory,
    updateTaskStatus,
    addCase,
    addDocument,
    addTask,
    processNewOnboardingCase,
    uploadAndAssignDocument
}