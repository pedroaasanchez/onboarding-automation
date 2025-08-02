/**
 * @file This file contains the Control/Service Layer.
 * It is responsible for all business logic and acts as the main API
 * for the frontend (WebApp.gs) or triggers (Code.gs).
 */

// Documents the intern must upload BEFORE the agreement is generated.
const PRE_AGREEMENT_DOCUMENTS = ["Bank Details", "Learning Agreement"];

// Documents that are handled after the initial set is complete.
const POST_AGREEMENT_DOCUMENTS = ["Signed Volunteer Agreement"];

const TEST_EMAIL = "pedroaasanchez@gmail.com";

/**
 * [PUBLIC] Gets a simple list of all onboarding cases.
 * @returns {Array<Object>} A cleaned array of onboarding case objects.
 */
export function getOnboardings() {
    try {
        const allCases = getAllRows_('OnboardingCases');

        const sanitizedCases = allCases.map(caseObject => {
            if (caseObject.intern_starting_date instanceof Date) {
                caseObject.intern_starting_date = caseObject.intern_starting_date.toISOString();
            }
            return caseObject;
        });

        return sanitizedCases;

    } catch (e) {
        console.error(`Error in getOnboardings: ${e.message}`);
        return [];
    }
}

/**
 * [PUBLIC] Fetches and assembles the complete details for a single onboarding case.
 * @param {String} caseId The ID of the case to find.
 * @returns {Object|null} A fully populated object for the onboarding case.
 */
