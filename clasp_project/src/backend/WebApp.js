/**
 * @file This file contains the main entry point for the Web App,
 * including the Role-Based Access Control (RBAC) security check.
 */

// Import the central configuration object.
import { Config } from './Config';


/**
 * This is the main entry point for the web app. It acts as a router, performing
 * security checks based on the requested page.
 * @param {Object} e The event parameter for a web app doGet request.
 * @returns {GoogleAppsScript.HTML.HtmlOutput} The HTML page to show the user.
 */
export function doGet(e) {
  const page = e.parameter.page;

  // --- ROUTE 1: Document Upload Page (for all logged-in users) ---
  if (page === 'upload') {
    if (Session.getActiveUser().getEmail()) {
      const template = HtmlService.createTemplateFromFile('document-upload');
      template.caseId = e.parameter.caseId;
      return template.evaluate().setTitle('Upload Document');
    } else {
      return showAccessDeniedPage_();
    }
  }

  // --- ROUTE 2: Admin Pages (Index & Details) ---
  if (isUserAuthorized_()) {
    if (page === 'details' && e.parameter.caseId) {
      const template = HtmlService.createTemplateFromFile('case-details');
      template.caseId = e.parameter.caseId;
      return template.evaluate().setTitle('Onboarding Case Details');
    }
    return HtmlService.createHtmlOutputFromFile('index')
      .setTitle('Onboarding Overview');
  }

  // --- FALLBACK: Access Denied ---
  return showAccessDeniedPage_();
}

/**
 * Checks if the active user is authorized based on the central config.
 * @private
 * @returns {boolean} True if the user is an admin, false otherwise.
 */
function isUserAuthorized_() {
  const userEmail = Session.getActiveUser().getEmail();
  if (!userEmail) {
    return false;
  }

  if (Config.IS_DEVELOPMENT_MODE) {
    console.log(`DEV MODE: Checking authorization for ${userEmail}`);
    return Config.AUTHORIZED_USERS.includes(userEmail);
  } else {
    try {
      // In production, Config.AUTHORIZED_USERS is the admin group email string.
      const group = GroupsApp.getGroupByEmail(Config.AUTHORIZED_USERS);
      return group.hasUser(userEmail);
    } catch (e) {
      console.error(`Authorization check failed for group "${Config.AUTHORIZED_USERS}". Error: ${e.message}`);
      return false;
    }
  }
}

/**
 * Creates and returns a simple "Access Denied" HTML page.
 * @private
 * @returns {GoogleAppsScript.HTML.HtmlOutput}
 */
function showAccessDeniedPage_() {
  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <base target="_top">
        <script src="https://cdn.tailwindcss.com"></script>
      </head>
      <body class="bg-gray-100 flex items-center justify-center h-screen">
        <div class="text-center p-8 bg-white shadow-md rounded-lg">
          <h1 class="text-2xl font-bold text-red-700">Access Denied</h1>
          <p class="text-gray-700 mt-2">You are not authorized to access this application.</p>
          <p class="text-gray-500 mt-1">Please contact the administrator if you believe this is an error.</p>
        </div>
      </body>
    </html>
  `;
  return HtmlService.createHtmlOutput(html).setTitle('Access Denied');
}

/**
 * Gets the URL of the Google Form linked to the active spreadsheet.
 * @returns {string|null} The form's URL, or null if no form is linked.
 */
export function getFormUrl() {
  try {
    // This command specifically gets the URL of the form attached to this sheet.
    return SpreadsheetApp.getActiveSpreadsheet().getFormUrl();
  } catch (e) {
    console.error("Could not get form URL. Please ensure a form is linked via 'Tools > Create a new form'.");
    return null;
  }
}

/**
 * Gets the URL of the currently running web app.
 * Called by the frontend to construct links.
 * @returns {string} The web app's URL.
 */
export function getWebAppUrl() {
  return ScriptApp.getService().getUrl();
}

/**
 * Gets the email address of the currently active user for the frontend.
 */
export function getUserName() {
  return Session.getActiveUser().getEmail();
}