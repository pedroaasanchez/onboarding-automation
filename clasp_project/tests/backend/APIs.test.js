/**
 * @file Jest test suite for the API Abstraction Layer.
 * This file contains tests for all functions in the original API script.
 */

// Import the functions to be tested from source file
import {
  sendEmail_,
  saveFileToDrive_,
  createCalendarEvent_,
  getRoleEmails_,
  setUpAccessToFile_,
  generateDocFromTemplate_,
  sendEmailFromTemplate_,
  getAvailableDeviceFromPodio_,
  assignDeviceInPodio_,
  getAssignedDevicesFromPodio_,
  getAvailableLogisticsFromPodio_,
  assignLogisticsInPodio_,
  getAssignedLogisticsFromPodio_,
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

const mockFile = {
  addViewer: jest.fn(),
  addCommenter: jest.fn(),
  addEditor: jest.fn(),
};
global.DriveApp = {
  getFoldersByName: jest.fn(),
  getFilesByName: jest.fn(),
  getFileById: jest.fn(() => mockFile),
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

// Mock UrlFetchApp, which is a dependency for all Podio calls.
const mockFetchResponse = {
  getResponseCode: jest.fn(),
  getContentText: jest.fn(),
};
global.UrlFetchApp = {
  fetch: jest.fn(() => mockFetchResponse),
};

// Mock the getAccessToken_ function from PodioAuthService.js
global.getAccessToken = jest.fn();
jest.mock('../../src/backend/PodioAuthService', () => ({
  getAccessToken_: (...args) => global.getAccessToken(...args),
}));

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
    // Provide a default successful implementation for fetch to prevent mock state leaks.
    UrlFetchApp.fetch.mockImplementation(() => mockFetchResponse);
  });

  // --- Test Suite for Google Workspace APIs ---
  describe('Google Workspace APIs', () => {
    describe('sendEmail_', () => {
      it('should call GmailApp.sendEmail with recipient, subject, and body', () => {
        const recipient = 'test@example.com';
        const subject = 'Test Subject';
        const body = 'This is the body.';
        sendEmail_(recipient, subject, body);
        expect(GmailApp.sendEmail).toHaveBeenCalledWith(recipient, subject, body, undefined);
      });
    });

    describe('saveFileToDrive_', () => {
      const mockFileBlob = { type: 'blob', data: 'somedata' };
      const mockNewFile = { getId: jest.fn().mockReturnValue('new-file-id-123') };
      const mockCaseFolder = { createFile: jest.fn().mockReturnValue(mockNewFile) };
      const mockRootFolder = {
        getFoldersByName: jest.fn(),
        createFolder: jest.fn().mockReturnValue(mockCaseFolder),
      };

      it('should create a new case folder and save the file if it does not exist', () => {
        DriveApp.getFoldersByName.mockReturnValueOnce(mockIterator([mockRootFolder]));
        mockRootFolder.getFoldersByName.mockReturnValueOnce(mockIterator([]));
        const fileId = saveFileToDrive_('case-001', mockFileBlob);
        expect(mockRootFolder.createFolder).toHaveBeenCalledWith('case-001');
        expect(fileId).toBe('new-file-id-123');
      });

      it('should return null and log an error if the root folder is not found', () => {
        DriveApp.getFoldersByName.mockReturnValueOnce(mockIterator([]));
        const fileId = saveFileToDrive_('case-003', mockFileBlob);
        expect(fileId).toBeNull();
        expect(console.error).toHaveBeenCalledWith('Failed to save file to Drive: Root folder "oboarding_cases_bachelor_thesis" not found.');
      });

      // Edge Case: Folder already exists
      it('should use an existing folder if it finds one instead of creating a new one', () => {
        // ARRANGE
        // 1. Mock the existing folder that will be "found".
        const mockExistingCaseFolder = { createFile: jest.fn().mockReturnValue(mockNewFile) };
        // 2. The root folder's getFoldersByName will return an iterator that CONTAINS the existing folder.
        mockRootFolder.getFoldersByName.mockReturnValueOnce(mockIterator([mockExistingCaseFolder]));
        // 3. The initial search for the root folder is standard.
        DriveApp.getFoldersByName.mockReturnValueOnce(mockIterator([mockRootFolder]));

        // ACT
        saveFileToDrive_('case-001', mockFileBlob);

        // ASSERT
        // 1. Verify that the function did NOT create a new folder.
        expect(mockRootFolder.createFolder).not.toHaveBeenCalled();
        // 2. Verify that it proceeded to use the EXISTING folder to create the file.
        expect(mockExistingCaseFolder.createFile).toHaveBeenCalledWith(mockFileBlob);
      });

    });

    describe('createCalendarEvent_', () => {
      const mockCalendar = { createAllDayEvent: jest.fn() };
      it('should create an all-day event for a valid calendar', () => {
        CalendarApp.getCalendarById.mockReturnValue(mockCalendar);
        const eventDate = new Date();
        createCalendarEvent_('owner@example.com', 'Onboarding Start', eventDate);
        expect(mockCalendar.createAllDayEvent).toHaveBeenCalledWith('Onboarding Start', eventDate);
      });

      it('should log a warning if the calendar is not found', () => {
        CalendarApp.getCalendarById.mockReturnValue(null);
        createCalendarEvent_('unknown@example.com', 'Event Title', new Date());
        expect(console.warn).toHaveBeenCalledWith('Could not find calendar for unknown@example.com');
      });

      // Red Case: Error during event creation
      it('should log an error if event creation fails', () => {
        // ARRANGE
        const creationError = new Error('API limit reached');
        // Mock the createAllDayEvent method to throw an error when called.
        mockCalendar.createAllDayEvent.mockImplementation(() => {
          throw creationError;
        });
        // Ensure getCalendarById still returns the mock calendar.
        CalendarApp.getCalendarById.mockReturnValue(mockCalendar);

        // ACT
        createCalendarEvent_('owner@example.com', 'Event Title', new Date());

        // ASSERT
        // Verify that the catch block was entered and logged the correct error message.
        expect(console.error).toHaveBeenCalledWith(`Failed to create calendar event for owner@example.com: API limit reached`);
      });
    });

    describe('getRoleEmails_', () => {
      it('should return an array of member emails for a valid group', () => {
        const mockUsers = [{ getEmail: () => 'user1@example.com' }];
        const mockGroup = { getUsers: jest.fn().mockReturnValue(mockUsers) };
        GroupsApp.getGroupByEmail.mockReturnValue(mockGroup);
        const emails = getRoleEmails_('team@example.com');
        expect(emails).toEqual(['user1@example.com']);
      });

      it('should return an empty array if the group is not found', () => {
        const findError = new Error('Group not found.');
        GroupsApp.getGroupByEmail.mockImplementation(() => { throw findError; });
        const emails = getRoleEmails_('nonexistent@example.com');
        expect(emails).toEqual([]);
      });
    });

    describe('setUpAccessToFile_', () => {
      it('should add a user as a viewer', () => {
        const result = setUpAccessToFile_('file123', 'viewer@test.com', 'viewer');
        expect(DriveApp.getFileById).toHaveBeenCalledWith('file123');
        expect(mockFile.addViewer).toHaveBeenCalledWith('viewer@test.com');
        expect(result).toBe(true);
      });

      // Green Case: Add a commenter
      it('should call file.addCommenter when the role is "commenter"', () => {
        const result = setUpAccessToFile_('file-id-123', 'commenter@example.com', 'commenter');
        expect(mockFile.addCommenter).toHaveBeenCalledWith('commenter@example.com');
        expect(mockFile.addViewer).not.toHaveBeenCalled();
        expect(mockFile.addEditor).not.toHaveBeenCalled();
        expect(result).toBe(true);
      });

      // Green Case: Add an editor
      it('should call file.addEditor when the role is "editor"', () => {
        const result = setUpAccessToFile_('file-id-123', 'editor@example.com', 'editor');
        expect(mockFile.addEditor).toHaveBeenCalledWith('editor@example.com');
        expect(mockFile.addViewer).not.toHaveBeenCalled();
        expect(mockFile.addCommenter).not.toHaveBeenCalled();
        expect(result).toBe(true);
      });

      it('should return false and warn for an unsupported role', () => {
        const result = setUpAccessToFile_('file123', 'user@test.com', 'owner');
        expect(console.warn).toHaveBeenCalledWith('Unsupported role "owner" provided for file file123. No action taken.');
        expect(result).toBe(false);
      });

      it('should return false if fileId is missing', () => {
        const result = setUpAccessToFile_(null, 'user@test.com', 'viewer');
        expect(console.error).toHaveBeenCalledWith('File ID and email are required to set up access.');
        expect(result).toBe(false);
      });

      it('should return false and log an error if DriveApp throws', () => {
        const error = new Error('Permission denied');
        DriveApp.getFileById.mockImplementation(() => { throw error; });
        const result = setUpAccessToFile_('file123', 'user@test.com', 'viewer');
        expect(console.error).toHaveBeenCalledWith('Failed to set access for user@test.com on file file123. Reason: Permission denied');
        expect(result).toBe(false);
      });
    });
  });

  // --- Test Suite for Podio API Functions ---
  describe('Podio API Functions', () => {
    beforeEach(() => {
      // All Podio requests need a valid access token.
      global.getAccessToken.mockReturnValue('valid_podio_access_token');
    });

    describe('getAvailableDeviceFromPodio_', () => {
      it('should make a POST request to the filter endpoint and return the first item', () => {
        const mockResponse = { items: [{ item_id: 1, title: 'Laptop' }] };
        mockFetchResponse.getResponseCode.mockReturnValue(200);
        mockFetchResponse.getContentText.mockReturnValue(JSON.stringify(mockResponse));

        const result = getAvailableDeviceFromPodio_('Laptop', 'Berlin');

        expect(UrlFetchApp.fetch).toHaveBeenCalledWith(
          'https://api.podio.com/item/app/IT_DEVICES_APP_ID/filter',
          expect.objectContaining({
            method: 'post',
            payload: JSON.stringify({
              filters: {
                'DEVICE_TYPE_FIELD_ID': ['Laptop'],
                'LOCATION_FIELD_ID': ['Berlin'],
                'STATUS_FIELD_ID': ['Available']
              },
              limit: 1
            })
          })
        );
        expect(result).toEqual({ item_id: 1, title: 'Laptop' });
      });

      it('should return null if no items are found', () => {
        const mockResponse = { items: [] };
        mockFetchResponse.getResponseCode.mockReturnValue(200);
        mockFetchResponse.getContentText.mockReturnValue(JSON.stringify(mockResponse));
        const result = getAvailableDeviceFromPodio_('Mouse', 'Berlin');
        expect(result).toBeNull();
      });
    });

    describe('assignDeviceInPodio_', () => {
      it('should make a PUT request to update the item with new field values', () => {
        mockFetchResponse.getResponseCode.mockReturnValue(200);
        mockFetchResponse.getContentText.mockReturnValue('{"revision": 2}');

        assignDeviceInPodio_('device123', 'intern@test.com');

        expect(UrlFetchApp.fetch).toHaveBeenCalledWith(
          'https://api.podio.com/item/device123',
          expect.objectContaining({
            method: 'put',
            payload: JSON.stringify({
              fields: {
                'ASSIGNED_TO_FIELD_ID': [{ value: { email: 'intern@test.com' } }],
                'STATUS_FIELD_ID': 'Assigned'
              }
            })
          })
        );
      });
    });

    describe('getAssignedDevicesFromPodio_', () => {
      it('should filter devices by the assigned intern email', () => {
        const mockResponse = { items: [{ title: 'Intern Laptop' }] };
        mockFetchResponse.getResponseCode.mockReturnValue(200);
        mockFetchResponse.getContentText.mockReturnValue(JSON.stringify(mockResponse));

        const result = getAssignedDevicesFromPodio_('intern@test.com');

        expect(UrlFetchApp.fetch).toHaveBeenCalledWith(
          'https://api.podio.com/item/app/IT_DEVICES_APP_ID/filter',
          expect.objectContaining({
            payload: JSON.stringify({
              filters: { 'ASSIGNED_TO_FIELD_ID': ['intern@test.com'] }
            })
          })
        );
        expect(result).toEqual([{ title: 'Intern Laptop' }]);
      });
    });

    describe('getAvailableLogisticsFromPodio_', () => {
      it('should make a POST request to the logistics filter endpoint', () => {
        getAvailableLogisticsFromPodio_('Keys', 'Athens');
        expect(UrlFetchApp.fetch).toHaveBeenCalledWith(
          'https://api.podio.com/item/app/LOGISTICS_APP_ID/filter',
          expect.any(Object)
        );
      });
    });

    describe('assignLogisticsInPodio_', () => {
      it('should make a PUT request to the logistics item endpoint', () => {
        assignLogisticsInPodio_('item456', 'intern@test.com');
        expect(UrlFetchApp.fetch).toHaveBeenCalledWith(
          'https://api.podio.com/item/item456',
          expect.objectContaining({ method: 'put' })
        );
      });
    });

    describe('getAssignedLogisticsFromPodio_', () => {
      it('should filter logistics items by the assigned intern email', () => {
        getAssignedLogisticsFromPodio_('intern@test.com');
        expect(UrlFetchApp.fetch).toHaveBeenCalledWith(
          'https://api.podio.com/item/app/LOGISTICS_APP_ID/filter',
          expect.objectContaining({
            payload: JSON.stringify({
              filters: { 'LOGISTICS_ASSIGNED_TO_FIELD_ID': ['intern@test.com'] }
            })
          })
        );
      });
    });

    // --- Test Suite for the private podioApiRequest_ helper ---
    describe('podioApiRequest_ (indirect tests)', () => {
      it('should return null and log an error on a non-2xx response code', () => {
        mockFetchResponse.getResponseCode.mockReturnValue(404);
        mockFetchResponse.getContentText.mockReturnValue('Not Found');

        const result = getAvailableDeviceFromPodio_('Laptop', 'Berlin');

        expect(result).toBeNull();
        expect(console.error).toHaveBeenCalledWith('Podio API Error: 404 - Not Found');
      });

      it('should return null and log an error if UrlFetchApp.fetch throws', () => {
        const error = new Error('DNS error');
        UrlFetchApp.fetch.mockImplementation(() => { throw error; });

        const result = getAvailableDeviceFromPodio_('Laptop', 'Berlin');

        expect(result).toBeNull();
        expect(console.error).toHaveBeenCalledWith('Error fetching data from Podio API:', error);
      });
    });
  });

  // =================================================================
  // Test Suite for generateDocFromTemplate_
  // =================================================================
  describe('generateDocFromTemplate_', () => {
    // Define variables for the mocks in the suite's scope.
    let mockBody, mockDoc, mockOutputBlob, mockTempFile, mockTemplateFile, mockTemplateFolder;

    // Before each test, completely re-initialize all mocks from scratch.
    // This is the most robust way to prevent mock state from leaking between tests.
    beforeEach(() => {
      mockBody = { replaceText: jest.fn() };
      mockDoc = { getBody: jest.fn().mockReturnValue(mockBody), saveAndClose: jest.fn() };
      mockOutputBlob = {
        setName: jest.fn(),
        getName: jest.fn().mockReturnValue('output.pdf'),
      };
      mockTempFile = {
        getId: jest.fn().mockReturnValue('temp-doc-id-123'),
        getAs: jest.fn().mockReturnValue(mockOutputBlob),
        setTrashed: jest.fn(),
      };
      mockTemplateFile = { makeCopy: jest.fn().mockReturnValue(mockTempFile) };
      mockTemplateFolder = { getFilesByName: jest.fn().mockReturnValue(mockIterator([mockTemplateFile])) };

      // Set up the global mocks that point to the fresh objects for each test.
      DriveApp.getFoldersByName.mockReturnValue(mockIterator([mockTemplateFolder]));
      DocumentApp.openById.mockReturnValue(mockDoc);
    });

    // Green Case: Everything works as expected
    it('should generate a document, replace placeholders, and return a blob', () => {
      const placeholders = { '{{name}}': 'John Doe', '{{date}}': '2025-08-02' };
      const result = generateDocFromTemplate_('template', 'OutputDoc', placeholders, 'application/pdf');

      expect(mockTemplateFile.makeCopy).toHaveBeenCalledWith('tmp_OutputDoc', mockTemplateFolder);
      expect(mockBody.replaceText).toHaveBeenCalledWith('{{name}}', 'John Doe');
      expect(mockDoc.saveAndClose).toHaveBeenCalled();
      expect(mockTempFile.getAs).toHaveBeenCalledWith('application/pdf');
      expect(mockOutputBlob.setName).toHaveBeenCalledWith('OutputDoc.pdf');
      expect(mockTempFile.setTrashed).toHaveBeenCalledWith(true);
      expect(result).toBe(mockOutputBlob);
    });

    // Red Case: Templates folder not found
    it('should return null and log an error if the templates folder is not found', () => {
      // ARRANGE: Override the mock just for this test.
      DriveApp.getFoldersByName.mockReturnValue(mockIterator([]));
      
      const result = generateDocFromTemplate_('t', 'o', {}, 'application/pdf');
      
      expect(result).toBeNull();
      expect(console.error).toHaveBeenCalledWith('Failed to generate document from template "t": Templates folder "templates_onboarding_bachelor_thesis" not found.');
    });

    // Red Case: Template file not found
    it('should return null and log an error if the template file is not found', () => {
      // ARRANGE: Override the mock just for this test.
      mockTemplateFolder.getFilesByName.mockReturnValue(mockIterator([]));
      
      const result = generateDocFromTemplate_('nonexistent', 'o', {}, 'application/pdf');
      
      expect(result).toBeNull();
      expect(console.error).toHaveBeenCalledWith('Failed to generate document from template "nonexistent": Template file "nonexistent" not found.');
    });

    // Red Case: A Google Apps Script service fails
    it('should return null and log an error if a service call fails', () => {
      const apiError = new Error('API daily limit exceeded.');
      mockTemplateFile.makeCopy.mockImplementation(() => {
        throw apiError;
      });

      const result = generateDocFromTemplate_('template', 'OutputDoc', {}, 'application/pdf');

      expect(result).toBeNull();
      expect(console.error).toHaveBeenCalledWith('Failed to generate document from template "template": API daily limit exceeded.');
    });

    // Edge Case: No placeholders provided
    it('should succeed without calling replaceText if placeholders object is empty', () => {
      const result = generateDocFromTemplate_('template', 'OutputDoc', {}, 'application/pdf');

      expect(mockBody.replaceText).not.toHaveBeenCalled();
      // This will now pass because the mocks were completely reset by beforeEach.
      expect(result).toBe(mockOutputBlob);
    });
  });

  // =================================================================
  // Test Suite for sendEmailFromTemplate_
  // =================================================================
  describe('sendEmailFromTemplate_', () => {
    // Define stable mock objects for the dependency chain.
    let mockSubjectParagraph, mockDocBody, mockDoc, mockTemplateFile, mockEmailTemplateFolder, mockRootTemplateFolder;

    // Before each test, completely re-initialize all mocks to a default successful state.
    beforeEach(() => {
      mockSubjectParagraph = { getText: jest.fn().mockReturnValue('Subject: Welcome {{name}}') };
      mockDocBody = {
        getParagraphs: jest.fn().mockReturnValue([mockSubjectParagraph]),
        getText: jest.fn().mockReturnValue('Subject: Welcome {{name}}\n\nHello {{name}},\nThis is the body.'),
      };
      mockDoc = { getBody: jest.fn().mockReturnValue(mockDocBody) };
      mockTemplateFile = { getId: jest.fn().mockReturnValue('email-template-id-123') };
      mockEmailTemplateFolder = { getFilesByName: jest.fn().mockReturnValue(mockIterator([mockTemplateFile])) };
      mockRootTemplateFolder = {
        getFoldersByName: jest.fn().mockReturnValue(mockIterator([mockEmailTemplateFolder])),
        createFolder: jest.fn().mockReturnValue(mockEmailTemplateFolder), // For the _getOrCreateFolder helper
      };

      // Set up the global mocks to point to the fresh objects for each test.
      DriveApp.getFoldersByName.mockReturnValue(mockIterator([mockRootTemplateFolder]));
      DocumentApp.openById.mockReturnValue(mockDoc);
    });

    // Green Case: Everything works as expected
    it('should find a template, replace placeholders, and send the email', () => {
      // ARRANGE
      const placeholders = { '{{name}}': 'Jane Doe' };

      // ACT
      sendEmailFromTemplate_('jane.doe@example.com', 'welcome-email', placeholders);

      // ASSERT
      expect(DriveApp.getFoldersByName).toHaveBeenCalledWith('templates_onboarding_bachelor_thesis');
      expect(mockRootTemplateFolder.getFoldersByName).toHaveBeenCalledWith('emails');
      expect(mockEmailTemplateFolder.getFilesByName).toHaveBeenCalledWith('welcome-email');
      expect(DocumentApp.openById).toHaveBeenCalledWith('email-template-id-123');

      const expectedSubject = 'Subject: Welcome Jane Doe';
      const expectedBody = 'Hello Jane Doe,\nThis is the body.';
      expect(GmailApp.sendEmail).toHaveBeenCalledWith('jane.doe@example.com', expectedSubject, expectedBody, undefined);
    });

    // Red Case: Root template folder not found
    it('should log an error if the root templates folder is not found', () => {
      // ARRANGE
      DriveApp.getFoldersByName.mockReturnValue(mockIterator([]));

      // ACT
      sendEmailFromTemplate_('test@example.com', 'test-template', {});

      // ASSERT
      expect(console.error).toHaveBeenCalledWith('Failed to send email from template "test-template": Root template folder "templates_onboarding_bachelor_thesis" not found.');
      expect(GmailApp.sendEmail).not.toHaveBeenCalled();
    });

    // Red Case: Specific email template file not found
    it('should log an error if the specific email template is not found', () => {
      // ARRANGE
      mockEmailTemplateFolder.getFilesByName.mockReturnValue(mockIterator([]));

      // ACT
      sendEmailFromTemplate_('test@example.com', 'nonexistent-template', {});

      // ASSERT
      expect(console.error).toHaveBeenCalledWith('Failed to send email from template "nonexistent-template": Email template "nonexistent-template" not found.');
      expect(GmailApp.sendEmail).not.toHaveBeenCalled();
    });

    // Red Case: A Google Apps Script service fails
    it('should log an error if a service call fails', () => {
      // ARRANGE
      const apiError = new Error('Service invoked too many times for one day: drive.');
      DocumentApp.openById.mockImplementation(() => {
        throw apiError;
      });

      // ACT
      sendEmailFromTemplate_('test@example.com', 'test-template', {});

      // ASSERT
      expect(console.error).toHaveBeenCalledWith('Failed to send email from template "test-template": Service invoked too many times for one day: drive.');
      expect(GmailApp.sendEmail).not.toHaveBeenCalled();
    });

    // Edge Case: Placeholder with special characters
    it('should correctly replace placeholders containing special regex characters', () => {
      // ARRANGE
      mockSubjectParagraph.getText.mockReturnValue('Cost: {{cost.USD}}');
      mockDocBody.getText.mockReturnValue('Cost: {{cost.USD}}\nThe total is {{cost.USD}}.');
      const placeholders = { '{{cost.USD}}': '$50.00' };

      // ACT
      sendEmailFromTemplate_('test@example.com', 'cost-template', placeholders);

      // ASSERT
      const expectedSubject = 'Cost: $50.00';
      const expectedBody = 'The total is $50.00.';
      expect(GmailApp.sendEmail).toHaveBeenCalledWith('test@example.com', expectedSubject, expectedBody, undefined);
    });
  });
});
