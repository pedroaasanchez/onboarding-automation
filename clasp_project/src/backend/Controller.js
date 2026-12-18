/**
 * @file This file contains the Control/Service Layer.
 * It is responsible for all business logic and acts as the main API
 * for the frontend (WebApp.gs) or triggers (Code.gs).
 */

// region Imports

import { Config } from './Config'; // Import the central configuration

import {
    saveFileToDrive_,
    createCalendarEvent_,
    getRoleEmails_,
    getAvailableDeviceFromPodio_,
    assignDeviceInPodio_,
    getAssignedLogisticsFromPodio_,
    getAssignedDevicesFromPodio_,
    getAvailableLogisticsFromPodio_,
    assignLogisticsInPodio_,
    generateDocFromTemplate_,
    sendEmailFromTemplate_,
    setUpAccessToFile_,
} from './APIs';

import {
    getAllRows_,
    getRowById_,
    updateCell_,
    appendRow_,
} from './Database';

import {
    requireAdmin_,
    requireSignedInUser_,
    requireTriggerOrAdmin_,
    isUserAuthorized_,
    isCaseOwner_,
    ACCESS_DENIED_MESSAGE,
} from './Auth';
// endregion

// region Constants
// Upload limits for handleDocumentUpload.
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
const PDF_MAGIC_BYTES = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

const SHEET_NAMES = {
    CASES: 'OnboardingCases',
    TASKS: 'Tasks',
};

const DOCUMENT_TYPES = {
    PRE_AGREEMENT: ['Bank Details', 'Learning Agreement'],
    POST_AGREEMENT: ['Signed Volunteer Agreement'],
};

const ONBOARDING_STATUS = {
    INITIATED: 'Initiated',
    ARRIVAL_PREP: 'Arrival Prep',
    WAITING_ARRIVAL: 'Waiting Arrival',
    IN_TRAINING: 'In Training',
    COMPLETE: 'Complete',
    ON_HOLD: 'On Hold',
    CANCELLED: 'Cancelled',
    ARCHIVED: 'Archived'
}

const TASK_STATUS = {
    PENDING: 'Pending',
    DONE: 'Done'
}

const DOCUMENT_STATUS = {
    MISSING: 'missing',
    SUBMITTED: 'submitted_for_review',
    REJECTED: 'rejected',
    APPROVED: 'approved',
    PENDING_SIGNATURE: 'pending_signature'
}
// endregion

// region Private Helpers
/**
 * Safely parses a JSON string, returning a default value on failure.
 * @private
 * @param {string} jsonString The string to parse.
 * @param {any} [defaultValue=[]] The value to return if parsing fails.
 * @returns {any} The parsed object or the default value.
 */
const _safeJsonParse = (jsonString, defaultValue = []) => {
    try {
        // Ensure the input is a string and not empty/null before parsing.
        if (typeof jsonString === 'string' && jsonString.length > 2) {
            return JSON.parse(jsonString);
        }
    } catch (e) {
        console.error(`JSON parse error for string "${jsonString}": ${e}. Returning default value.`);
    }
    return defaultValue;
};

/**
 * Converts a date object to an ISO string if it's a valid Date.
 * @private
 * @param {any} dateValue The value to process.
 * @returns {string | any} The ISO string or the original value.
 */
const _sanitizeDate = (dateValue) => {
    if (dateValue instanceof Date) {
        return dateValue.toISOString();
    }
    return dateValue;
};

/**
 * Calculates a date N business days from a given start date.
 * @private
 * @param {number} n The number of business days to add.
 * @param {Date} [startDate=new Date()] The date to start from.
 * @returns {Date} The calculated future date.
 */
const _getNBusinessDaysFrom = (n, startDate = new Date()) => {
    const date = new Date(startDate.getTime());
    let addedDays = 0;
    while (addedDays < n) {
        date.setDate(date.getDate() + 1);
        const dayOfWeek = date.getDay(); // Sunday = 0, Saturday = 6
        if (dayOfWeek !== 0 && dayOfWeek !== 6) {
            addedDays++;
        }
    }
    return date;
};
// endregion

// region Public Functions

/**
 * Gets a simple list of all onboarding cases.
 * @returns {Object[]} A cleaned array of onboarding case objects.
 */
export function getOnboardings() {
    requireAdmin_();
    try {
        const allCases = getAllRows_(SHEET_NAMES.CASES);
        // Sanitize dates for all cases
        return allCases.map(c => ({
            ...c,
            intern_starting_date: _sanitizeDate(c.intern_starting_date),
        }));
    } catch (e) {
        /** @type {Error|import('gaxios').GaxiosError} */
        const error = e;
        console.error(`Error in getOnboardings: ${error.message}`);
        return [];
    }
}

/**
 * Fetches and assembles the complete details for a single onboarding case.
 * @param {string} caseId The ID of the case to find.
 * @returns {Object|null} A fully populated object for the onboarding case.
 */
