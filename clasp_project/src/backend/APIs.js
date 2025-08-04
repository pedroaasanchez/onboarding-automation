/**
 * @file This file contains the API Abstraction Layer.
 * It is responsible for all direct communication with external or
 * Google Workspace APIs (Gmail, Drive, Podio, etc.).
 */

export const ROOT_FOLDER_NAME = 'Onboarding Cases';
const TEMPLATES_FOLDER_NAME = 'templates';

// region Helper Functions
/**
 * Finds a folder within a parent folder, creating it if it doesn't exist.
 * @private
 * @param {GoogleAppsScript.Drive.Folder} parentFolder The parent folder to search within.
 * @param {string} folderName The name of the folder to find or create.
 * @returns {GoogleAppsScript.Drive.Folder} The found or newly created folder.
 * @throws {Error} If the parent folder is invalid.
 */
const _getOrCreateFolder = (parentFolder, folderName) => {
  const folders = parentFolder.getFoldersByName(folderName);
  if (folders.hasNext()) {
    // Note: If multiple folders have the same name, this will use the first one found.
    return folders.next();
  }
  return parentFolder.createFolder(folderName);
};

/**
 * Replaces all placeholder strings in a Google Doc's body.
 * @private
 * @param {GoogleAppsScript.Document.Body} body The body element of the Google Doc.
 * @param {Object<string, string>} placeholders An object mapping placeholders to their values.
 */
const _replacePlaceholdersInDocBody = (body, placeholders) => {
  for (const [key, value] of Object.entries(placeholders)) {
    // Ensure value is a string to avoid errors with non-string types.
    body.replaceText(key, String(value || ''));
  }
};
// endregion

// region Google Workspace APIs

/**
 * Sends an email using the GmailApp service.
 * @param {string} recipient The recipient's email address.
 * @param {string} subject The subject of the email.
 * @param {string} body The body of the email.
 * @param {GoogleAppsScript.Gmail.GmailAdvancedOptions} [options] Optional: Advanced Gmail options.
 */
export function sendEmail_(recipient, subject, body, options) {
  // Simplified: GmailApp handles the options argument being null or undefined.
  GmailApp.sendEmail(recipient, subject, body, options);
}

/**
 * Finds or creates a folder for a specific case and saves a file to it.
 * @param {string} caseId The ID of the case, used as the folder name.
 * @param {GoogleAppsScript.Base.Blob} fileBlob The file blob to save.
 * @returns {string|null} The ID of the newly created file, or null on failure.
 */
export function saveFileToDrive_(caseId, fileBlob) {
  try {
    const rootFolders = DriveApp.getFoldersByName(ROOT_FOLDER_NAME);
    if (!rootFolders.hasNext()) {
      throw new Error(`Root folder "${ROOT_FOLDER_NAME}" not found.`);
    }
    const rootFolder = rootFolders.next();
    const caseFolder = _getOrCreateFolder(rootFolder, caseId);
    const newFile = caseFolder.createFile(fileBlob);
    return newFile.getId();
  } catch (e) {
    /** @type {Error | import('gaxios').GaxiosError} */
    const error = e;
    console.error(`Failed to save file to Drive: ${error.message}`);
    return null;
  }
}

/**
 * Creates an all-day event in a user's calendar.
 * @param {string} ownerEmail The email of the calendar owner.
 * @param {string} title The title of the event.
 * @param {Date} date The date of the event.
 */
export function createCalendarEvent_(ownerEmail, title, date) {
  try {
    const calendar = CalendarApp.getCalendarById(ownerEmail);
    if (!calendar) {
      console.warn(`Could not find calendar for ${ownerEmail}`);
      return;
    }
    calendar.createAllDayEvent(title, date);
  } catch (e) {
    /** @type {Error | import('gaxios').GaxiosError} */
    const error = e;
    console.error(
      `Failed to create calendar event for ${ownerEmail}: ${error.message}`,
    );
  }
}

/**
 * Gets the email addresses of all members in a Google Group.
 * @param {string} groupEmail The email address of the Google Group.
 * @returns {string[]} An array of member email addresses.
 */
