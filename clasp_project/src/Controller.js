/**
 * @file This file contains the Control/Service Layer.
 * It is responsible for all business logic and acts as the main API
 * for the frontend (WebApp.gs) or triggers (Code.gs).
 */

const REQUIRED_DOCUMENTS = ["Bank Details", "Learning Agreement", "Intern Agreement"];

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

  // --- This logic remains the same ---
  // Populate the checklist with full task objects.
  if (caseDetails.checklist && caseDetails.checklist.length > 2) {
    const taskIds = JSON.parse(caseDetails.checklist);
    const allTasks = getAllRows_('Tasks');
    caseDetails.checklist = allTasks.filter(task => taskIds.includes(task.id));
  } else {
    caseDetails.checklist = [];
  }

  // Populate assigned devices with full device objects.
  if (caseDetails.assigned_devices && caseDetails.assigned_devices.length > 2) {
    const deviceIds = JSON.parse(caseDetails.assigned_devices);
    const allDevices = getAllRows_('IT_Inventory_Example');
    caseDetails.assigned_devices = allDevices.filter(device => deviceIds.includes(device.id));
  } else {
    caseDetails.assigned_devices = [];
  }

  // --- UPDATED LOGIC for Document Checklist ---
  // The old "uploaded_documents" logic is removed.
  // The new logic parses the checklist object and builds URLs from file IDs.
  if (caseDetails.document_checklist && caseDetails.document_checklist.length > 2) {
    const checklist = JSON.parse(caseDetails.document_checklist);
    // Loop through each required document (e.g., "Bank Details") in the checklist.
    for (const docName in checklist) {
      const docInfo = checklist[docName];
      if (docInfo.fileId) {
        // If a fileId exists, convert it to a full URL.
        docInfo.fileUrl = `https://drive.google.com/file/d/${docInfo.fileId}`;
      } else {
        docInfo.fileUrl = null;
      }
    }
    caseDetails.document_checklist = checklist;
  } else {
    caseDetails.document_checklist = {};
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

    const documentChecklist = {};
    REQUIRED_DOCUMENTS.forEach(docName => {
        documentChecklist[docName] = { status: "missing", fileId: null };
    });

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
        uploaded_documents: '[]',
        document_checklist: JSON.stringify(documentChecklist)
    };

    appendRow_('OnboardingCases', newCase);
    return newCase;
}

/**
 * [PUBLIC] Submits a document for a case, updating the checklist status.
 * @param {string} caseId The ID of the case.
 * @param {string} documentName The type of document being submitted (e.g., "Bank Details").
 * @param {string} documentId The new Google Drive file ID.
 * @returns {boolean} True if successful.
 * @throws {Error} If the document is not in a submittable state.
 */
function submitDocumentForReview(caseId, documentName, documentId) {
  const targetCase = getRowById_('OnboardingCases', caseId);
  if (!targetCase) {
    throw new Error(`Case with ID "${caseId}" not found.`);
  }
  
  // 1. READ the current checklist.
  const checklist = JSON.parse(targetCase.document_checklist || '{}');
  const documentState = checklist[documentName];

  if (!documentState) {
    throw new Error(`"${documentName}" is not a required document for this case.`);
  }

  // 2. CHECK the current status.
  if (documentState.status === 'submitted_for_review' || documentState.status === 'approved') {
    throw new Error(`Cannot submit "${documentName}"; its status is already "${documentState.status}".`);
  }

  // 3. PREPARE the new value.
  documentState.status = 'submitted_for_review';
  documentState.fileId = documentId;
  const updatedChecklistJson = JSON.stringify(checklist);

  // 4. WRITE the new value using our central helper.
  return updateCell_('OnboardingCases', caseId, 'document_checklist', updatedChecklistJson);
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
 * [PUBLIC] Checks the inventory for all items.
 * This is the designated function to later be switched to a Podio API call.
 * @returns {Array<Object>} A list of all inventory items.
 */
function checkInventory() {
  return getAllRows_('IT_Inventory_Example');
}

module.exports = {
    getOnboardings,
    getOnboardingDetails,
    getPodioInventory,
    updateTaskStatus,
    addCase,
    submitDocumentForReview,
    addTask,
    processNewOnboardingCase,
    checkInventory
}