export function getOnboardingDetails(caseId) {
    requireAdmin_();
    try {
        const caseDetails = getRowById_(SHEET_NAMES.CASES, caseId);
        if (!caseDetails) return null;

        caseDetails.intern_starting_date = _sanitizeDate(caseDetails.intern_starting_date);

        // Populate checklist with full task objects
        const taskIds = _safeJsonParse(caseDetails.checklist);
        if (taskIds.length > 0) {
            const allTasks = getAllRows_(SHEET_NAMES.TASKS);
            const populatedTasks = allTasks.filter(task => taskIds.includes(task.id));
            caseDetails.checklist = populatedTasks.map(t => ({ ...t, due_date: _sanitizeDate(t.due_date) }));
        } else {
            caseDetails.checklist = [];
        }

        // Populate assigned devices
        try {
            if (caseDetails.organization_email) {
                const assignedDevices = getAssignedDevicesFromPodio_(caseDetails.organization_email) || [];
                const assignedLogistics = getAssignedLogisticsFromPodio_(caseDetails.organization_email) || [];
                caseDetails.assigned_items = [...assignedDevices, ...assignedLogistics];
            } else {
                caseDetails.assigned_items = [];
            }
        } catch (e) {
            /** @type {Error|import('gaxios').GaxiosError} */
            console.error(`CRITICAL: Failed to fetch data from Podio API for case ${caseId}. Error: ${e.message}. The page will load without inventory data.`);
            caseDetails.assigned_items = [];
        }

        // Populate document checklist with file URLs
        const docChecklist = _safeJsonParse(caseDetails.document_checklist, {});
        for (const docName in docChecklist) {
            const docInfo = docChecklist[docName];
            docInfo.fileUrl = docInfo.fileId ? `https://drive.google.com/file/d/${docInfo.fileId}` : null;
        }
        caseDetails.document_checklist = docChecklist;

        return caseDetails;
    } catch (e) {
        /** @type {Error|import('gaxios').GaxiosError} */
        const error = e;
        console.error(`Error in getOnboardingDetails for caseId ${caseId}: ${error.message}`);
        return null;
    }
}

/**
 * Updates the status of a single task.
 * @param {string} taskId The ID of the task.
 * @param {string} newStatus The new status.
 * @returns {boolean} True on success.
 */
export function updateTaskStatus_(taskId, newStatus) {
    const success = updateCell_(SHEET_NAMES.TASKS, taskId, 'status', newStatus);

    if (success && newStatus === TASK_STATUS.DONE) {
        const taskDetails = getRowById_(SHEET_NAMES.TASKS, taskId);
        if (taskDetails && taskDetails.case_id) {
            checkAndAdvanceOnboardingStatus_(taskDetails.case_id);
        }
    }
    return success;
}

/**
 * Adds a new case after validating and preparing the data.
 * @param {Object} caseData The raw data for the new case.
 * @returns {Object} The full case object that was created.
 */
export function addCase_(caseData) {
    const mandatoryFields = {
        firstName: caseData.firstName,
        lastName: caseData.lastName,
        privateEmail: caseData.privateEmail,
        internStartingDate: caseData.internStartingDate,
        office: caseData.office
    };
    for (const [field, value] of Object.entries(mandatoryFields)) {
        if (!value) throw new Error(`Mandatory field "${field}" is missing.`);
    }

    const firstName = caseData.firstName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const lastName = caseData.lastName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const organizationEmail = `${firstName}.${lastName}@example.org`;

    const documentChecklist = {};
    DOCUMENT_TYPES.PRE_AGREEMENT.forEach(docName => {
        documentChecklist[docName] = { status: DOCUMENT_STATUS.MISSING, fileId: null };
    });

    const newCase = {
        id: `C-${Date.now()}`,
        first_name: caseData.firstName,
        last_name: caseData.lastName,
        full_name: `${caseData.firstName} ${caseData.lastName}`,
        private_email: caseData.privateEmail,
        organization_email: organizationEmail,
        status: ONBOARDING_STATUS.INITIATED,
        intern_starting_date: caseData.internStartingDate,
        supervisor: caseData.supervisor || '',
        checklist: '[]',
        assigned_devices: '[]',
        notes: caseData.notes || '',
        document_checklist: JSON.stringify(documentChecklist),
        office: caseData.office,
    };

    appendRow_(SHEET_NAMES.CASES, newCase);
    return newCase;
}

/**
 * Saves a file to Drive and updates the case's document checklist.
 * @param {string} caseId The ID of the case.
 * @param {string} documentName The type of document being submitted.
 * @param {Object} fileObject A simple object with file data from the client {bytes, mimeType, name}.
 * @returns {string|null} The ID of the newly created file, or null on failure.
 */
export function submitDocumentForReview_(caseId, documentName, fileObject) {
    const targetCase = getRowById_(SHEET_NAMES.CASES, caseId);
    if (!targetCase) throw new Error(`Case with ID "${caseId}" not found.`);

    const checklist = _safeJsonParse(targetCase.document_checklist, {});
    const documentState = checklist[documentName];
    if (!documentState) throw new Error(`"${documentName}" is not a required document for this case.`);
    if ([DOCUMENT_STATUS.SUBMITTED, DOCUMENT_STATUS.APPROVED].includes(documentState.status)) {
        throw new Error(`Cannot submit "${documentName}"; current status is "${documentState.status}".`);
    }

    const fileBlob = Utilities.newBlob(fileObject.bytes, fileObject.mimeType, fileObject.name);
    const newFileId = saveFileToDrive_(caseId, fileBlob);
    if (!newFileId) {
        return null;
    }
    documentState.status = DOCUMENT_STATUS.SUBMITTED;
    documentState.fileId = newFileId;
    const updatedChecklistJson = JSON.stringify(checklist);
    updateCell_(SHEET_NAMES.CASES, caseId, 'document_checklist', updatedChecklistJson);

    return newFileId;
}