export function getOnboardingDetails(caseId) {
    try {
        const caseDetails = getRowById_('OnboardingCases', caseId);
        console.log(`Retrieved following data for case ID ${caseId}: ${JSON.stringify(caseDetails)}`);
        if (!caseDetails) return null;

        // Removes Date Object from starting date
        if (caseDetails.intern_starting_date instanceof Date) {
            caseDetails.intern_starting_date = caseDetails.intern_starting_date.toISOString();
        }

        // Populate the checklist with full task objects.
        if (caseDetails.checklist && caseDetails.checklist.length > 2) {
            const taskIds = JSON.parse(caseDetails.checklist);
            const allTasks = getAllRows_('Tasks');

            let populatedTasks = allTasks.filter(task => taskIds.includes(task.id));

            populatedTasks = populatedTasks.map(task => {
                if (task.due_date instanceof Date) {
                    task.due_date = task.due_date.toISOString();
                }
                return task;
            });
            caseDetails.checklist = populatedTasks;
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

        // Parses the checklist object and builds URLs from file IDs.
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

        console.log(`returning case object: ${JSON.stringify(caseDetails)}`);
        return caseDetails;
    } catch (e) {
        console.error(`Error in getOnboardingDetails for caseId ${caseId}: ${e.message}`);
        return null;
    }
}

/**
 * [PUBLIC] Fetches inventory. This is the place to decide whether to use a local sheet or an external API.
 * @returns {Array<Object>} An array of inventory items.
 */
export function getPodioInventory() {
    // For now, it gets data from the local sheet. In the future, you can swap this
    // line with a call to your `APIs.gs` file without changing any other code.
    return getAllRows_('IT_Inventory_Example');
}

/**
 * [PUBLIC] Updates the status of a task.
 */
export function updateTaskStatus(taskId, newStatus) {
    return updateCell_('Tasks', taskId, 'status', newStatus);
}

/**
 * [PUBLIC] Adds a new case after validating and preparing the data.
 * @returns {Object} The full case object that was created.
 */
export function addCase(caseData) {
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

    const documentChecklist = {};
    PRE_AGREEMENT_DOCUMENTS.forEach(docName => {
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
        document_checklist: JSON.stringify(documentChecklist),
        office: caseData.office
    };

    appendRow_('OnboardingCases', newCase);
    return newCase;
}

/**
 * [PUBLIC] Saves a file to Drive and updates the case checklist.
 * @param {string} caseId The ID of the case.
 * @param {string} documentName The type of document being submitted.
 * @param {Object} fileObject A simple object with file data from the client.
 * @returns {string} The ID of the newly created file.
 */
export function submitDocumentForReview(caseId, documentName, fileObject) {
    const targetCase = getRowById_('OnboardingCases', caseId);
    if (!targetCase) throw new Error(`Case with ID "${caseId}" not found.`);

    const checklist = JSON.parse(targetCase.document_checklist || '{}');
    const documentState = checklist[documentName];
    if (!documentState) throw new Error(`"${documentName}" is not a required document.`);
    if (['submitted_for_review', 'approved'].includes(documentState.status)) {
        throw new Error(`Cannot submit "${documentName}"; status is "${documentState.status}".`);
    }

    // 1. Save the file to Drive and get its ID.
    const fileBlob = Utilities.newBlob(fileObject.bytes, fileObject.mimeType, fileObject.name);
    const newFileId = saveFileToDrive_(caseId, fileBlob);
    if (!newFileId) throw new Error("Failed to save file to Drive.");

    // 2. Prepare and write the updated checklist to the database.
    documentState.status = 'submitted_for_review';
    documentState.fileId = newFileId;
    const updatedChecklistJson = JSON.stringify(checklist);
    updateCell_('OnboardingCases', caseId, 'document_checklist', updatedChecklistJson);

    return newFileId; // Return the new ID for use in other functions.
}

// A simple map to look up user emails. In a real app, this might come from another sheet or the Directory API.
export const OWNER_EMAIL_MAP = {
    'Max Mustermann': 'max.mustermann@example.com',
    'Erika Musterfrau': 'erika.musterfrau@example.com',
    'IT Admin': 'it.admin@example.com'
};

/**
 * [PUBLIC] Adds a new task, creates a calendar event, and sends a notification.
 * This function is now the central point for all task-based notifications.
 */
export function addTask(caseId, taskData) {
    // 1. Validate mandatory fields.
    const mandatoryFields = { title: taskData.title, owner: taskData.owner, dueDate: taskData.dueDate };
    for (const [field, value] of Object.entries(mandatoryFields)) {
        if (!value) throw new Error(`Mandatory field "${field}" is missing.`);
    }

    // 2. Prepare the task object and save it to the database.
    const newTask = {
        id: `T-${Date.now()}`,
        case_id: caseId,
        title: taskData.title,
        owner: taskData.owner,
        due_date: new Date(taskData.dueDate),
        status: 'Pending'
    };
    appendRow_('Tasks', newTask);

    // Update the 'checklist' field in the 'OnboardingCases' sheet with the new task's ID.
    this.updateCaseField(caseId, 'checklist', newTask.id);

    // 3. Trigger API calls for notification.
    //TODO replace with role based email:
    // const ownerEmail = getRoleEmails_(taskData.owner)[0] || OWNER_EMAIL_MAP[taskData.owner];
    const ownerEmail = TEST_EMAIL;
    if (ownerEmail) {
        createCalendarEvent_(ownerEmail, newTask.title, newTask.due_date);

        const subject = `New Task Assigned: ${newTask.title}`;
        const body = `Hello,\n\nA new task has been assigned to you:\n\nTask: ${newTask.title}\nDue Date: ${newTask.due_date.toLocaleDateString('de-DE')}\n\n${taskData.body || ''}`;
        sendEmail_(ownerEmail, subject, body, null);
    }

    return newTask;
}

/**
* [PUBLIC] High-level function to process a new onboarding case from a form.
* This is the main entry point for the process.
*/
export function processNewOnboardingCase(caseData) {
    // First, call the existing addCase logic to create the case object.
    const newCase = addCase(caseData);

    const subject = `Welcome Aboard, ${newCase.first_name}!`;
    const body = `Hi ${newCase.first_name},\n\nWelcome to the team! We're excited for you to start on ${newCase.intern_starting_date}.`;

    sendEmail_(newCase.private_email, subject, body, null);

    return newCase;
}

/**
 * [PUBLIC] Checks the inventory for all items.
 * This is the designated function to later be switched to a Podio API call.
 * @returns {Array<Object>} A list of all inventory items.
 */
export function checkInventory() {
    return getAllRows_('IT_Inventory_Example');
}

/**
 * [PUBLIC] Updates a field for a specific onboarding case.
 * Intelligently replaces string values or appends to array values.
 * @param {string} caseId The ID of the case to update.
 * @param {string} fieldName The header name of the field to update (e.g., 'assigned_devices').
 * @param {any} newValue The new value to add or update.
 * @returns {boolean} True if the update was successful.
 */
export function updateCaseField(caseId, fieldName, newValue) {
    const arrayFields = ['checklist', 'assigned_devices']; // Note: 'uploaded_documents' is handled by addDocument

    if (arrayFields.includes(fieldName)) {
        // APPEND LOGIC for array-type fields
        const targetCase = getRowById_('OnboardingCases', caseId);
        if (!targetCase) return false;

        let items = [];
        const existingData = targetCase[fieldName];
        if (existingData && existingData.length > 2) {
            items = JSON.parse(existingData);
        }
        items.push(newValue);
        const updatedJson = JSON.stringify(items);
        return updateCell_('OnboardingCases', caseId, fieldName, updatedJson);
    } else {
        // REPLACE LOGIC for all other field types
        return updateCell_('OnboardingCases', caseId, fieldName, newValue);
    }
}

/**
 * [PUBLIC] Updates multiple fields for a case in a single operation.
 * @param {string} caseId The ID of the case.
 * @param {Array<Object>} updates An array of update objects, e.g., [{fieldName: 'status', newValue: 'Active'}]
 */
export function updateMultipleCaseFields(caseId, updates) {
    try {
        updates.forEach(update => {
            let success = updateCaseField(caseId, update.fieldName, update.newValue);
            if (!success) {
                throw new Error(`Field ${update.fieldName} could not be updated!`);
            }
        });
    } catch (e) {
        console.error(`Failed to update multiple fields for case ${caseId}: ${e.message}`);
        throw new Error(`Failed to save changes: ${e.message}`);
    }
}

/**
 * [PUBLIC] Checks inventory, assigns items, and creates tasks for missing items.
 */
export function checkAndAssignInventory(caseId) {
    const caseDetails = getRowById_('OnboardingCases', caseId);
    if (!caseDetails) {
        throw new Error(`Case with ID "${caseId}" not found.`);
    }

    const internName = caseDetails.full_name;
    const location = caseDetails.location;
    const actionsTaken = { itTaskCreated: false, logisticsTaskCreated: false };

    // --- 1. Check IT Inventory ---
    const availableLaptop = getAvailableDeviceFromPodio_('Laptop', location);
    const availablePhone = getAvailableDeviceFromPodio_('Phone', location);

    if (availableLaptop && availablePhone) {
        assignDeviceInPodio_(availableLaptop.id, internName);
        assignDeviceInPodio_(availablePhone.id, internName);
        this.updateCaseField(caseId, 'assigned_devices', availableLaptop.id);
        this.updateCaseField(caseId, 'assigned_devices', availablePhone.id);
    } else {
        const missingItems = [];
        if (!availableLaptop) missingItems.push('Laptop');
        if (!availablePhone) missingItems.push('Phone');
        this.addTask(caseId, {
            title: `Missing IT equipment for ${internName}: ${missingItems.join(', ')}`,
            owner: 'IT Admin',
            dueDate: caseDetails.intern_starting_date,
        });
        actionsTaken.itTaskCreated = true;
    }

    // --- 2. Check Logistics Inventory ---
    const availableKeys = getAvailableLogisticsFromPodio_('Keys', location);

    if (availableKeys) {
        assignLogisticsInPodio_(availableKeys.id, internName);
    } else {
        this.addTask(caseId, {
            title: `Missing Keys for ${internName}`,
            owner: "Erika Musterfrau",
            dueDate: caseDetails.intern_starting_date
        });
        actionsTaken.logisticsTaskCreated = true;
    }
    return actionsTaken;
}

/**
 * [PUBLIC] Finds a single onboarding case by an exact match on ID or full name.
 * @param {string} searchTerm The ID or full name to search for.
 * @returns {Object|null} The found case object, or null.
 */
export function findCaseByTerm(searchTerm) {
    if (!searchTerm) return null;
    const allCases = getAllRows_('OnboardingCases');
    const lowerCaseTerm = searchTerm.toLowerCase();

    // This logic now checks for an exact match on both ID and full_name.
    const foundCase = allCases.find(c =>
        c.id.toLowerCase() === lowerCaseTerm ||
        c.full_name.toLowerCase() === lowerCaseTerm
    );

    // Sanitize the date object before returning.
    if (foundCase && foundCase.intern_starting_date instanceof Date) {
        foundCase.intern_starting_date = foundCase.intern_starting_date.toISOString();
    }

    return foundCase || null;
}

/**
 * [PRIVATE] Calculates a date N business days from now.
 * @param {number} n The number of business days to add.
 * @returns {Date} The calculated future date.
 */
export function getNBusinessDaysFromNow_(n) {
    const date = new Date();
    let addedDays = 0;
    while (addedDays < n) {
        date.setDate(date.getDate() + 1);
        const dayOfWeek = date.getDay(); // Sunday = 0, Saturday = 6
        if (dayOfWeek !== 0 && dayOfWeek !== 6) {
            addedDays++;
        }
    }
    return date;
}

/**
 * [PUBLIC] High-level coordinator for the document upload process.
 * This is the function your frontend should call.
 * @returns {Object} The new task object created for the admin review.
 */
export function handleDocumentUpload(caseId, documentName, fileObject) {
    // 1. Security Check: only allow pdfs.
    if (fileObject.mimeType !== 'application/pdf') {
        throw new Error("Security check failed: Only PDF files are allowed.");
    }
    // 2. Save the file and update the database record.
    const newFileId = this.submitDocumentForReview(caseId, documentName, fileObject);
    const fileUrl = `https://drive.google.com/file/d/${newFileId}`;

    // 3. Create a review task for the admin.
    const targetCase = getRowById_('OnboardingCases', caseId);
    const reviewDueDate = getNBusinessDaysFromNow_(3);
    let taskOwner = 'Berlin Admin'; // Or a Google Group email like 'berlin-admins@example.com'

    if (documentName === 'Signed Volunteer Agreement') {
        taskOwner = 'Greek Admin'; // Or a group email like 'greek-admins@example.com'
    }

    const reviewTask = {
        title: `Review ${documentName} for ${targetCase.full_name}`,
        owner: taskOwner,
        dueDate: reviewDueDate,
        body: `Please review the submitted document here: ${fileUrl}`
    };

    return this.addTask(caseId, reviewTask);
}

/**
 * [PUBLIC] Approves or rejects a submitted document.
 * @param {string} caseId The ID of the case.
 * @param {string} documentName The name of the document to update.
 * @param {boolean} isApproved True if approving, false if rejecting.
 * @param {string} reason A brief reason for the decision (e.g., "Approved by Admin" or a rejection explanation).
 * @returns {boolean} True on success.
 */
export function updateDocumentStatus(caseId, documentName, isApproved, reason) {
    const targetCase = getRowById_('OnboardingCases', caseId);
    if (!targetCase) throw new Error(`Case with ID "${caseId}" not found.`);

    const checklist = JSON.parse(targetCase.document_checklist || '{}');
    const documentState = checklist[documentName];

    if (!documentState || documentState.status !== 'submitted_for_review') {
        throw new Error(`Document "${documentName}" is not in a state that can be updated.`);
    }

    // --- Conditional Logic ---
    if (isApproved) {
        documentState.status = 'approved';

        // Find and complete the associated review task.
        const reviewTaskTitle = `Review ${documentName} for ${targetCase.full_name}`;
        const allTasks = getAllRows_('Tasks');
        const reviewTask = allTasks.find(t => t.title === reviewTaskTitle);
        if (reviewTask) {
            updateCell_('Tasks', reviewTask.id, 'status', 'Done');
        }

        if (documentName === 'Signed Volunteer Agreement') {
            const lohnburoEmails = [TEST_EMAIL];
            //TODO replace with actual group:
            //const lohnburoEmails = getRoleEmails_('lohnburo@example.com');

            // 1. Prepare the placeholder data from the case object.
            const placeholders = {
                '{{FULL_NAME}}': targetCase.full_name,
                '{{START_DATE}}': new Date(targetCase.intern_starting_date).toLocaleDateString('de-DE'),
                '{{IBAN}}': targetCase.iban,
                '{{PRIVATE_EMAIL}}': targetCase.private_email
            };

            // 2. Loop through the recipients and call the template sender.
            lohnburoEmails.forEach(email => {
                sendEmailFromTemplate_(email, 'New_Intern_Registration', placeholders, null);
            });

            this.updateCaseField(targetCase.id, 'status', 'Arrival Prep');
        }
    } else { // If rejecting
        documentState.status = 'rejected';
        documentState.fileId = null; // Clear the invalid file ID.

        // Notify the intern about the rejection.
        const subject = `Action Required: Your Document Submission`;
        const body = `Hi ${targetCase.first_name},\n\nYour submitted document "${documentName}" has been reviewed.\n\nStatus: Rejected\nReason: ${reason}\n\nPlease upload a corrected version.`;
        sendEmail_(targetCase.private_email, subject, body, null);
    }

    // Save the updated checklist back to the sheet.
    const updatedChecklistJson = JSON.stringify(checklist);
    const success = updateCell_('OnboardingCases', caseId, 'document_checklist', updatedChecklistJson);

    if (success && isApproved && documentName != 'Signed Volunteer Agreement') {
        const allApproved = PRE_AGREEMENT_DOCUMENTS.every(doc => checklist[doc]?.status === 'approved');

        if (allApproved) {
            // We combine the original case data with our updated in-memory checklist.
            const updatedCaseForAgreement = { ...targetCase, document_checklist: checklist };
            this.generateAndSendAgreement_(updatedCaseForAgreement);
        }
    }

    return success;
}

/**
 * [PRIVATE] Generates and sends the volunteer agreement for a specific case.
 * @param {Object} caseDetails The complete case object.
 */
export function generateAndSendAgreement_(caseDetails) {
    try {
        console.log(`Generating agreement for ${caseDetails.full_name}...`);

        // 1. Call the API to create the PDF from a template.
        const agreementPdf = generateAgreementFromTemplate_(caseDetails);

        // 2. Prepare the email content.
        const subject = `Your Volunteer Agreement for Equal Rights`;
        const body = `Hi ${caseDetails.first_name},\n\nPlease find your volunteer agreement attached. Review it carefully and follow the instructions to sign it digitally.\n\nWe look forward to having you on the team!`;

        // 3. Call the API to send the email with the PDF attachment.
        sendEmail_(caseDetails.private_email, subject, body, { attachments: [agreementPdf] });

        console.log(`Agreement sent successfully to ${caseDetails.full_name}.`);

        //After sending, update the checklist to require the signed version.
        const checklist = caseDetails.document_checklist || '{}';
        checklist[POST_AGREEMENT_DOCUMENTS[0]] = { status: 'pending_signature', fileId: null };
        const updatedChecklistJson = JSON.stringify(checklist);

        // Save the updated checklist back to the sheet.
        updateCell_('OnboardingCases', caseDetails.id, 'document_checklist', updatedChecklistJson);

        console.log(`Agreement sent and checklist updated for ${caseDetails.full_name}.`);

    } catch (e) {
        console.error(`Failed to generate or send agreement for case ${caseDetails.id}: ${e.message}`);
    }
}

/**
 * [PUBLIC] Marks a specific task as 'Done'.
 * @param {string} taskId The ID of the task to update.
 * @returns {boolean} True on success.
 */
export function markTaskAsDone(taskId) {
    const success = this.updateTaskStatus(taskId, 'Done');
    if (success){
        //processTaskCompletionLogic_(taskId);
    }
    return success;
}

/**
 * [PUBLIC] Main function to be run on a daily time-based trigger.
 */
export function dailyOnboardingCheck() {
    const activeCases = getAllRows_('OnboardingCases').filter(c => c.status !== 'Completed');

    for (const caseDetails of activeCases) {
        switch (caseDetails.status) {
            // ... (other cases)
            case 'Arrival Prep':
                // NEW: Call the handler for pre-arrival tasks
                handlePreArrivalCommunication_.call(this, caseDetails);
                handleInventoryAndFollowUpTasks_.call(this, caseDetails);
                handleWelcomeMeetingTask_.call(this, caseDetails);
                break;
            case 'Waiting for Arrival':
                handleTrainingTask_.call(this, caseDetails);
                break;
            case 'In Training':
                handleOnboardingCompletion_.call(this, caseDetails);
                break;
            // ... (other cases)
        }
    }
}


/**
 * [PRIVATE] Sends arrival email and creates prep task 2 weeks before start date.
 * @param {Object} caseDetails The case object to process.
 */
export function handlePreArrivalCommunication_(caseDetails) {
    // Exit if this action has already been performed
    if (caseDetails.arrival_email_sent) return;

    const today = new Date();
    const arrivalDate = new Date(caseDetails.intern_starting_date);
    const twoWeeksAway = new Date();
    twoWeeksAway.setDate(today.getDate() + 14);

    // Check if the arrival date is within the next 14 days
    if (arrivalDate <= twoWeeksAway) {
        console.log(`Triggering pre-arrival tasks for ${caseDetails.full_name}...`);

        // 1. Send the templated email to the intern
        const templateName = `Arrival_${caseDetails.office}`;
        const placeholders = {
            '{{FULL_NAME}}': caseDetails.full_name,
            '{{START_DATE}}': arrivalDate.toLocaleDateString('de-DE')
        };
        sendEmailFromTemplate_(caseDetails.private_email, templateName, placeholders, null);

        // 2. Create a task for the supervisor (acting as coordinator)
        if (caseDetails.supervisor) { // Check if a supervisor is assigned
            this.addTask(caseDetails.id, {
                title: `Prepare for volunteer arrival: ${caseDetails.full_name}`,
                owner: caseDetails.supervisor, // Use the supervisor's name
                dueDate: arrivalDate
            });
        }

        // 3. Update the case status to prevent this from running again
        updateCell_('OnboardingCases', caseDetails.id, 'arrival_email_sent', true);
    }
}

/**
 * [PRIVATE] Handles inventory checks and creates initial and follow-up tasks.
 * @param {Object} caseDetails The case object to process.
 */
function handleInventoryAndFollowUpTasks_(caseDetails) {
    const { id: caseId, full_name: internName, office: location, intern_starting_date: arrivalDate, checklist: taskIds, supervisor: supervisor } = caseDetails;

    const allTasks = getAllRows_('Tasks');
    const caseTasks = allTasks.filter(t => taskIds.includes(t.id));

    // --- Initial Inventory Check (Runs Once) ---
    if (!caseDetails.inventory_check_done) {
        console.log(`Running initial inventory check for ${internName}...`);

        const computer = getAvailableDeviceFromPodio_('Computer', location);
        const phone = getAvailableDeviceFromPodio_('Phone', location);
        const keys = getAvailableLogisticsFromPodio_('Keys', location);

        if (!computer) {
            this.addTask(caseId, { title: `Prepare computer for ${internName}`, owner: 'IT Admin', dueDate: arrivalDate });
        }
        if (!phone) {
            this.addTask(caseId, { title: `Prepare phone for ${internName}`, owner: 'IT Admin', dueDate: arrivalDate });
        }
        if (!keys && supervisor) {
            this.addTask(caseId, { title: `Prepare keys for ${internName}`, owner: supervisor, dueDate: arrivalDate });
        }

        updateCell_('OnboardingCases', caseId, 'inventory_check_done', true);
    }

    // --- Create "Check Setup" Tasks (Runs Once) ---
    if (!caseDetails.setup_tasks_created && supervisor) {
        console.log(`Creating IT setup check tasks for ${internName}...`);

        this.addTask(caseId, { title: `Check if computer for ${internName} is set up correctly`, owner: supervisor, dueDate: arrivalDate });
        this.addTask(caseId, { title: `Check if phone for ${internName} is set up correctly`, owner: supervisor, dueDate: arrivalDate });

        updateCell_('OnboardingCases', caseId, 'setup_tasks_created', true);
    }

    // --- Create Follow-up "Receive Items" Task (Runs Continuously) ---
    const itPrepTasks = caseTasks.filter(t => t.owner === 'IT Admin');

    itPrepTasks.forEach(itTask => {
        const receiveTaskTitle = `Receive IT items sent for ${internName}`;
        const receiveTaskExists = caseTasks.some(t => t.title === receiveTaskTitle);

        if (itTask.status === 'Done' && !receiveTaskExists && supervisor) {
            console.log(`Creating "Receive IT" task for ${internName}...`);
            this.addTask(caseId, { title: receiveTaskTitle, owner: supervisor, dueDate: arrivalDate });
        }
    });
}

/**
 * [PRIVATE] Creates the "Conduct Welcome Meeting" task once all prep is done.
 * @param {Object} caseDetails The case object to process.
 */
function handleWelcomeMeetingTask_(caseDetails) {
    // Exit if this action has already been performed or isn't ready
    if (caseDetails.welcome_meeting_task_created || !caseDetails.arrival_email_sent) {
        return;
    }

    // 1. Define the titles of all tasks that must be completed before this step
    const prerequisiteTaskTitles = [
        `Prepare for volunteer arrival: ${caseDetails.full_name}`,
        `Prepare computer for ${caseDetails.full_name}`,
        `Prepare phone for ${caseDetails.full_name}`,
        `Prepare keys for ${caseDetails.full_name}`,
        `Receive IT items sent for ${caseDetails.full_name}`,
        `Check if computer for ${caseDetails.full_name} is set up correctly`,
        `Check if phone for ${caseDetails.full_name} is set up correctly`,
    ];

    // 2. Get all tasks for this case
    const allTasks = getAllRows_('Tasks');
    const caseTasks = allTasks.filter(t => caseDetails.checklist.includes(t.id));

    // 3. Find the tasks that match our prerequisite titles
    const prepTasks = caseTasks.filter(t => prerequisiteTaskTitles.includes(t.title));

    // 4. Check if all prerequisite tasks are marked as "Done"
    // Note: This assumes that if a prep task was not created (e.g., computer was available),
    // it won't be in the checklist and thus won't be required.
    const allPrepTasksDone = prepTasks.every(t => t.status === 'Done');

    if (allPrepTasksDone) {
        console.log(`All prep tasks for ${caseDetails.full_name} are complete. Creating welcome meeting task...`);

        // 5. Create the "Conduct Welcome Meeting" task
        this.addTask(caseDetails.id, {
            title: `Conduct Welcome Meeting for ${caseDetails.full_name}`,
            owner: caseDetails.supervisor, // The coordinator/supervisor
            dueDate: new Date(caseDetails.intern_starting_date)
        });

        // 6. Update the case status to prevent this from running again
        this.updateCaseField(caseDetails.id, 'welcome_meeting_task_created', true);
        this.updateCaseField(caseDetails.id, 'status', 'Waiting for Arrival');
    }
}

/**
 * [PRIVATE] Creates the professional training task after the welcome meeting is done.
 */
function handleTrainingTask_(caseDetails) {
  // Exit if the training task has already been created.
  if (caseDetails.training_task_created) return;

  const allTasks = getAllRows_('Tasks');
  const caseTasks = allTasks.filter(t => caseDetails.checklist.includes(t.id));
  const welcomeMeetingTask = caseTasks.find(t => t.title.includes('Conduct Welcome Meeting'));

  // Check if the welcome meeting task exists and is marked as "Done".
  if (welcomeMeetingTask && welcomeMeetingTask.status === 'Done') {
    console.log(`Welcome meeting for ${caseDetails.full_name} is complete. Creating training task...`);
    
    // Calculate the due date 2 weeks from now.
    const twoWeeksLater = new Date();
    twoWeeksLater.setDate(new Date().getDate() + 14);

    // Create the professional training task.
    this.addTask(caseDetails.id, {
      title: `Conduct professional training for ${caseDetails.full_name}`,
      owner: caseDetails.supervisor,
      dueDate: twoWeeksLater
    });

    // Update the case status and flags.
    updateCell_('OnboardingCases', caseDetails.id, 'status', 'In Training');
    updateCell_('OnboardingCases', caseDetails.id, 'training_task_created', true);
  }
}

/**
 * [PRIVATE] Marks the onboarding as complete after the training task is done.
 */
function handleOnboardingCompletion_(caseDetails) {
  const allTasks = getAllRows_('Tasks');
  const trainingTask = allTasks.find(t => 
    caseDetails.checklist.includes(t.id) && t.title.includes('Conduct professional training')
  );

  // Check if the training task exists and is marked as "Done".
  if (trainingTask && trainingTask.status === 'Done') {
    console.log(`Completing onboarding for ${caseDetails.full_name}...`);
    
    // 1. Update the case status to "Completed".
    updateCell_('OnboardingCases', caseDetails.id, 'status', 'Completed');

    // 2. Send the final notification email to all stakeholders.
    //TODO replace with actual stakeholder emails from google groups
    //const stakeholderEmails = [
    //  ...getRoleEmails_('berlin-admins@example.com'),
    //  ...getRoleEmails_('it-admins@example.com'),
    //  OWNER_EMAIL_MAP[caseDetails.supervisor] // Assuming supervisor is in the map
    //].filter(Boolean); // Remove any null/undefined emails

    const stakeholderEmails = [TEST_EMAIL];

    const subject = `Onboarding Concluded: ${caseDetails.full_name}`;
    const body = `This is an automated notification to inform you that the onboarding process for ${caseDetails.full_name} has been successfully completed.`;
    
    stakeholderEmails.forEach(email => sendEmail_(email, subject, body));
  }
}