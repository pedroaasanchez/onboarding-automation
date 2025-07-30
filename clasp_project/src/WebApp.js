/**
 * IMPORTANT: BLOCK "module.exports = ..." MUST BE COMMENTED OUT BEFORE RUNNING FILE IN GAS
 */

/**
 * Liefert die Haupt-HTML-Seite der Web App aus.
 * @param {Object} e - Das Event-Objekt.
 * @returns {HtmlOutput} Die gerenderte HTML-Seite.
 */
function doGet(e) {
  return HtmlService.createHtmlOutputFromFile('index.html')
      .setTitle('Onboarding Dashboard');
}