/**
 * Adds a new task, creates a calendar event, and sends a notification.
 * @param {string} caseId The ID of the case this task belongs to.
 * @param {Object} taskData The data for the new task.
 */
export function addTask_(caseId, taskData) {
    const mandatoryFields = { title: taskData.title, owner: taskData.owner, dueDate: taskData.dueDate };
    for (const [field, value] of Object.entries(mandatoryFields)) {
        if (!value) throw new Error(`Mandatory field for addTask: "${field}" is missing.`);
    }

    const newTask = {
        id: `T-${Date.now()}`,
        case_id: caseId,
        title: taskData.title,
        owner: taskData.owner,
        due_date: new Date(taskData.dueDate),
        status: TASK_STATUS.PENDING,
    };
    appendRow_(SHEET_NAMES.TASKS, newTask);

    updateCaseField_(caseId, 'checklist', newTask.id);

    const targetCase = getRowById_(SHEET_NAMES.CASES, caseId);
    let recipientGroup = null;
    const GROUP_EMAIL_MAP = Config.GROUP_EMAILS;
    if (taskData.owner === 'IT Admin') {
        recipientGroup = GROUP_EMAIL_MAP.IT_ADMIN;
    } else if (taskData.owner === 'Berlin Admin') {
        recipientGroup = GROUP_EMAIL_MAP.BERLIN_ADMIN;
    } else if (taskData.owner === 'Greek Admin') {
        recipientGroup = GROUP_EMAIL_MAP.GREEK_ADMIN;
    } else {
        recipientGroup = GROUP_EMAIL_MAP.getSupervisorGroup(targetCase.office);
    }

    if (recipientGroup) {
        createCalendarEvent_(recipientGroup, newTask.title, newTask.due_date);

        const placeholders = {
            '{{TASK_TITLE}}': newTask.title,
            '{{CASE_ID}}': caseId,
            '{{TASK_OWNER}}': taskData.owner,
            '{{DUE_DATE}}': newTask.due_date.toLocaleDateString('de-DE'),
        };

        sendEmailFromTemplate_(
            recipientGroup,
            'new-task-notification',
            placeholders
        );

    } else {
        console.warn(`Could not determine recipient group for task owner: "${taskData.owner}"`);
    }
}

/**
 * High-level function to process a new onboarding case from a form submission.
 * @param {Object} caseData The data object from the form.
 * @returns {Object} The created case object.
 */
export function processNewOnboardingCase_(caseData) {
    const newCase = addCase_(caseData);

    // Prepare the data for the email template.
    const placeholders = {
        '{{FULL_NAME}}': newCase.full_name,
        '{{START_DATE}}': new Date(newCase.intern_starting_date).toLocaleDateString('de-DE'),
        '{{OFFICE}}': newCase.office,
        '{{SUPERVISOR}}': newCase.supervisor,
    };

    // Send the welcome email using the "intern_welcome" template.
    sendEmailFromTemplate_(
        newCase.private_email,
        'intern_welcome',
        placeholders
    );

    const taskData = {
        title: 'Set up accounts',
        owner: 'IT Admin',
        dueDate: _getNBusinessDaysFrom(10)
    };

    addTask_(newCase.id, taskData);



    return newCase;
}

/**
 * Updates a field for a specific onboarding case.
 * @param {string} caseId The ID of the case to update.
 * @param {string} fieldName The header name of the field to update.
 * @param {any} newValue The new value to add or update.
 * @returns {boolean} True if the update was successful.
 */
export function updateCaseField_(caseId, fieldName, newValue) {
    const arrayFields = ['checklist', 'assigned_devices'];
    if (arrayFields.includes(fieldName)) {
        const targetCase = getRowById_(SHEET_NAMES.CASES, caseId);
        if (!targetCase) return false;
        const items = _safeJsonParse(targetCase[fieldName]);
        items.push(newValue);
        return updateCell_(SHEET_NAMES.CASES, caseId, fieldName, JSON.stringify(items));
    }
    return updateCell_(SHEET_NAMES.CASES, caseId, fieldName, newValue);
}

/**
 * Updates multiple fields for a case in a single operation.
 * @param {string} caseId The ID of the case.
 * @param {Object[]} updates An array of update objects, e.g., [{fieldName: 'status', newValue: 'Active'}]
 */
export function updateMultipleCaseFields(caseId, updates) {
    requireAdmin_();
    try {
        updates.forEach(update => {
            if (!updateCaseField_(caseId, update.fieldName, update.newValue)) {
                throw new Error(`Field ${update.fieldName} could not be updated!`);
            }
        });
    } catch (e) {
        console.error(`Failed to update multiple fields for case ${caseId}: ${e.message}`);
        throw new Error(`Failed to save changes: ${e.message}`);
    }
}

/**
 * Checks inventory, assigns items, and creates tasks for missing items.
 * @param {string} caseId The ID of the case to process.
 * @returns {Object} An object indicating which tasks were created.
 */
