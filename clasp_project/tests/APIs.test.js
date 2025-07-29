const APIs = require("../src/APIs");

// Mock the global GmailApp service provided by Google Apps Script.
global.GmailApp = {
  sendEmail: jest.fn(),
};

describe('sendWelcomeEmail', () => {
  it('should call GmailApp.sendEmail with the correct parameters', () => {
    // ARRANGE
    const recipient = 'test@example.com';
    const name = 'Test';
    const expectedSubject = 'Welcome!'; // Define your desired subject
    const expectedBody = `Hi ${name},\n\nWelcome aboard! We're excited to have you.`; // Define your email body

    // ACT
    APIs.sendWelcomeEmail(recipient, name);

    // ASSERT
    expect(GmailApp.sendEmail).toHaveBeenCalledTimes(1);
    expect(GmailApp.sendEmail).toHaveBeenCalledWith(recipient, expectedSubject, expectedBody);
  });
});