export function getRoleEmails_(groupEmail) {
  try {
    const group = GroupsApp.getGroupByEmail(groupEmail);
    return group.getUsers().map(user => user.getEmail());
  } catch (e) {
    /** @type {Error | import('gaxios').GaxiosError} */
    const error = e;
    console.error(
      `Could not find group or members for ${groupEmail}: ${error.message}`,
    );
    return [];
  }
}

/**
 * Sets the access permissions for a specific user on a Google Drive file.
 * This function safely handles adding a user as a viewer, commenter, or editor.
 *
 * @param {string} fileId The ID of the file to share.
 * @param {string} email The email address of the user to grant access to.
 * @param {'viewer' | 'commenter' | 'editor'} role The access level to grant.
 * @returns {boolean} True if the permission was successfully set, false otherwise.
 */
export function setUpAccessToFile_(fileId, email, role) {
  try {
    // Validate that fileId and email are provided to prevent errors.
    if (!fileId || !email) {
      console.error('File ID and email are required to set up access.');
      return false;
    }

    const file = DriveApp.getFileById(fileId);

    // Use a switch statement for clarity and easy expansion of roles.
    switch (role) {
      case 'viewer':
        file.addViewer(email);
        break;
      case 'commenter':
        file.addCommenter(email);
        break;
      case 'editor':
        file.addEditor(email);
        break;
      default:
        // Handle cases where an unsupported role is provided.
        console.warn(`Unsupported role "${role}" provided for file ${fileId}. No action taken.`);
        return false;
    }

    console.log(`Successfully added ${email} as ${role} to file ${fileId}.`);
    return true;

  } catch (e) {
    /** @type {Error|import('gaxios').GaxiosError} */
    const error = e;
    console.error(`Failed to set access for ${email} on file ${fileId}. Reason: ${error.message}`);
    return false;
  }
}


/**
 * Generates a document from a .docx template and returns it as a Blob.
 * @param {string} templateName The name of the template file (e.g., 'AgreementTemplate.docx').
 * @param {string} outputFileName The desired name for the output file (without extension).
 * @param {Object<string, string>} placeholders An object of placeholders to replace.
 * @param {'application/pdf' | 'application/vnd.google-apps.document'} mimeType The desired mime type of the output file.
 * @returns {GoogleAppsScript.Base.Blob|null} The generated file as a blob, or null on failure.
 */
export function generateDocFromTemplate_(
  templateName,
  outputFileName,
  placeholders,
  mimeType,
) {
  try {
    const templateFolders = DriveApp.getFoldersByName(TEMPLATES_FOLDER_NAME);
    if (!templateFolders.hasNext()) {
      throw new Error(`Templates folder "${TEMPLATES_FOLDER_NAME}" not found.`);
    }
    const templateFolder = templateFolders.next();

    const templateFiles = templateFolder.getFilesByName(templateName);
    if (!templateFiles.hasNext()) {
      throw new Error(`Template file "${templateName}" not found.`);
    }
    const templateFile = templateFiles.next();

    // Create a temporary copy to avoid editing the original template.
    const tempFile = templateFile.makeCopy(
      `tmp_${outputFileName}`,
      templateFolder,
    );
    const tempDoc = DocumentApp.openById(tempFile.getId());
    const body = tempDoc.getBody();

    // Replace all placeholders dynamically.
    _replacePlaceholdersInDocBody(body, placeholders);

    tempDoc.saveAndClose();

    // Create the blob and clean up the temporary file.
    const outputBlob = tempFile.getAs(mimeType);
    outputBlob.setName(`${outputFileName}.${outputBlob.getName().split('.').pop()}`); // Set the final name for the blob
    tempFile.setTrashed(true);

    return outputBlob;
  } catch (e) {
    /** @type {Error | import('gaxios').GaxiosError} */
    const error = e;
    console.error(
      `Failed to generate document from template "${templateName}": ${error.message}`,
    );
    return null;
  }
}

/**
 * Finds a Google Doc email template, replaces placeholders, and sends the email.
 * @param {string} recipient The recipient's email address.
 * @param {string} templateName The name of the template file in 'templates/emails'.
 * @param {Object<string, string>} placeholders An object of placeholders to replace.
 * @param {GoogleAppsScript.Gmail.GmailAdvancedOptions} [options] Optional: Advanced options for sendEmail_.
 */