export function checkAndAssignInventory(caseId) {
    requireAdmin_();
    const caseDetails = getRowById_(SHEET_NAMES.CASES, caseId);
    if (!caseDetails) throw new Error(`Case with ID "${caseId}" not found.`);

    const { full_name: internName, office: location, intern_starting_date } = caseDetails;
    const actionsTaken = { itTaskCreated: false, logisticsTaskCreated: false };

    const internEmail = caseDetails.organization_email;

    // Check IT Inventory
    const availableLaptop = getAvailableDeviceFromPodio_('Laptop', location);
    const availablePhone = getAvailableDeviceFromPodio_('Phone', location);

    if (availableLaptop && availablePhone) {
        // Assign in Podio using the unique organization email.
        assignDeviceInPodio_(availableLaptop.id, internEmail);
        assignDeviceInPodio_(availablePhone.id, internEmail);
    } else {
        const missingItems = [];
        if (!availableLaptop) missingItems.push('Laptop');
        if (!availablePhone) missingItems.push('Phone');
        addTask_(caseId, {
            title: `Missing IT equipment for ${internName}: ${missingItems.join(', ')}`,
            owner: 'IT Admin',
            dueDate: intern_starting_date,
        });
        actionsTaken.itTaskCreated = true;
    }

    // Check Logistics Inventory
    const availableKeys = getAvailableLogisticsFromPodio_('Keys', location);
    if (availableKeys) {
        assignLogisticsInPodio_(availableKeys.id, internEmail);
    } else {
        addTask_(caseId, {
            title: `Missing Keys for ${internName}`,
            owner: "Erika Musterfrau", // This should likely be a role/group
            dueDate: intern_starting_date,
        });
        actionsTaken.logisticsTaskCreated = true;
    }
    return actionsTaken;
}

/**
 * Finds a single onboarding case by an exact match on ID or full name.
 * @param {string} searchTerm The ID or full name to search for.
 * @returns {Object|null} The found case object, or null.
 */
export function findCaseByTerm(searchTerm) {
    requireSignedInUser_();
    if (!searchTerm) return null;
    const allCases = getAllRows_(SHEET_NAMES.CASES);
    const lowerCaseTerm = searchTerm.toLowerCase();

    const foundCase = allCases.find(c =>
        (c.id && c.id.toLowerCase() === lowerCaseTerm) ||
        (c.full_name && c.full_name.toLowerCase() === lowerCaseTerm)
    );

    // Interns may only look up their own case. Answer as if nothing was found,
    // so that the lookup cannot be used to probe for other cases.
    if (!foundCase || (!isUserAuthorized_() && !isCaseOwner_(foundCase))) {
        return null;
    }
    foundCase.intern_starting_date = _sanitizeDate(foundCase.intern_starting_date);
    return foundCase;
}

/**
 * High-level coordinator for the document upload process.
 * @param {string} caseId The ID of the case.
 * @param {string} documentName The name of the document being uploaded.
 * @param {Object} fileObject A simple object with file data from the client.
 * @returns {Boolean} True, if successful
 */
export function handleDocumentUpload(caseId, documentName, fileObject) {
    requireSignedInUser_();
    if (!isUserAuthorized_() && !isCaseOwner_(getRowById_(SHEET_NAMES.CASES, caseId))) {
        throw new Error(ACCESS_DENIED_MESSAGE);
    }

    if (fileObject.mimeType !== 'application/pdf') {
        throw new Error("Security check failed: Only PDF files are allowed.");
    }
    const bytes = fileObject.bytes || [];
    if (bytes.length > MAX_UPLOAD_BYTES) {
        throw new Error("Security check failed: File is larger than 10 MB.");
    }
    // The MIME type comes from the browser, so also check the PDF signature.
    if (!PDF_MAGIC_BYTES.every((b, i) => bytes[i] === b)) {
        throw new Error("Security check failed: Only PDF files are allowed.");
    }

    const newFileId = submitDocumentForReview_(caseId, documentName, fileObject);
    if (!newFileId) throw new Error("Document submission failed.");

    const fileUrl = `https://drive.google.com/file/d/${newFileId}`;
    const targetCase = getRowById_(SHEET_NAMES.CASES, caseId);
    const reviewDueDate = _getNBusinessDaysFrom(3);

    let taskOwner = 'Berlin Admin'; // Default owner
    if (documentName === DOCUMENT_TYPES.POST_AGREEMENT[0]) {
        taskOwner = 'Greek Admin'; // Specific owner for this document
    }

    const reviewTask = {
        title: `Review ${documentName} for ${targetCase.full_name}`,
        owner: taskOwner,
        dueDate: reviewDueDate,
        body: `Please review the submitted document here: ${fileUrl}`,
    };

    addTask_(caseId, reviewTask);

    return true;
}

/**
 * Approves or rejects a submitted document and triggers next steps.
 * @param {string} caseId The ID of the case.
 * @param {string} documentName The name of the document.
 * @param {boolean} isApproved True if approving.
 * @param {string} reason A brief reason for the decision.
 * @returns {boolean} True on success.
 */
