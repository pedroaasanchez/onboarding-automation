const APIs = require("../src/APIs");

// Mock the global Google services provided by Google Apps Script.
global.GmailApp = {
  sendEmail: jest.fn(),
};

global.DriveApp = {
  getFoldersByName: jest.fn(),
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

describe('saveFileToDrive_', () => {
  it('should find the correct case folder and create a file in it', () => {
    // ARRANGE: Set up a chain of mocks to simulate finding a folder and creating a file.
    const mockFile = { getId: () => 'real_mock_file_id' };
    const mockCaseFolder = { createFile: jest.fn(() => mockFile) };
    const mockCaseFolderIterator = { hasNext: () => true, next: () => mockCaseFolder };
    const mockRootFolder = { getFoldersByName: jest.fn(() => mockCaseFolderIterator) };
    const mockRootFolderIterator = { hasNext: () => true, next: () => mockRootFolder };
    
    global.DriveApp.getFoldersByName.mockReturnValue(mockRootFolderIterator);

    const caseId = 'C-123';
    const mockFileBlob = { name: 'contract.pdf' };

    // ACT
    const fileId = APIs.saveFileToDrive(caseId, mockFileBlob);

    // ASSERT
    // 1. Verify we looked for the root "Onboarding Cases" folder.
    expect(global.DriveApp.getFoldersByName).toHaveBeenCalledWith('Onboarding Cases');
    // 2. Verify we looked for the case-specific subfolder.
    expect(mockRootFolder.getFoldersByName).toHaveBeenCalledWith(caseId);
    // 3. Verify we created the file.
    expect(mockCaseFolder.createFile).toHaveBeenCalledWith(mockFileBlob);
    // 4. Verify the function returned the new file's ID.
    expect(fileId).toBe('real_mock_file_id');
  });
});