export function sendEmailFromTemplate_(
  recipient,
  templateName,
  placeholders,
  options,
) {
  try {
    const rootTemplateFolders = DriveApp.getFoldersByName(TEMPLATES_FOLDER_NAME);
    if (!rootTemplateFolders.hasNext()) {
      throw new Error(`Root template folder "${TEMPLATES_FOLDER_NAME}" not found.`);
    }
    const emailTemplateFolder = _getOrCreateFolder(
      rootTemplateFolders.next(),
      'emails',
    );

    const templateFiles = emailTemplateFolder.getFilesByName(
      `${templateName}.docx`,
    );
    if (!templateFiles.hasNext()) {
      throw new Error(`Email template "${templateName}.docx" not found.`);
    }
    const templateFile = templateFiles.next();
    const doc = DocumentApp.openById(templateFile.getId());
    const docBody = doc.getBody();

    // Assumes the first line of the doc is the subject and the rest is the body.
    let subject = docBody.getParagraphs()[0].getText();
    let body = docBody.getText().substring(subject.length).trim();

    // Replace all placeholders in both subject and body.
    for (const [key, value] of Object.entries(placeholders)) {
      // Use a global RegExp to replace ALL occurrences of the placeholder.
      const escapedKey = key.replace(/([.*+?^=!:${}()|\[\]\/\\])/g, '\\$1');
      const regex = new RegExp(escapedKey, 'g');
      subject = subject.replace(regex, String(value || ''));
      body = body.replace(regex, String(value || ''));
    }

    sendEmail_(recipient, subject, body, options);
  } catch (e) {
    /** @type {Error | import('gaxios').GaxiosError} */
    const error = e;
    console.error(
      `Failed to send email from template "${templateName}": ${error.message}`,
    );
  }
}

// endregion

// region Podio APIs (Future Implementation)
/**
 * Fetches an available IT device from Podio.
 * @param {string} type
 * @param {string} location
 * @returns {Object|null} A device object or null.
 */
export function getAvailableDeviceFromPodio_(type, location) {
  // TODO: Implement UrlFetchApp call to Podio API.
  console.log(`Checking Podio for available ${type} at ${location}`);
  return null; // Default return
}

/**
 * Assigns an IT device to an intern in Podio.
 * @param {string} deviceId
 * @param {string} internName
 */
export function assignDeviceInPodio_(deviceId, internName) {
  // TODO: Implement UrlFetchApp call to Podio API.
  console.log(`Assigned IT device ${deviceId} to ${internName} in Podio.`);
  return true;
}

/**
 * fetches a user's assigend device list from Podio
 * @param {string} internName 
 * @returns {Object[]} a list of devices from Podio, which belong to the user 
 */
export function getAssignedDevicesFromPodio_(internName) {
  // TODO: Implement UrlFetchApp call to Podio API.  
  console.log(`Found IT device ${itemId} assigend to ${internName} in Podio.`);
  return null;
}

/**
 * Fetches an available logistics item (e.g., Keys) from Podio.
 * @param {string} type
 * @param {string} location
 */
export function getAvailableLogisticsFromPodio_(type, location) {
  // TODO: Implement UrlFetchApp call to Podio API.
  console.log(`Checking Podio for available ${type} at ${location}`);
  return null;
}

/**
 * Assigns a logistics item to an intern in Podio.
 * @param {string} itemId
 * @param {string} internName
 */
export function assignLogisticsInPodio_(itemId, internName) {
  // TODO: Implement UrlFetchApp call to Podio API.
  console.log(`Assigned logistics item ${itemId} to ${internName} in Podio.`);
  return true;
}

/**
 * fetches a user's assigend device list from Podio
 * @param {string} internName 
 * @returns {Object[]} a list of devices from Podio, which belong to the user 
 */
export function getAssignedLogisticsFromPodio_(internName) {
  // TODO: Implement UrlFetchApp call to Podio API.  
  console.log(`Found Logistic item ${itemId} assigend to ${internName} in Podio.`);
  return null;
}
// endregion