export function updateDocumentStatus(caseId, documentName, isApproved, reason) {
    requireAdmin_();
    const targetCase = getRowById_(SHEET_NAMES.CASES, caseId);
    if (!targetCase) throw new Error(`Case with ID "${caseId}" not found.`);

    const checklist = _safeJsonParse(targetCase.document_checklist, {});
    const documentState = checklist[documentName];

    if (!documentState || documentState.status !== DOCUMENT_STATUS.SUBMITTED) {
        throw new Error(`Document "${documentName}" is not in a state that can be updated.`);
    }

    const reviewTaskTitle = `Review ${documentName} for ${targetCase.full_name}`;
    const allTasks = getAllRows_(SHEET_NAMES.TASKS);
    const reviewTask = allTasks.find(t =>
        t.title === reviewTaskTitle &&
        t.case_id === caseId &&
        t.status !== TASK_STATUS.DONE
    );
    if (reviewTask) {
        updateTaskStatus_(reviewTask.id, TASK_STATUS.DONE);
    }

    if (isApproved) {
        documentState.status = DOCUMENT_STATUS.APPROVED;

        if (documentName === DOCUMENT_TYPES.POST_AGREEMENT[0]) {
            const payrollEmails = getRoleEmails_(Config.GROUP_EMAILS.PAYROLL);
            const bankDocFileId = checklist['Bank Details']?.fileId;
            const bankDocLink = bankDocFileId ? `https://drive.google.com/file/d/${bankDocFileId}` : 'Bank document not found or not uploaded.';
            const placeholders = {
                '{{FULL_NAME}}': targetCase.full_name,
                '{{START_DATE}}': new Date(targetCase.intern_starting_date).toLocaleDateString('de-DE'),
                '{{PRIVATE_EMAIL}}': targetCase.private_email,
                '{{BANK_DOC}}': bankDocLink,
            };
            payrollEmails.forEach(email => {
                if (bankDocFileId) {
                    setUpAccessToFile_(bankDocFileId, email, 'viewer');
                }
                sendEmailFromTemplate_(email, 'payroll_registration', placeholders);
            });
            updateOnboardingStatus_(targetCase.id, ONBOARDING_STATUS.ARRIVAL_PREP);
        }
    } else {
        documentState.status = DOCUMENT_STATUS.REJECTED;
        documentState.fileId = null;

        const placeholders = {
            '{{DOCUMENT_NAME}}': documentName,
            '{{FULL_NAME}}': targetCase.full_name,
            '{{STATUS}}': documentState.status,
            '{{REASON}}': reason,
        };

        sendEmailFromTemplate_(
            targetCase.private_email,
            'document_rejection',
            placeholders
        );
    }

    const success = updateCell_(SHEET_NAMES.CASES, caseId, 'document_checklist', JSON.stringify(checklist));

    if (success && isApproved && DOCUMENT_TYPES.PRE_AGREEMENT.includes(documentName)) {
        const allApproved = DOCUMENT_TYPES.PRE_AGREEMENT.every(doc => checklist[doc]?.status === DOCUMENT_STATUS.APPROVED);
        if (allApproved) {
            generateAndSendAgreement_({ ...targetCase, document_checklist: checklist });
        }
    }

    return success;
}

/**
 * Marks a specific task as 'Done'.
 * @param {string} taskId The ID of the task to update.
 * @returns {boolean} True on success.
 */
export function markTaskAsDone(taskId) {
    requireAdmin_();
    return updateTaskStatus_(taskId, TASK_STATUS.DONE);
}

// endregion

// region Private Automation Handlers

/**
 * Updates the status for a case and triggers the next set of automations.
 * @public
 * This is the central function for advancing the onboarding workflow.
 * @param {string} caseId The ID of the case to update.
 * @param {string} newStatus The new status from the ONBOARDING_STATUS constants.
 */
export function updateOnboardingStatus_(caseId, newStatus) {
    // 1. Update the status in the database immediately.
    const success = updateCaseField_(caseId, 'status', newStatus);
    if (!success) {
        console.error(`Failed to update status to "${newStatus}" for case ${caseId}. Halting further action.`);
        return;
    }
    console.log(`Status for case ${caseId} updated to "${newStatus}".`);

    // 2. Trigger the next actions based on the new status.
    const caseDetails = getRowById_(SHEET_NAMES.CASES, caseId);
    if (!caseDetails) return;

    // Hydrate the case with its associated tasks for the handlers.
    const allTasks = getAllRows_(SHEET_NAMES.TASKS);
    const taskIds = _safeJsonParse(caseDetails.checklist, []);
    const caseTasks = allTasks.filter(t => taskIds.includes(t.id));

    switch (newStatus) {
        case ONBOARDING_STATUS.ARRIVAL_PREP:
            handleInventoryAndFollowUpTasks_(caseDetails, caseTasks);
            break;
        case ONBOARDING_STATUS.WAITING_ARRIVAL:
            handleWelcomeMeetingTask_(caseDetails, caseTasks);
            break;
        case ONBOARDING_STATUS.IN_TRAINING:
            handleTrainingTask_(caseDetails, caseTasks);
            break;
        case ONBOARDING_STATUS.COMPLETE:
            handleOnboardingCompletion_(caseDetails, caseTasks);
            break;
    }
}

/**
 * Generates and sends the volunteer agreement for a specific case.
 * @private
 * @param {Object} caseDetails The complete case object.
 */
