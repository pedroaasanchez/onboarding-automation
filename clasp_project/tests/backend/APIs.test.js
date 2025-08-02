/**
 * @file Jest test suite for the API Abstraction Layer.
 * This file contains tests for all functions in the original API script.
 */

// Import the functions to be tested from source file
import {
  ROOT_FOLDER_NAME,
  sendEmail_,
  saveFileToDrive_,
  createCalendarEvent_,
  getRoleEmails_,
  generateDocFromTemplate_,
  sendEmailFromTemplate_,
  getAvailableDeviceFromPodio_,
  assignDeviceInPodio_,
  getAvailableLogisticsFromPodio_,
  assignLogisticsInPodio_,
} from '../../src/backend/APIs'; 

// =================================================================
// MOCK SETUP FOR GOOGLE APPS SCRIPT
// =================================================================

// Helper to create mock iterators returned by methods like getFoldersByName()
const mockIterator = (items = []) => ({
  items: items,
  index: 0,
  hasNext() {
    return this.index < this.items.length;
  },
  next() {
    if (this.hasNext()) {
      return this.items[this.index++];
    }
    throw new Error('No more elements in iterator.');
  },
});

// Mock global Google Apps Script objects
global.GmailApp = {
  sendEmail: jest.fn(),
};

global.DriveApp = {
  getFoldersByName: jest.fn(),
  getFilesByName: jest.fn(), // Used in the original code but missed in the first mock
};

global.DocumentApp = {
  openById: jest.fn(),
};

global.CalendarApp = {
  getCalendarById: jest.fn(),
};

global.GroupsApp = {
  getGroupByEmail: jest.fn(),
};

// Mock console to verify logging behavior
global.console = {
  log: jest.fn(),
  error: jest.fn(),
  warn: jest.fn(),
};

// =================================================================
// JEST TEST SUITE
// =================================================================

