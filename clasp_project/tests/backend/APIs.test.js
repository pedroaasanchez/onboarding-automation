// Import the module we are testing.
const APIs = require("../../src/backend/APIs");

// Mock the global Google Workspace services before any tests run.
global.GmailApp = {
  sendEmail: jest.fn(),
};
global.DriveApp = {
  getFoldersByName: jest.fn(),
};
global.CalendarApp = {
  getCalendarById: jest.fn(),
};

// =========================================================================
// TEST SUITE: sendEmail_
// =========================================================================
describe('sendEmail_', () => {
  beforeEach(() => jest.clearAllMocks());

  // --- GREEN TEST: Successful Send ---
  it('should call GmailApp.sendEmail with the correct arguments', () => {
    // ARRANGE
    const recipient = 'test@example.com';
    const subject = 'Test Subject';
    const body = 'Test Body';

    // ACT
    APIs.sendEmail_(recipient, subject, body);

    // ASSERT
    expect(GmailApp.sendEmail).toHaveBeenCalledTimes(1);
    expect(GmailApp.sendEmail).toHaveBeenCalledWith(recipient, subject, body);
  });
});


// =========================================================================
// TEST SUITE: saveFileToDrive_
// =========================================================================
describe('saveFileToDrive_', () => {
  let mockFile, mockCaseFolder, mockRootFolder;

  beforeEach(() => {
    jest.clearAllMocks();

    // Set up a detailed chain of mocks to simulate the DriveApp folder structure.
    mockFile = { getId: () => 'mock_file_id_123' };
    mockCaseFolder = { 
      createFile: jest.fn(() => mockFile),
      // Add a mock for getFoldersByName here as well for consistency
      getFoldersByName: jest.fn(), 
    };
    mockRootFolder = {
      getFoldersByName: jest.fn(),
      createFolder: jest.fn(() => mockCaseFolder),
    };
  });

  // --- GREEN TEST: Folder Exists ---
  it('should save a file to an existing case folder', () => {
    // ARRANGE
    const caseId = 'C-123';
    const fileBlob = { name: 'contract.pdf' };
    
    // Simulate finding the root folder
    DriveApp.getFoldersByName.mockReturnValue({ hasNext: () => true, next: () => mockRootFolder });
    // Simulate finding the case folder within the root folder
    mockRootFolder.getFoldersByName.mockReturnValue({ hasNext: () => true, next: () => mockCaseFolder });

    // ACT
    const fileId = APIs.saveFileToDrive_(caseId, fileBlob);

    // ASSERT
    expect(DriveApp.getFoldersByName).toHaveBeenCalledWith('Onboarding Cases');
    expect(mockRootFolder.getFoldersByName).toHaveBeenCalledWith(caseId);
    expect(mockRootFolder.createFolder).not.toHaveBeenCalled(); // Should NOT create a new folder
    expect(mockCaseFolder.createFile).toHaveBeenCalledWith(fileBlob);
    expect(fileId).toBe('mock_file_id_123');
  });

  // --- EDGE CASE: Folder Does Not Exist ---
  it('should create a new case folder if one does not exist', () => {
    // ARRANGE
    const caseId = 'C-456';
    const fileBlob = { name: 'agreement.pdf' };

    // Simulate finding the root folder
    DriveApp.getFoldersByName.mockReturnValue({ hasNext: () => true, next: () => mockRootFolder });
    // Simulate NOT finding the case folder
    mockRootFolder.getFoldersByName.mockReturnValue({ hasNext: () => false });

    // ACT
    const fileId = APIs.saveFileToDrive_(caseId, fileBlob);

    // ASSERT
    expect(mockRootFolder.createFolder).toHaveBeenCalledWith(caseId); // Should CREATE a new folder
    expect(mockCaseFolder.createFile).toHaveBeenCalledWith(fileBlob);
    expect(fileId).toBe('mock_file_id_123');
  });

  // --- RED TEST: Root Folder Not Found ---
  it('should return null if the root "Onboarding Cases" folder is not found', () => {
    // ARRANGE
    // Simulate NOT finding the root folder
    DriveApp.getFoldersByName.mockReturnValue({ hasNext: () => false });

    // ACT
    const fileId = APIs.saveFileToDrive_('C-789', {});

    // ASSERT
    expect(fileId).toBeNull();
    expect(mockRootFolder.getFoldersByName).not.toHaveBeenCalled();
  });
});


// =========================================================================
// TEST SUITE: createCalendarEvent_
// =========================================================================
describe('createCalendarEvent_', () => {
  let mockCalendar;

  beforeEach(() => {
    jest.clearAllMocks();
    mockCalendar = { createAllDayEvent: jest.fn() };
  });

  // --- GREEN TEST: Successful Creation ---
  it('should create an all-day event in the correct calendar', () => {
    // ARRANGE
    const email = 'test@example.com';
    const title = 'Test Event';
    const date = new Date('2025-12-01');
    CalendarApp.getCalendarById.mockReturnValue(mockCalendar);

    // ACT
    APIs.createCalendarEvent_(email, title, date);

    // ASSERT
    expect(CalendarApp.getCalendarById).toHaveBeenCalledWith(email);
    expect(mockCalendar.createAllDayEvent).toHaveBeenCalledWith(title, date);
  });

  // --- RED TEST: Calendar Not Found ---
  it('should not throw an error and do nothing if the calendar is not found', () => {
    // ARRANGE
    // Simulate CalendarApp returning null for a non-existent calendar
    CalendarApp.getCalendarById.mockReturnValue(null);

    // ACT & ASSERT
    // We expect the function to run without crashing.
    expect(() => APIs.createCalendarEvent_('bad@email.com', 'title', new Date())).not.toThrow();
    // And we expect that no attempt was made to create an event.
    expect(mockCalendar.createAllDayEvent).not.toHaveBeenCalled();
  });
});
