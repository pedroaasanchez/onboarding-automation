/**
 * @file This file contains the API Abstraction Layer.
 * It is responsible for all direct communication with external or
 * Google Workspace APIs (Gmail, Drive, Podio, etc.).
 */

export const ROOT_FOLDER_NAME = 'Onboarding Cases';

/**
 * [PRIVATE] Sends an email using the GmailApp service.
 * @param {string} recipient The recipient's email address.
 * @param {string} subject The subject of the email.
 * @param {string} body The body of the email.
 * @param {Object} options (Optional) Advanced Gmail options, like attachments. Make this "null" if no options should be set
 */
export function sendEmail_(recipient, subject, body, options) {
  if (options != null) {
    GmailApp.sendEmail(recipient, subject, body, options);
  } else {
    GmailApp.sendEmail(recipient, subject, body);
  }
}

/**
 * [PRIVATE] Finds or creates a folder for a specific case and saves a file to it.
 * @param {string} caseId The ID of the case, used as the folder name.
 * @param {Blob} fileBlob The file blob to save.
 * @returns {string|null} The ID of the newly created file, or null on failure.
 */
export function saveFileToDrive_(caseId, fileBlob) {
  try {
    const rootFolders = DriveApp.getFoldersByName(ROOT_FOLDER_NAME);
    if (!rootFolders.hasNext()) {
      throw new Error(`Root folder "${ROOT_FOLDER_NAME}" not found.`);
    }
    const rootFolder = rootFolders.next();

    const caseFolders = rootFolder.getFoldersByName(caseId);
    let caseFolder;
    if (caseFolders.hasNext()) {
      caseFolder = caseFolders.next();
    } else {
      // If the case folder doesn't exist, create it.
      caseFolder = rootFolder.createFolder(caseId);
    }

    const newFile = caseFolder.createFile(fileBlob);
    return newFile.getId();

  } catch (e) {
    console.error(`Failed to save file to Drive: ${e.message}`);
    return null;
  }
}

/**
 * [PRIVATE] Creates an all-day event in a user's calendar.
 * @param {string} ownerEmail The email of the calendar owner.
 * @param {string} title The title of the event.
 * @param {Date} date The date of the event.
 */
export function createCalendarEvent_(ownerEmail, title, date) {
  try {
    const calendar = CalendarApp.getCalendarById(ownerEmail);
    if (calendar) {
      calendar.createAllDayEvent(title, date);
    } else {
      console.warn(`Could not find calendar for ${ownerEmail}`);
    }
  } catch (e) {
    console.error(`Failed to create calendar event for ${ownerEmail}: ${e.message}`);
  }
}

/**
 * [PRIVATE] Gets the email addresses of all members in a Google Group.
 * @param {string} groupEmail The email address of the Google Group.
 * @returns {string[]} An array of member email addresses.
 */
export function getRoleEmails_(groupEmail) {
  try {
    const group = GroupsApp.getGroupByEmail(groupEmail);
    return group.getUsers().map(user => user.getEmail());
  } catch (e) {
    console.error(`Could not find group or members for ${groupEmail}: ${e.message}`);
    return [];
  }
}

/**
 * [PRIVATE] Fetches an available IT device from Podio.
 * @returns {Object|null} A device object or null.
 */
export function getAvailableDeviceFromPodio_(type, location) {
  // TODO: Implement UrlFetchApp call to Podio API.
  console.log(`Checking Podio for available ${type} at ${location}`);
  return null; // Default return
}

/**
 * [PRIVATE] Assigns an IT device to an intern in Podio.
 */
export function assignDeviceInPodio_(deviceId, internName) {
  // TODO: Implement UrlFetchApp call to Podio API.
  console.log(`Assigned IT device ${deviceId} to ${internName} in Podio.`);
  return true;
}

/**
 * [PRIVATE] Fetches an available logistics item (e.g., Keys) from Podio.
 */
export function getAvailableLogisticsFromPodio_(type, location) {
  // TODO: Implement UrlFetchApp call to Podio API.
  console.log(`Checking Podio for available ${type} at ${location}`);
  return null;
}

/**
 * [PRIVATE] Assigns a logistics item to an intern in Podio.
 */
export function assignLogisticsInPodio_(itemId, internName) {
  // TODO: Implement UrlFetchApp call to Podio API.
  console.log(`Assigned logistics item ${itemId} to ${internName} in Podio.`);
  return true;
}

/**
 * [PRIVATE] Generates a PDF agreement from a .docx template.
 * @param {Object} caseDetails The data object for the intern.
 * @returns {Blob} The generated PDF file as a blob.
 */
export function generateAgreementFromTemplate_(caseDetails) {
  const templateFolder = DriveApp.getFoldersByName('templates').next();
  const templateFile = templateFolder.getFilesByName('AgreementTemplate.docx').next();

  // Create a temporary copy of the template to edit.
  const tempFile = templateFile.makeCopy(`Agreement - ${caseDetails.full_name}`, templateFolder);
  const tempDoc = DocumentApp.openById(tempFile.getId());
  const body = tempDoc.getBody();

  // Replace all placeholders with data from the case.
  body.replaceText('{{FULL_NAME}}', caseDetails.full_name);
  body.replaceText('{{START_DATE}}', new Date(caseDetails.intern_starting_date).toLocaleDateString('de-DE'));
  body.replaceText('{{OFFICE}}', caseDetails.office);
  body.replaceText('{{SUPERVISOR}}', caseDetails.supervisor);
  // ... add more replaceText calls for any other placeholders ...

  tempDoc.saveAndClose();

  // Create the PDF and clean up the temporary file.
  const pdfBlob = tempFile.getAs('application/pdf');
  tempFile.setTrashed(true); // Delete the temporary Google Doc

  return pdfBlob;
}

/**
 * [PRIVATE] Finds a Google Doc email template, replaces placeholders, and sends the email.
 * Assumes the first line of the doc is the subject and the rest is the body.
 * @param {string} recipient The recipient's email address.
 * @param {string} templateName The name of the template file in the 'templates' folder.
 * @param {Object} placeholders An object of placeholders to replace, e.g., {'{{FULL_NAME}}': 'Jane Doe'}.
 * @param {Object} options Optional: Advanced options like attachments for sendEmail_.
 */
export function sendEmailFromTemplate_(recipient, templateName, placeholders, options) {
  try {
    const rootTemplateFolder = DriveApp.getFoldersByName('templates').next();
    const emailTemplateFolder = rootTemplateFolder.getFoldersByName('emails').next();
    const templateFile = emailTemplateFolder.getFilesByName(`${templateName}.docx`).next();

    const doc = DocumentApp.openById(templateFile.getId());

    let subject = doc.getBody().getParagraphs()[0].getText();
    let body = doc.getBody().getText().substring(subject.length).trim();

    // Replace all placeholders in both the subject and the body
    for (const [key, value] of Object.entries(placeholders)) {
      subject = subject.replace(key, value);
      body = body.replace(key, value);
    }

    // Call the generic sender function
    sendEmail_(recipient, subject, body, options);

  } catch (e) {
    console.error(`Failed to send email from template "${templateName}": ${e.message}`);
  }
}
