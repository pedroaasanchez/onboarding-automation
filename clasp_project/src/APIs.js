/**
 * @file This file contains the API Abstraction Layer.
 * It is responsible for all direct communication with external or
 * Google Workspace APIs (Gmail, Drive, Podio, etc.).
 */

const ROOT_FOLDER_NAME = 'Onboarding Cases';


/**
 * Sends a standardized welcome email to a new intern.
 * @param {string} recipientEmail The email address of the recipient.
 * @param {string} firstName The first name of the intern.
 */
function sendWelcomeEmail_(recipientEmail, firstName) {
  const subject = 'Welcome!';
  const body = `Hi ${firstName},\n\nWelcome aboard! We're excited to have you.`;
  
  // This is the actual call to the Gmail API.
  GmailApp.sendEmail(recipientEmail, subject, body);
}

/**
 * [PRIVATE] Finds or creates a folder for a specific case and saves a file to it.
 * @param {string} caseId The ID of the case, used as the folder name.
 * @param {Blob} fileBlob The file blob to save.
 * @returns {string|null} The ID of the newly created file, or null on failure.
 */
function saveFileToDrive_(caseId, fileBlob) {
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

module.exports = {
    sendWelcomeEmail: sendWelcomeEmail_,
    saveFileToDrive: saveFileToDrive_
}