function generateAndSendAgreement_(caseDetails) {
    try {
        console.log(`Generating agreement for ${caseDetails.full_name}...`);
        const placeholders = {
            '{{FULL_NAME}}': caseDetails.full_name,
            '{{START_DATE}}': new Date(caseDetails.intern_starting_date).toLocaleDateString('de-DE'),
            '{{OFFICE}}': caseDetails.office,
            '{{SUPERVISOR}}': caseDetails.supervisor,
            '{{SIGNATURE_DATE}}': new Date().toLocaleDateString('de-DE'),
            '{{ORGANIZATION_NAME}}': 'NGO',
        };

        const agreementPdf = generateDocFromTemplate_(
            'InternshipAgreementTemplate',
            `Volunteer Agreement - ${caseDetails.full_name}`,
            placeholders,
            'application/pdf'
        );
        if (!agreementPdf) throw new Error("PDF generation failed.");

        const deadline = new Date();
        deadline.setDate(deadline.getDate() + 14);
        const emailPlaceholders = {
            '{{FULL_NAME}}': caseDetails.full_name,
            '{{START_DATE}}': new Date(caseDetails.intern_starting_date).toLocaleDateString('de-DE'),
            '{{AGREEMENT_DEADLINE}}': deadline.toLocaleDateString('de-DE'),
        };
        sendEmailFromTemplate_(
            caseDetails.private_email,
            'send-internship-agreement',
            emailPlaceholders,
            { attachments: [agreementPdf] }
        );

        const checklist = caseDetails.document_checklist || {};
        checklist[DOCUMENT_TYPES.POST_AGREEMENT[0]] = { status: DOCUMENT_STATUS.PENDING_SIGNATURE, fileId: null };
        updateCell_(SHEET_NAMES.CASES, caseDetails.id, 'document_checklist', JSON.stringify(checklist));

        console.log(`Agreement sent and checklist updated for ${caseDetails.full_name}.`);
    } catch (e) {
        /** @type {Error|import('gaxios').GaxiosError} */
        const error = e;
        console.error(`Failed to generate or send agreement for case ${caseDetails.id}: ${error.message}`);
    }
}

/**
 * Sends arrival email and creates prep task.
 * @private
 * @param {Object} caseDetails The case object to process.
 */
function handlePreArrivalCommunication_(caseDetails) {
    if (caseDetails.arrival_email_sent) return;

    const today = new Date();
    const arrivalDate = new Date(caseDetails.intern_starting_date);
    const twoWeeksAway = new Date();
    twoWeeksAway.setDate(today.getDate() + 14);

    if (arrivalDate <= twoWeeksAway) {
        console.log(`Triggering pre-arrival tasks for ${caseDetails.full_name}...`);

        const placeholders = {
            '{{FULL_NAME}}': caseDetails.full_name,
            '{{START_DATE}}': arrivalDate.toLocaleDateString('de-DE'),
            '{{SUPERVISOR}}': caseDetails.supervisor,
            '{{OFFICE}}': caseDetails.office,
        };

        sendEmailFromTemplate_(caseDetails.private_email, 'pre-arrival-welcome', placeholders);

        if (caseDetails.supervisor) {
            addTask_(caseDetails.id, {
                title: `Prepare for volunteer arrival: ${caseDetails.full_name}`,
                owner: caseDetails.supervisor,
                dueDate: arrivalDate,
            });
        }
        updateCaseField_(caseDetails.id, 'arrival_email_sent', true);
    }
}

/**
 * Handles inventory checks and creates initial and follow-up tasks.
 * @private
 * @param {Object} caseDetails The case object to process.
 * @param {Object[]} caseTasks The tasks associated with this case.
 */
function handleInventoryAndFollowUpTasks_(caseDetails, caseTasks) {
    const { id: caseId, full_name: internName, office: location, intern_starting_date: arrivalDate, supervisor } = caseDetails;

    if (!caseDetails.inventory_check_done) {
        console.log(`Running initial inventory check for ${internName}...`);

        try {
            // --- ISOLATED PODIO BLOCK ---
            const computer = getAvailableDeviceFromPodio_('Computer', location);
            const phone = getAvailableDeviceFromPodio_('Phone', location);
            const keys = getAvailableLogisticsFromPodio_('Keys', location);

            // If items are not found in Podio, create tasks.
            if (!computer) addTask_(caseId, { title: `Prepare computer for ${internName}`, owner: 'IT Admin', dueDate: arrivalDate });
            if (!phone) addTask_(caseId, { title: `Prepare phone for ${internName}`, owner: 'IT Admin', dueDate: arrivalDate });
            if (!keys && supervisor) addTask_(caseId, { title: `Prepare keys for ${internName}`, owner: supervisor, dueDate: arrivalDate });

        } catch (e) {
            // --- FALLBACK LOGIC ---
            // This block runs if the Podio API calls fail for any reason.
            console.error(`CRITICAL: Podio API call failed during inventory check for case ${caseId}. Error: ${e.message}`);
            console.log(`Proceeding by creating fallback tasks for all required items.`);

            // Create tasks for all standard items as a fallback.
            addTask_(caseId, { title: `Prepare computer for ${internName}`, owner: 'IT Admin', dueDate: arrivalDate });
            addTask_(caseId, { title: `Prepare phone for ${internName}`, owner: 'IT Admin', dueDate: arrivalDate });
            if (supervisor) {
                addTask_(caseId, { title: `Prepare keys for ${internName}`, owner: supervisor, dueDate: arrivalDate });
            }
        }
        updateCaseField_(caseId, 'inventory_check_done', true);
    }

    if (!caseDetails.setup_tasks_created && supervisor) {
        console.log(`Creating IT setup check tasks for ${internName}...`);
        addTask_(caseId, { title: `Check if computer for ${internName} is set up correctly`, owner: supervisor, dueDate: arrivalDate });
        addTask_(caseId, { title: `Check if phone for ${internName} is set up correctly`, owner: supervisor, dueDate: arrivalDate });
        updateCaseField_(caseId, 'setup_tasks_created', true);
    }

    const itPrepTasks = caseTasks.filter(t => t.owner === 'IT Admin');
    itPrepTasks.forEach(itTask => {
        const receiveTaskTitle = `Receive IT items sent for ${internName}`;
        const receiveTaskExists = caseTasks.some(t => t.title === receiveTaskTitle);
        if (itTask.status === TASK_STATUS.DONE && !receiveTaskExists && supervisor) {
            console.log(`Creating "Receive IT" task for ${internName}...`);
            addTask_(caseId, { title: receiveTaskTitle, owner: supervisor, dueDate: arrivalDate });
        }
    });
}

