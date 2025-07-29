/**
 * @file This file contains the API Abstraction Layer.
 * It is responsible for all direct communication with external or
 * Google Workspace APIs (Gmail, Drive, Podio, etc.).
 */

/**
 * Sends a standardized welcome email to a new intern.
 * @param {string} recipientEmail The email address of the recipient.
 * @param {string} firstName The first name of the intern.
 */
function sendWelcomeEmail(recipientEmail, firstName) {
  const subject = 'Welcome!';
  const body = `Hi ${firstName},\n\nWelcome aboard! We're excited to have you.`;
  
  // This is the actual call to the Gmail API.
  GmailApp.sendEmail(recipientEmail, subject, body);
}

module.exports = {
    sendWelcomeEmail
}