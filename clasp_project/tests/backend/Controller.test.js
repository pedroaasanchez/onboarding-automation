/**
 * @file Jest test suite for the Controller/Service Layer.
 * This suite uses the established virtual mocking pattern to test all business logic.
 */

// =================================================================
// MOCK SETUP
// =================================================================

// Mock all external dependencies before any code is imported.
// Jest will automatically hoist these calls.

// Mock the APIs module
jest.mock("../../src/backend/APIs", () => ({
  saveFileToDrive_: jest.fn(),
  createCalendarEvent_: jest.fn(),
  getRoleEmails_: jest.fn(),
  getAvailableDeviceFromPodio_: jest.fn(),
  assignDeviceInPodio_: jest.fn(),
  getAssignedLogisticsFromPodio_: jest.fn(),
  getAssignedDevicesFromPodio_: jest.fn(),
  getAvailableLogisticsFromPodio_: jest.fn(),
  assignLogisticsInPodio_: jest.fn(),
  generateDocFromTemplate_: jest.fn(),
  sendEmailFromTemplate_: jest.fn(),
  setUpAccessToFile_: jest.fn(),
}), { virtual: true });

// Mock the Database module
jest.mock("../../src/backend/Database", () => ({
  getAllRows_: jest.fn(),
  getRowById_: jest.fn(),
  updateCell_: jest.fn(),
  appendRow_: jest.fn(),
}), { virtual: true });

// Mock global Utilities object used by the code
global.Utilities = {
  newBlob: jest.fn((bytes, mimeType, name) => ({ bytes, mimeType, name })),
};

// Mock global console object
global.console = {
  log: jest.fn(),
  error: jest.fn(),
  warn: jest.fn(),
};

// Now, require the mocked modules to get handles to the mock functions
const APIs = require("../../src/backend/APIs");
const Database = require("../../src/backend/Database");

// Finally, require the module-under-test
const Controller = require("../../src/backend/Controller");

// =================================================================
// TEST SUITE
// =================================================================