/**
 * Creates the "Conduct Welcome Meeting" task once all prep is done.
 * @private
 * @param {Object} caseDetails The case object to process.
 * @param {Object[]} caseTasks The tasks associated with this case.
 */
function handleWelcomeMeetingTask_(caseDetails, caseTasks) {
    if (caseDetails.welcome_meeting_task_created || !caseDetails.arrival_email_sent) return;

    const prerequisiteTaskTitles = [
        `Prepare for volunteer arrival: ${caseDetails.full_name}`,
        `Prepare computer for ${caseDetails.full_name}`,
        `Prepare phone for ${caseDetails.full_name}`,
        `Prepare keys for ${caseDetails.full_name}`,
        `Receive IT items sent for ${caseDetails.full_name}`,
        `Check if computer for ${caseDetails.full_name} is set up correctly`,
        `Check if phone for ${caseDetails.full_name} is set up correctly`,
    ];

    const prepTasks = caseTasks.filter(t => prerequisiteTaskTitles.includes(t.title));
    const allPrepTasksDone = prepTasks.every(t => t.status === TASK_STATUS.DONE);

    if (allPrepTasksDone) {
        console.log(`All prep tasks for ${caseDetails.full_name} are complete. Creating welcome meeting task...`);
        addTask_(caseDetails.id, {
            title: `Conduct Welcome Meeting for ${caseDetails.full_name}`,
            owner: caseDetails.supervisor,
            dueDate: new Date(caseDetails.intern_starting_date),
        });
        updateCaseField_(caseDetails.id, 'welcome_meeting_task_created', true);
    }
}

/**
 * Creates the professional training task after the welcome meeting is done.
 * @private
 * @param {Object} caseDetails The case object to process.
 * @param {Object[]} caseTasks The tasks associated with this case.
 */
function handleTrainingTask_(caseDetails, caseTasks) {
    if (caseDetails.training_task_created) return;
    const welcomeMeetingTask = caseTasks.find(t => t.title.includes('Conduct Welcome Meeting'));

    if (welcomeMeetingTask && welcomeMeetingTask.status === TASK_STATUS.DONE) {
        console.log(`Welcome meeting for ${caseDetails.full_name} is complete. Creating training task...`);
        const twoWeeksLater = _getNBusinessDaysFrom(10);
        addTask_(caseDetails.id, {
            title: `Conduct professional training for ${caseDetails.full_name}`,
            owner: caseDetails.supervisor,
            dueDate: twoWeeksLater,
        });
        updateCaseField_(caseDetails.id, 'training_task_created', true);
    }
}

/**
 * Marks the onboarding as complete after the training task is done.
 * @private
 * @param {Object} caseDetails The case object to process.
 * @param {Object[]} caseTasks The tasks associated with this case.
 */
function handleOnboardingCompletion_(caseDetails, caseTasks) {
    const trainingTask = caseTasks.find(t => t.title.includes('Conduct professional training'));
    if (trainingTask && trainingTask.status === TASK_STATUS.DONE) {
        console.log(`Completing onboarding for ${caseDetails.full_name}...`);

        const placeholders = {
            '{{FULL_NAME}}': caseDetails.full_name,
            '{{START_DATE}}': new Date(caseDetails.intern_starting_date).toLocaleDateString('de-DE'),
            '{{OFFICE}}': caseDetails.office,
            '{{SUPERVISOR}}': caseDetails.supervisor,
        };

        // Get all email values from the map, filtering out any functions
        const GROUP_EMAIL_MAP = Config.GROUP_EMAILS;
        const stakeholderEmails = Object.values(GROUP_EMAIL_MAP).filter(
            value => typeof value === 'string'
        );

        // Ensure emails are unique before sending
        const uniqueStakeholderEmails = [...new Set(stakeholderEmails)];

        uniqueStakeholderEmails.forEach(email => {
            sendEmailFromTemplate_(email, 'onboarding-complete-notification', placeholders);
        });
    }
}

/**
 * Checks if an onboarding case is ready to be advanced to the next status
 * based on the completion of its prerequisite tasks.
 * @private
 * @param {string} caseId The ID of the case to check.
 */
