/**
 * Main function to serve the web app. Acts as a router.
 * @param {Object} e The event object containing URL parameters.
 * @returns {HtmlOutput} The HTML page to render.
 */
/**
 * Main function to serve the web app. Acts as a router.
 * @param {Object} e The event object containing URL parameters.
 * @returns {HtmlOutput} The HTML page to render.
 */
export function doGet(e) {
  // Check for a 'page' parameter in the URL.
  if (e.parameter.page === 'details' && e.parameter.caseId) {
    const template = HtmlService.createTemplateFromFile('case-details');
    
    // Pass the caseId from the URL parameter to the template
    template.caseId = e.parameter.caseId;
    
    return template.evaluate().setTitle('Onboarding Case Details');
  } else if (e.parameter.page === 'upload'){
    const template = HtmlService.createTemplateFromFile('document-upload');
    return template.evaluate().setTitle('Upload Documents to Case');
  }

  // By default, serve the main dashboard.
  return HtmlService.createTemplateFromFile('index')
    .evaluate()
    .setTitle('Onboarding Dashboard');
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