describe('API Abstraction Layer', () => {
  // Before each test, clear all mock data and call history
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // =================================================================
  // Test Suite for sendEmail_
  // =================================================================
  describe('sendEmail_', () => {
    // Green Case: Function is called with basic arguments
    it('should call GmailApp.sendEmail with recipient, subject, and body', () => {
      const recipient = 'test@example.com';
      const subject = 'Test Subject';
      const body = 'This is the body.';
      sendEmail_(recipient, subject, body);
      expect(GmailApp.sendEmail).toHaveBeenCalledWith(recipient, subject, body, undefined);
      expect(GmailApp.sendEmail).toHaveBeenCalledTimes(1);
    });

    // Green Case: Function is called with advanced options
    it('should call GmailApp.sendEmail with advanced options when provided', () => {
      const recipient = 'test@example.com';
      const subject = 'Test Subject';
      const body = 'This is the body.';
      const options = { cc: 'cc@example.com', name: 'Test Sender' };
      sendEmail_(recipient, subject, body, options);
      expect(GmailApp.sendEmail).toHaveBeenCalledWith(recipient, subject, body, options);
    });

    // Red Case: Test that if GmailApp throws an error, it propagates
    it('should allow errors from GmailApp.sendEmail to propagate', () => {
      const error = new Error('Gmail API daily limit exceeded.');
      GmailApp.sendEmail.mockImplementation(() => {
        throw error;
      });
      // We test that calling the function throws the expected error
      expect(() => sendEmail_('a', 'b', 'c')).toThrow(error);
    });
  });

  // =================================================================
  // Test Suite for saveFileToDrive_
  // =================================================================
  describe('saveFileToDrive_', () => {
    const mockFileBlob = { type: 'blob', data: 'somedata' };
    const mockNewFile = { getId: jest.fn().mockReturnValue('new-file-id-123') };
    const mockCaseFolder = { createFile: jest.fn().mockReturnValue(mockNewFile) };
    const mockRootFolder = {
      getFoldersByName: jest.fn(),
      createFolder: jest.fn().mockReturnValue(mockCaseFolder),
    };

    // Green Case: Root folder exists, but case folder needs to be created
    it('should create a new case folder and save the file if it does not exist', () => {
      DriveApp.getFoldersByName.mockReturnValueOnce(mockIterator([mockRootFolder])); // Find root
      mockRootFolder.getFoldersByName.mockReturnValueOnce(mockIterator([])); // Case folder not found

      const fileId = saveFileToDrive_('case-001', mockFileBlob);

      expect(DriveApp.getFoldersByName).toHaveBeenCalledWith(ROOT_FOLDER_NAME);
      expect(mockRootFolder.getFoldersByName).toHaveBeenCalledWith('case-001');
      expect(mockRootFolder.createFolder).toHaveBeenCalledWith('case-001');
      expect(mockCaseFolder.createFile).toHaveBeenCalledWith(mockFileBlob);
      expect(fileId).toBe('new-file-id-123');
    });

    // Green Case: Both root and case folders already exist
    it('should use an existing case folder to save the file', () => {
      DriveApp.getFoldersByName.mockReturnValueOnce(mockIterator([mockRootFolder])); // Find root
      mockRootFolder.getFoldersByName.mockReturnValueOnce(mockIterator([mockCaseFolder])); // Case folder found

      const fileId = saveFileToDrive_('case-002', mockFileBlob);

      expect(mockRootFolder.createFolder).not.toHaveBeenCalled();
      expect(mockCaseFolder.createFile).toHaveBeenCalledWith(mockFileBlob);
      expect(fileId).toBe('new-file-id-123');
    });

    // Red Case: The main root folder is not found
    it('should return null and log an error if the root folder is not found', () => {
      DriveApp.getFoldersByName.mockReturnValueOnce(mockIterator([])); // Root not found

      const fileId = saveFileToDrive_('case-003', mockFileBlob);

      expect(fileId).toBeNull();
      expect(console.error).toHaveBeenCalledWith('Failed to save file to Drive: Root folder "Onboarding Cases" not found.');
    });

    // Red Case: An error occurs during file creation
    it('should return null and log an error if createFile fails', () => {
      const creationError = new Error('Permission denied.');
      DriveApp.getFoldersByName.mockReturnValueOnce(mockIterator([mockRootFolder]));
      mockRootFolder.getFoldersByName.mockReturnValueOnce(mockIterator([mockCaseFolder]));
      mockCaseFolder.createFile.mockImplementation(() => {
        throw creationError;
      });

      const fileId = saveFileToDrive_('case-004', mockFileBlob);

      expect(fileId).toBeNull();
      expect(console.error).toHaveBeenCalledWith(`Failed to save file to Drive: ${creationError.message}`);
    });
  });

  // =================================================================
  // Test Suite for createCalendarEvent_
  // =================================================================
  describe('createCalendarEvent_', () => {
    const mockCalendar = { createAllDayEvent: jest.fn() };

    // Green Case: Calendar exists and event is created
    it('should create an all-day event for a valid calendar', () => {
      CalendarApp.getCalendarById.mockReturnValue(mockCalendar);
      const eventDate = new Date();
      createCalendarEvent_('owner@example.com', 'Onboarding Start', eventDate);

      expect(CalendarApp.getCalendarById).toHaveBeenCalledWith('owner@example.com');
      expect(mockCalendar.createAllDayEvent).toHaveBeenCalledWith('Onboarding Start', eventDate);
    });

    // Red Case: Calendar does not exist
    it('should log a warning if the calendar is not found', () => {
      CalendarApp.getCalendarById.mockReturnValue(null);
      createCalendarEvent_('unknown@example.com', 'Event Title', new Date());

      expect(console.warn).toHaveBeenCalledWith('Could not find calendar for unknown@example.com');
      expect(mockCalendar.createAllDayEvent).not.toHaveBeenCalled();
    });

    // Red Case: Error during event creation
    it('should log an error if event creation fails', () => {
      const creationError = new Error('API limit reached');
      mockCalendar.createAllDayEvent.mockImplementation(() => {
        throw creationError;
      });
      CalendarApp.getCalendarById.mockReturnValue(mockCalendar);

      createCalendarEvent_('owner@example.com', 'Event Title', new Date());

      expect(console.error).toHaveBeenCalledWith(`Failed to create calendar event for owner@example.com: ${creationError.message}`);
    });
  });

  // =================================================================
  // Test Suite for getRoleEmails_
  // =================================================================
  describe('getRoleEmails_', () => {
    // Green Case: Group is found and has members
    it('should return an array of member emails for a valid group', () => {
      const mockUsers = [
        { getEmail: () => 'user1@example.com' },
        { getEmail: () => 'user2@example.com' },
      ];
      const mockGroup = { getUsers: jest.fn().mockReturnValue(mockUsers) };
      GroupsApp.getGroupByEmail.mockReturnValue(mockGroup);

      const emails = getRoleEmails_('team@example.com');

      expect(emails).toEqual(['user1@example.com', 'user2@example.com']);
    });

    // Red Case: Group is not found
    it('should return an empty array and log an error if the group is not found', () => {
      const findError = new Error('Group not found.');
      GroupsApp.getGroupByEmail.mockImplementation(() => {
        throw findError;
      });

      const emails = getRoleEmails_('nonexistent@example.com');

      expect(emails).toEqual([]);
      expect(console.error).toHaveBeenCalledWith(`Could not find group or members for nonexistent@example.com: ${findError.message}`);
    });

    // Edge Case: Group exists but has no members
    it('should return an empty array for a group with zero members', () => {
      const mockEmptyGroup = { getUsers: jest.fn().mockReturnValue([]) };
      GroupsApp.getGroupByEmail.mockReturnValue(mockEmptyGroup);

      const emails = getRoleEmails_('emptygroup@example.com');

      expect(emails).toEqual([]);
    });
  });

    // =================================================================
  // Test Suite for generateDocFromTemplate_
  // =================================================================
  describe('generateDocFromTemplate_', () => {
    // Define mock objects in the suite's scope
    const mockBody = { replaceText: jest.fn() };
    const mockDoc = { getBody: jest.fn().mockReturnValue(mockBody), saveAndClose: jest.fn() };
    const mockOutputBlob = {
      setName: jest.fn(),
      getName: jest.fn().mockReturnValue('output.pdf'),
    };
    const mockTempFile = {
      getId: jest.fn().mockReturnValue('temp-doc-id'),
      getAs: jest.fn().mockReturnValue(mockOutputBlob),
      setTrashed: jest.fn(),
    };
    const mockTemplateFile = { makeCopy: jest.fn().mockReturnValue(mockTempFile) };
    const mockTemplateFolder = { getFilesByName: jest.fn() };

    // Reset mocks before each test in this suite
    beforeEach(() => {
      DriveApp.getFoldersByName.mockReturnValue(mockIterator([mockTemplateFolder]));
      // Reset the file iterator for every test
      mockTemplateFolder.getFilesByName.mockReturnValue(mockIterator([mockTemplateFile]));
      DocumentApp.openById.mockReturnValue(mockDoc);
    });

    // Green Case: Everything works as expected
    it('should generate a document, replace placeholders, and return a blob', () => {
      const placeholders = { '{{name}}': 'John Doe', '{{date}}': '2025-08-02' };
      const blob = generateDocFromTemplate_('template.docx', 'OutputDoc', placeholders, 'application/pdf');

      expect(mockTemplateFile.makeCopy).toHaveBeenCalled();
      expect(mockBody.replaceText).toHaveBeenCalledWith('{{name}}', 'John Doe');
      expect(mockBody.replaceText).toHaveBeenCalledWith('{{date}}', '2025-08-02');
      expect(mockTempFile.setTrashed).toHaveBeenCalledWith(true);
      expect(blob).toBe(mockOutputBlob);
    });

    // Edge Case: Placeholder value is null or undefined (THIS WILL NOW PASS)
    it('should replace null or undefined placeholder values with an empty string', () => {
      const placeholders = { '{{optional_field}}': null, '{{another_field}}': undefined };
      generateDocFromTemplate_('template.docx', 'OutputDoc', placeholders, 'application/pdf');

      // Now the function won't exit early, and these will be called
      expect(mockBody.replaceText).toHaveBeenCalledWith('{{optional_field}}', '');
      expect(mockBody.replaceText).toHaveBeenCalledWith('{{another_field}}', '');
    });

    // Red Case: Templates folder not found
    it('should return null if the templates folder is not found', () => {
      // Override the beforeEach setup for this specific test
      DriveApp.getFoldersByName.mockReturnValue(mockIterator([]));
      const blob = generateDocFromTemplate_('t.docx', 'o', {}, 'application/pdf');
      expect(blob).toBeNull();
      expect(console.error).toHaveBeenCalledWith(expect.stringContaining('Templates folder "templates" not found.'));
    });

    // Red Case: Template file not found
    it('should return null if the template file is not found', () => {
      // Override the beforeEach setup for this specific test
      mockTemplateFolder.getFilesByName.mockReturnValue(mockIterator([]));
      const blob = generateDocFromTemplate_('nonexistent.docx', 'o', {}, 'application/pdf');
      expect(blob).toBeNull();
      expect(console.error).toHaveBeenCalledWith(expect.stringContaining('Template file "nonexistent.docx" not found.'));
    });
  });

  // =================================================================
  // Test Suite for sendEmailFromTemplate_ 
  // =================================================================
  describe('sendEmailFromTemplate_', () => {
    // Define mocks in suite scope
    const mockSubjectParagraph = { getText: jest.fn() };
    const mockDocBody = { getParagraphs: jest.fn(), getText: jest.fn() };
    const mockDoc = { getBody: jest.fn().mockReturnValue(mockDocBody) };
    const mockTemplateFile = { getId: jest.fn().mockReturnValue('email-template-id') };
    const mockEmailTemplateFolder = { getFilesByName: jest.fn() };
    const mockRootTemplateFolder = {
      getFoldersByName: jest.fn(),
      createFolder: jest.fn().mockReturnValue(mockEmailTemplateFolder),
    };

    // Reset mocks before each test in this suite
    beforeEach(() => {
      DriveApp.getFoldersByName.mockReturnValue(mockIterator([mockRootTemplateFolder]));
      mockRootTemplateFolder.getFoldersByName.mockReturnValue(mockIterator([mockEmailTemplateFolder]));
      mockEmailTemplateFolder.getFilesByName.mockReturnValue(mockIterator([mockTemplateFile]));
      DocumentApp.openById.mockReturnValue(mockDoc);
    });

    // Green Case: Template found and email sent with replaced placeholders
    it('should send an email from a template with placeholders replaced', () => {
      mockSubjectParagraph.getText.mockReturnValue('Subject: Welcome {{name}}');
      mockDocBody.getParagraphs.mockReturnValue([mockSubjectParagraph]);
      mockDocBody.getText.mockReturnValue('Subject: Welcome {{name}}\n\nHello {{name}},\nWelcome to the team.');

      const placeholders = { '{{name}}': 'Jane Doe' };
      sendEmailFromTemplate_('jane@example.com', 'welcomeEmail', placeholders);

      const expectedSubject = 'Subject: Welcome Jane Doe';
      const expectedBody = 'Hello Jane Doe,\nWelcome to the team.';
      expect(GmailApp.sendEmail).toHaveBeenCalledWith('jane@example.com', expectedSubject, expectedBody, undefined);
    });

    // Edge Case: Placeholder value is a number (THIS WILL NOW PASS)
    it('should correctly handle numeric placeholder values', () => {
      mockSubjectParagraph.getText.mockReturnValue('Your ID is {{id}}');
      mockDocBody.getParagraphs.mockReturnValue([mockSubjectParagraph]);
      mockDocBody.getText.mockReturnValue('Your ID is {{id}}\nYour number is {{id}}.');
      
      const placeholders = { '{{id}}': 12345 };
      sendEmailFromTemplate_('test@example.com', 'idEmail', placeholders);

      const expectedSubject = 'Your ID is 12345';
      const expectedBody = 'Your number is 12345.';
      expect(GmailApp.sendEmail).toHaveBeenCalledWith('test@example.com', expectedSubject, expectedBody, undefined);
    });

    // Red Case: Email template file not found (THIS WILL NOW PASS CORRECTLY)
    it('should log an error if the email template is not found', () => {
      // Override the beforeEach setup for just this test case
      mockEmailTemplateFolder.getFilesByName.mockReturnValue(mockIterator([]));

      sendEmailFromTemplate_('test@example.com', 'nonexistent', {});

      expect(console.error).toHaveBeenCalledWith(expect.stringContaining('Email template "nonexistent.docx" not found.'));
      expect(GmailApp.sendEmail).not.toHaveBeenCalled();
    });
  });

  // =================================================================
  // Test Suite for Podio Stubs
  // =================================================================
  describe('Podio API Stubs', () => {
    it('getAvailableDeviceFromPodio_ should log and return null', () => {
      const result = getAvailableDeviceFromPodio_('Laptop', 'HQ');
      expect(console.log).toHaveBeenCalledWith('Checking Podio for available Laptop at HQ');
      expect(result).toBeNull();
    });

    it('assignDeviceInPodio_ should log and return true', () => {
      const result = assignDeviceInPodio_('device-123', 'John Intern');
      expect(console.log).toHaveBeenCalledWith('Assigned IT device device-123 to John Intern in Podio.');
      expect(result).toBe(true);
    });

    it('getAvailableLogisticsFromPodio_ should log and return null', () => {
      const result = getAvailableLogisticsFromPodio_('Keys', 'Main Office');
      expect(console.log).toHaveBeenCalledWith('Checking Podio for available Keys at Main Office');
      expect(result).toBeNull();
    });

    it('assignLogisticsInPodio_ should log and return true', () => {
      const result = assignLogisticsInPodio_('key-set-A', 'Jane Intern');
      expect(console.log).toHaveBeenCalledWith('Assigned logistics item key-set-A to Jane Intern in Podio.');
      expect(result).toBe(true);
    });
  });
});