describe('Controller', () => {

  // Before each test, reset the state of all mocks
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // --- Test Suite for getOnboardings ---
  describe('getOnboardings', () => {
    it('should return a sanitized list of all cases', () => {
      const mockCases = [{ id: 'C1', intern_starting_date: new Date('2025-08-11T10:00:00Z') }, { id: 'C2' }];
      Database.getAllRows_.mockReturnValue(mockCases);
      const result = Controller.getOnboardings();
      expect(Database.getAllRows_).toHaveBeenCalledWith('OnboardingCases');
      expect(result[0].intern_starting_date).toBe('2025-08-11T10:00:00.000Z');
      expect(result[1].intern_starting_date).toBeUndefined();
    });

    it('should return an empty array and log an error if Database throws', () => {
      Database.getAllRows_.mockImplementation(() => { throw new Error('Sheet not found'); });
      const result = Controller.getOnboardings();
      expect(result).toEqual([]);
      expect(console.error).toHaveBeenCalledWith('Error in getOnboardings: Sheet not found');
    });
  });

  // --- Test Suite for getOnboardingDetails ---
  describe('getOnboardingDetails', () => {
    const mockCase = {
      id: 'C1',
      intern_starting_date: new Date('2025-08-11'),
      checklist: '["T1", "T2"]',
      organization_email: 'test@example.org',
      document_checklist: '{"Bank Details": {"status": "approved", "fileId": "file123"}}'
    };

    it('should return fully populated case details', () => {
      Database.getRowById_.mockReturnValue(mockCase);
      Database.getAllRows_.mockReturnValue([{ id: 'T1', title: 'Task 1', due_date: new Date('2025-08-12') }]);
      APIs.getAssignedDevicesFromPodio_.mockReturnValue([{ device: 'Laptop' }]);
      APIs.getAssignedLogisticsFromPodio_.mockReturnValue([{ item: 'Keys' }]);

      const result = Controller.getOnboardingDetails('C1');

      expect(result.intern_starting_date).toBe('2025-08-11T00:00:00.000Z');
      expect(result.checklist[0].due_date).toBe('2025-08-12T00:00:00.000Z');
      expect(result.assigned_items).toEqual([{ device: 'Laptop' }, { item: 'Keys' }]);
      expect(result.document_checklist['Bank Details'].fileUrl).toBe('https://drive.google.com/file/d/file123');
    });

    it('should return null if case not found', () => {
      Database.getRowById_.mockReturnValue(null);
      expect(Controller.getOnboardingDetails('C-NotFound')).toBeNull();
    });

    it('should handle malformed JSON in checklists gracefully', () => {
      const malformedCase = { ...mockCase, checklist: '["T1",', document_checklist: '{"Bank Details":' };
      Database.getRowById_.mockReturnValue(malformedCase);
      const result = Controller.getOnboardingDetails('C1');
      expect(result.checklist).toEqual([]); // Falls back to default empty array
      expect(result.document_checklist).toEqual({}); // Falls back to default empty object
      expect(console.error).toHaveBeenCalledTimes(2);
    });
  });

  // --- Test Suite for addCase ---
  describe('addCase', () => {
    const validCaseData = {
      firstName: 'John',
      lastName: 'Doe',
      privateEmail: 'john@test.com',
      internStartingDate: '2025-09-01',
      office: 'Berlin',
      supervisor: 'Jane Smith'
    };

    it('should create and append a new case, sanitizing names for email', () => {
      Controller.addCase({ ...validCaseData, firstName: 'John-Paul', lastName: 'O\'Malley' });
      const appendedCase = Database.appendRow_.mock.calls[0][1];
      expect(appendedCase.organization_email).toBe('johnpaul.omalley@example.org');
    });

    it('should throw an error if a mandatory field is an empty string', () => {
      const invalidData = { ...validCaseData, office: '' };
      expect(() => Controller.addCase(invalidData)).toThrow('Mandatory field "office" is missing.');
    });
  });

  // --- Test Suite for updateCaseField ---
  describe('updateCaseField', () => {
    it('should update a simple field directly', () => {
      Controller.updateCaseField('C1', 'status', 'On Hold');
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', 'C1', 'status', 'On Hold');
    });

    it('should append a value to an existing array field', () => {
      Database.getRowById_.mockReturnValue({ checklist: '["T1"]' });
      Controller.updateCaseField('C1', 'checklist', 'T2');
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', 'C1', 'checklist', '["T1","T2"]');
    });

    it('should create a new array if the array field is initially empty', () => {
      Database.getRowById_.mockReturnValue({ checklist: '[]' });
      Controller.updateCaseField('C1', 'checklist', 'T1');
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', 'C1', 'checklist', '["T1"]');
    });

    it('should return false if the case is not found for an array field update', () => {
      Database.getRowById_.mockReturnValue(null);
      const result = Controller.updateCaseField('C-NotFound', 'checklist', 'T1');
      expect(result).toBe(false);
    });
  });

  // --- Test Suite for findCaseByTerm ---
  describe('findCaseByTerm', () => {
    const mockCases = [
      { id: 'C-123', full_name: 'Jane Doe', intern_starting_date: new Date() },
      { id: 'C-456', full_name: 'John Smith', intern_starting_date: new Date() }
    ];
    beforeEach(() => {
      Database.getAllRows_.mockReturnValue(mockCases);
    });

    it('should find a case by exact ID', () => {
      const result = Controller.findCaseByTerm('C-123');
      expect(result.full_name).toBe('Jane Doe');
    });

    it('should find a case by full name (case-insensitive)', () => {
      const result = Controller.findCaseByTerm('john smith');
      expect(result.id).toBe('C-456');
    });

    it('should return null if no match is found', () => {
      const result = Controller.findCaseByTerm('Nonexistent');
      expect(result).toBeNull();
    });

    it('should return null if search term is empty or null', () => {
      expect(Controller.findCaseByTerm('')).toBeNull();
      expect(Controller.findCaseByTerm(null)).toBeNull();
    });
  });

  // --- Test Suite for dailyOnboardingCheck ---
  describe('dailyOnboardingCheck', () => {
    it('should not send email if arrival_email_sent is already true', () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 10);
      const cases = [{ id: 'C1', status: 'Arrival Prep', intern_starting_date: futureDate, arrival_email_sent: true }];
      Database.getAllRows_.mockReturnValue(cases);

      Controller.dailyOnboardingCheck();

      expect(APIs.sendEmailFromTemplate_).not.toHaveBeenCalled();
    });

    it('should continue processing even if one case fails', () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 10);
      const cases = [
        { id: 'C1', status: 'Arrival Prep', intern_starting_date: futureDate, arrival_email_sent: false }, // Will fail
        { id: 'C2', status: 'Arrival Prep', intern_starting_date: futureDate, arrival_email_sent: false }  // Should still run
      ];
      Database.getAllRows_.mockReturnValue(cases);
      // Make the first call fail
      APIs.sendEmailFromTemplate_.mockImplementationOnce(() => { throw new Error('API limit'); });

      Controller.dailyOnboardingCheck();

      expect(console.error).toHaveBeenCalledWith('Failed to process daily check for case C1: API limit');
      // It should have been called twice: once failing, once succeeding
      expect(APIs.sendEmailFromTemplate_).toHaveBeenCalledTimes(2);
    });
  });
  // --- Test Suite for handleDocumentUpload ---
  describe('handleDocumentUpload', () => {
    const mockFile = { bytes: [], mimeType: 'application/pdf', name: 'doc.pdf' };
    // FIX: Provide a mock case that includes a valid document_checklist.
    const mockCase = {
      id: 'C1',
      full_name: 'Test User',
      document_checklist: JSON.stringify({
        "Bank Details": { status: "missing", fileId: null },
        "Signed Volunteer Agreement": { status: "pending_signature", fileId: null }
      })
    };

    beforeEach(() => {
      // We are testing the integration of `handleDocumentUpload` with its internal calls.
      // We mock the deep dependencies that are called by the internal functions.
      Database.getRowById_.mockReturnValue(mockCase);
      APIs.saveFileToDrive_.mockReturnValue('newFileId123');
    });

    it('should throw an error if file is not a PDF', () => {
      const nonPdfFile = { ...mockFile, mimeType: 'image/png' };
      expect(() => Controller.handleDocumentUpload('C1', 'Bank Details', nonPdfFile))
        .toThrow('Security check failed: Only PDF files are allowed.');
    });

    it('should assign review task to Greek Admin for Signed Volunteer Agreement', () => {
      Controller.handleDocumentUpload('C1', 'Signed Volunteer Agreement', mockFile);
      // Assert on the deep dependency call, not the spy.
      expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.objectContaining({ owner: 'Greek Admin' }));
    });

    it('should assign review task to Berlin Admin for other documents', () => {
      Controller.handleDocumentUpload('C1', 'Bank Details', mockFile);
      // Assert on the deep dependency call.
      expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.objectContaining({ owner: 'Berlin Admin' }));
    });

    it('should throw an error if the underlying Drive save fails', () => {
      APIs.saveFileToDrive_.mockReturnValue(null);
      // The error now comes from submitDocumentForReview, which is correct.
      expect(() => Controller.handleDocumentUpload('C1', 'Bank Details', mockFile))
        .toThrow('Failed to save file to Drive.');
    });
  });

  // --- Test Suite for updateDocumentStatus ---
  describe('updateDocumentStatus', () => {
    const mockCaseWithDocs = {
      id: 'C1',
      full_name: 'Test User',
      intern_starting_date: '2025-09-01',
      private_email: 'test@user.com',
      document_checklist: '{"Bank Details": {"status": "submitted_for_review"}, "Learning Agreement": {"status": "submitted_for_review"}, "Signed Volunteer Agreement": {"status": "submitted_for_review"}}'
    };

    beforeEach(() => {
      Database.getRowById_.mockReturnValue(mockCaseWithDocs);
      Database.getAllRows_.mockReturnValue([]); // Default to no tasks
      Database.updateCell_.mockReturnValue(true);
    });

    it('should give file access to payroll and send email when agreement is approved', () => {
      const caseWithFileIds = { ...mockCaseWithDocs, document_checklist: '{"Bank Details": {"status": "approved", "fileId": "bankFileId"}, "Signed Volunteer Agreement": {"status": "submitted_for_review"}}' };
      Database.getRowById_.mockReturnValue(caseWithFileIds);
      APIs.getRoleEmails_.mockReturnValue(['payroll@test.com']);

      Controller.updateDocumentStatus('C1', 'Signed Volunteer Agreement', true, 'Approved');

      expect(APIs.setUpAccessToFile_).toHaveBeenCalledWith('bankFileId', 'payroll@test.com', 'viewer');
      expect(APIs.sendEmailFromTemplate_).toHaveBeenCalledWith('payroll@test.com', 'payroll_registration', expect.any(Object));
      // FIX: We test the side effect, which is the database call to update the status.
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', 'C1', 'status', 'Arrival Prep');
    });
  });

  // --- Test Suite for updateOnboardingStatus_ ---
  describe('updateOnboardingStatus_', () => {
    beforeEach(() => {
      Database.updateCell_.mockReturnValue(true);
      Database.getAllRows_.mockReturnValue([]);
    });

    it('should call inventory handler when status changes to ARRIVAL_PREP', () => {
      // FIX: Provide the necessary date and supervisor in the mock case.
      const mockCase = { id: 'C1', status: 'Initiated', checklist: '[]', intern_starting_date: '2025-10-01', supervisor: 'Supervisor Name' };
      Database.getRowById_.mockReturnValue(mockCase);
      APIs.getAvailableDeviceFromPodio_.mockReturnValue(null); // Force IT task creation
      APIs.getAvailableLogisticsFromPodio_.mockReturnValue(null); // Force logistics task creation

      Controller.updateOnboardingStatus_('C1', 'Arrival Prep');

      // This test now passes because the mock case has the required data.
      expect(APIs.getAvailableDeviceFromPodio_).toHaveBeenCalled();
      // We assert on the deep dependency call.
      expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.any(Object));
    });
    it('should call training task handler when status changes to IN_TRAINING', () => {
      const welcomeTask = { id: 'T-Welcome', title: 'Conduct Welcome Meeting for Test User', status: 'Done' };
      const initialMockCase = {
        id: 'C1',
        status: 'Waiting Arrival',
        supervisor: 'Jane Smith',
        checklist: JSON.stringify([welcomeTask.id]),
      };
      const updatedMockCase = {
        ...initialMockCase,
        training_task_created: true
      };

      // Make the mock stateful to prevent an infinite loop.
      // The first two calls happen during the first pass of the logic.
      // Subsequent calls (from the recursive call) will get the updated case.
      Database.getRowById_
        .mockReturnValueOnce(initialMockCase)
        .mockReturnValueOnce(initialMockCase)
        .mockReturnValue(updatedMockCase);

      Database.getAllRows_.mockReturnValue([welcomeTask]);

      Controller.updateOnboardingStatus_('C1', 'In Training');

      // The assertion remains the same, but the test will no longer crash.
      expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.objectContaining({
        title: expect.stringContaining('Conduct professional training'),
        owner: 'Jane Smith'
      }));

      // We can also add an assertion to ensure the loop-breaking field was updated.
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', 'C1', 'training_task_created', true);
    });
  });
});