function checkAndAdvanceOnboardingStatus_(caseId) {
    const caseDetails = getRowById_(SHEET_NAMES.CASES, caseId);
    if (!caseDetails) return;

    // all the tasks for this case needed to check their statuses
    const allTasks = getAllRows_(SHEET_NAMES.TASKS);
    const taskIds = _safeJsonParse(caseDetails.checklist, []);
    const caseTasks = allTasks.filter(t => taskIds.includes(t.id));

    // This switch looks at the CURRENT status and decides if it can advance.
    switch (caseDetails.status) {

        case ONBOARDING_STATUS.ARRIVAL_PREP:
            // Condition: Are all pre-arrival tasks done?
            const prerequisiteTaskTitles = [
                `Prepare for volunteer arrival: ${caseDetails.full_name}`,
                `Prepare computer for ${caseDetails.full_name}`,
                `Prepare phone for ${caseDetails.full_name}`,
                `Prepare keys for ${caseDetails.full_name}`,
                `Receive IT items sent for ${caseDetails.full_name}`,
                `Check if computer for ${caseDetails.full_name} is set up correctly`,
                `Check if phone for ${caseDetails.full_name} is set up correctly`,
            ];
            const prepTasks = caseTasks.filter(t => prerequisiteTaskTitles.includes(t.title));
            const allPrepTasksDone = prepTasks.length > 0 && prepTasks.every(t => t.status === TASK_STATUS.DONE);

            if (allPrepTasksDone) {
                // Action: Advance the status.
                updateOnboardingStatus_(caseId, ONBOARDING_STATUS.WAITING_ARRIVAL);
            }
            break;

        case ONBOARDING_STATUS.WAITING_ARRIVAL:
            // Condition: Is the welcome meeting task done?
            const welcomeMeetingTask = caseTasks.find(t => t.title.includes('Conduct Welcome Meeting'));
            if (welcomeMeetingTask && welcomeMeetingTask.status === TASK_STATUS.DONE) {
                // Action: Advance the status.
                updateOnboardingStatus_(caseId, ONBOARDING_STATUS.IN_TRAINING);
            }
            break;

        case ONBOARDING_STATUS.IN_TRAINING:
            // Condition: Is the training task done?
            const trainingTask = caseTasks.find(t => t.title.includes('Conduct professional training'));
            if (trainingTask && trainingTask.status === TASK_STATUS.DONE) {
                // Action: Advance the status.
                updateOnboardingStatus_(caseId, ONBOARDING_STATUS.COMPLETE);
            }
            break;
    }
}
// endregion

// region Daily Trigger

/**
 * Main function to be run on a daily time-based trigger.
 * Its only job is to handle time-sensitive pre-arrival communications.
 * @private
 */
export function dailyOnboardingCheck_() {
    const allCases = getAllRows_(SHEET_NAMES.CASES);

    // Find cases that are in the "Arrival Prep" stage.
    const prepCases = allCases.filter(c => c.status === ONBOARDING_STATUS.ARRIVAL_PREP);

    for (const caseDetails of prepCases) {
        try {
            // Check if it's time to send the two-week pre-arrival email.
            handlePreArrivalCommunication_(caseDetails);
        } catch (e) {
            /** @type {Error|import('gaxios').GaxiosError} */
            const error = e;
            console.error(`Failed to process daily check for case ${caseDetails.id}: ${error.message}`);
            // Continue to the next case even if one fails.
        }
    }
}
// endregion

// region Guarded Entry Points
// Every function below is reachable through google.script.run, so each one
// checks its caller before it calls the internal function of the same name
// with a trailing underscore. Internal code calls the underscored versions.

/**
 * Updates the status of a single task. Admins only.
 * @param {string} taskId The ID of the task.
 * @param {string} newStatus The new status.
 * @returns {boolean} True on success.
 */
export function updateTaskStatus(taskId, newStatus) {
    requireAdmin_();
    return updateTaskStatus_(taskId, newStatus);
}

/**
 * Adds a new case. Admins only.
 * @param {Object} caseData The raw data for the new case.
 * @returns {Object} The full case object that was created.
 */
export function addCase(caseData) {
    requireAdmin_();
    return addCase_(caseData);
}

/**
 * Saves a file to Drive and updates the case's document checklist. Admins only;
 * interns upload through handleDocumentUpload.
 * @param {string} caseId The ID of the case.
 * @param {string} documentName The type of document being submitted.
 * @param {Object} fileObject A simple object with file data from the client {bytes, mimeType, name}.
 * @returns {string|null} The ID of the newly created file, or null on failure.
 */
export function submitDocumentForReview(caseId, documentName, fileObject) {
    requireAdmin_();
    return submitDocumentForReview_(caseId, documentName, fileObject);
}

/**
 * Adds a new task, creates a calendar event, and sends a notification. Admins only.
 * @param {string} caseId The ID of the case this task belongs to.
 * @param {Object} taskData The data for the new task.
 */
export function addTask(caseId, taskData) {
    requireAdmin_();
    return addTask_(caseId, taskData);
}

/**
 * Processes a new onboarding case. Admins only; the form trigger calls
 * processNewOnboardingCase_ directly.
 * @param {Object} caseData The data object from the form.
 * @returns {Object} The created case object.
 */
export function processNewOnboardingCase(caseData) {
    requireAdmin_();
    return processNewOnboardingCase_(caseData);
}

/**
 * Updates a field for a specific onboarding case. Admins only.
 * @param {string} caseId The ID of the case to update.
 * @param {string} fieldName The header name of the field to update.
 * @param {any} newValue The new value to add or update.
 * @returns {boolean} True if the update was successful.
 */
export function updateCaseField(caseId, fieldName, newValue) {
    requireAdmin_();
    return updateCaseField_(caseId, fieldName, newValue);
}

/**
 * Updates the status for a case and triggers the next automations. Admins only.
 * @param {string} caseId The ID of the case to update.
 * @param {string} newStatus The new status from the ONBOARDING_STATUS constants.
 */
export function updateOnboardingStatus(caseId, newStatus) {
    requireAdmin_();
    return updateOnboardingStatus_(caseId, newStatus);
}

/**
 * Entry point for the daily time-based trigger. Runs only when called by one
 * of this project's triggers, or by an admin.
 * @param {Object} e The event object from the time-based trigger.
 */
export function dailyOnboardingCheck(e) {
    requireTriggerOrAdmin_(e);
    return dailyOnboardingCheck_();
}
// endregion
