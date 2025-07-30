/**
 * @file This file contains the API Abstraction Layer.
 * It is responsible for all direct communication with external or
 * Google Workspace APIs (Gmail, Drive, Podio, etc.).
 * IMPORTANT: BLOCK "module.exports = ..." MUST BE COMMENTED OUT BEFORE RUNNING FILE IN GAS
 */

const ROOT_FOLDER_NAME = 'Onboarding Cases';

/**
 * [PRIVATE] Sends an email using the GmailApp service.
 * @param {string} recipient The recipient's email address.
 * @param {string} subject The subject of the email.
 * @param {string} body The body of the email.
 */
function sendEmail_(recipient, subject, body) {
  GmailApp.sendEmail(recipient, subject, body);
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

/**
 * [PRIVATE] Creates an all-day event in a user's calendar.
 * @param {string} ownerEmail The email of the calendar owner.
 * @param {string} title The title of the event.
 * @param {Date} date The date of the event.
 */
function createCalendarEvent_(ownerEmail, title, date) {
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
function getRoleEmails_(groupEmail) {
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
function getAvailableDeviceFromPodio_(type, location) {
  // TODO: Implement UrlFetchApp call to Podio API.
  console.log(`Checking Podio for available ${type} at ${location}`);
  return null; // Default return
}

/**
 * [PRIVATE] Assigns an IT device to an intern in Podio.
 */
function assignDeviceInPodio_(deviceId, internName) {
  // TODO: Implement UrlFetchApp call to Podio API.
  console.log(`Assigned IT device ${deviceId} to ${internName} in Podio.`);
  return true;
}

/**
 * [PRIVATE] Fetches an available logistics item (e.g., Keys) from Podio.
 */
function getAvailableLogisticsFromPodio_(type, location) {
  // TODO: Implement UrlFetchApp call to Podio API.
  console.log(`Checking Podio for available ${type} at ${location}`);
  return null;
}

/**
 * [PRIVATE] Assigns a logistics item to an intern in Podio.
 */
function assignLogisticsInPodio_(itemId, internName) {
  // TODO: Implement UrlFetchApp call to Podio API.
  console.log(`Assigned logistics item ${itemId} to ${internName} in Podio.`);
  return true;
}

// =========================================================================
// IMPORTANT: FOR TESTING ONLY! COMMENT OUT BEFORE DEPLOYMENT!!!
// =========================================================================
module.exports = {
    sendEmail: sendEmail_,
    saveFileToDrive: saveFileToDrive_,
    createCalendarEvent: createCalendarEvent_,
    getRoleEmails: getRoleEmails_,
    getAvailableDeviceFromPodio: getAvailableDeviceFromPodio_,
    assignDeviceInPodio: assignDeviceInPodio_,
    assignLogisticsInPodio: assignLogisticsInPodio_,
    getAvailableLogisticsFromPodio: getAvailableLogisticsFromPodio_
}