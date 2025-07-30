/**
 * Liefert die Haupt-HTML-Seite der Web App aus.
 * @param {Object} e - Das Event-Objekt.
 * @returns {HtmlOutput} Die gerenderte HTML-Seite.
 */
export function doGet(e) {
  return HtmlService.createHtmlOutputFromFile('index.html')
      .setTitle('Onboarding Dashboard');
}