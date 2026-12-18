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

// Mock the new Config.js dependency
jest.mock("../../src/backend/Config", () => ({
  Config: {
    GROUP_EMAILS: {
      PAYROLL: 'payroll@example.com',
      IT_ADMIN: 'it@example.com',
      BERLIN_ADMIN: 'berlin@example.com',
      GREEK_ADMIN: 'greece@example.com',
      getSupervisorGroup: (office) => office ? `supervisors-${office}@example.com` : null,
    }
  }
}), { virtual: true });

// Mock the Auth module. By default the caller is an admin; tests in the
// "authorization" suite change that.
jest.mock("../../src/backend/Auth", () => {
  const ACCESS_DENIED_MESSAGE = 'Access denied: you are not authorized to perform this action.';
  const auth = {
    ACCESS_DENIED_MESSAGE,
    isUserAuthorized_: jest.fn(() => true),
    isCaseOwner_: jest.fn(() => false),
    requireSignedInUser_: jest.fn(() => 'admin@example.com'),
  };
  auth.requireAdmin_ = jest.fn(() => {
    if (!auth.isUserAuthorized_()) throw new Error(ACCESS_DENIED_MESSAGE);
  });
  auth.requireTriggerOrAdmin_ = jest.fn(() => {
    if (!auth.isUserAuthorized_()) throw new Error(ACCESS_DENIED_MESSAGE);
  });
  return auth;
}, { virtual: true });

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
const { Config } = require("../../src/backend/Config");
const Auth = require("../../src/backend/Auth");

// Finally, require the module-under-test
const Controller = require("../../src/backend/Controller");

// =================================================================
// TEST SUITE
// =================================================================

describe('Controller', () => {

  // Before each test, reset the state of all mocks
  beforeEach(() => {
    jest.clearAllMocks();

    Auth.isUserAuthorized_.mockReturnValue(true);
    Auth.isCaseOwner_.mockReturnValue(false);
    Auth.requireSignedInUser_.mockImplementation(() => 'admin@example.com');

    APIs.sendEmailFromTemplate_.mockImplementation(() => { });
    Database.appendRow_.mockImplementation(() => true);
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

    it('should handle cases with no organization email gracefully', () => {
      // ARRANGE: Create a mock case that is missing the organization_email property.
      const mockCaseWithoutEmail = {
        id: 'C1',
        intern_starting_date: new Date('2025-08-11'),
        checklist: '[]',
        organization_email: null, // Explicitly null
        document_checklist: '{}'
      };
      Database.getRowById_.mockReturnValue(mockCaseWithoutEmail);

      // ACT
      const result = Controller.getOnboardingDetails('C1');

      // ASSERT
      // 1. Verify that assigned_items is an empty array as per the 'else' block.
      expect(result.assigned_items).toEqual([]);
      // 2. Verify that because the email was missing, no calls were made to Podio.
      expect(APIs.getAssignedDevicesFromPodio_).not.toHaveBeenCalled();
      expect(APIs.getAssignedLogisticsFromPodio_).not.toHaveBeenCalled();
    });

    it('should return null and log an error if a database call fails', () => {
      // ARRANGE: Make one of the internal function calls throw an error.
      const dbError = new Error('Database query failed');
      Database.getRowById_.mockImplementation(() => {
        throw dbError;
      });

      // ACT
      const result = Controller.getOnboardingDetails('C-Error');

      // ASSERT
      // 1. Verify the function returns null as per the 'catch' block.
      expect(result).toBeNull();
      // 2. Verify that the specific error message was logged.
      expect(console.error).toHaveBeenCalledWith('Error in getOnboardingDetails for caseId C-Error: Database query failed');
    });

    it('should log a critical error but continue loading if Podio fetch fails', () => {
      // ARRANGE
      const localMockCase = {
        id: 'C1',
        organization_email: 'test@example.org',
        document_checklist: '{"Bank Details": {"status": "approved", "fileId": "file123"}}'
      };
      Database.getRowById_.mockReturnValue(localMockCase);
      Database.getAllRows_.mockReturnValue([]); // No tasks for this test

      const podioError = new Error('Podio API is offline');
      // Simulate that one of the Podio API calls throws an error.
      APIs.getAssignedDevicesFromPodio_.mockImplementation(() => {
        throw podioError;
      });

      // ACT
      const result = Controller.getOnboardingDetails('C1');

      // ASSERT
      // 1. Verify that the specific CRITICAL error message was logged.
      expect(console.error).toHaveBeenCalledWith('CRITICAL: Failed to fetch data from Podio API for case C1. Error: Podio API is offline. The page will load without inventory data.');

      // 2. Verify that the function did not fail completely and still returned the case object.
      expect(result).not.toBeNull();

      // 3. Verify that the assigned_items property was set to an empty array as a fallback.
      expect(result.assigned_items).toEqual([]);

      // 4. Verify that other parts of the function (like processing documents) still completed.
      expect(result.document_checklist['Bank Details'].fileUrl).toBeDefined();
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
    const caseId = 'C1'; // Define caseId for the whole suite
    const mockFile = { bytes: [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37], mimeType: 'application/pdf', name: 'doc.pdf' };
    const mockCase = {
      id: caseId,
      full_name: 'Test User',
      document_checklist: JSON.stringify({
        "Bank Details": { status: "missing", fileId: null },
        "Signed Volunteer Agreement": { status: "pending_signature", fileId: null }
      })
    };

    beforeEach(() => {
      Database.getRowById_.mockReturnValue(mockCase);
      APIs.saveFileToDrive_.mockReturnValue('newFileId123');
    });

    it('should throw an error if file is not a PDF', () => {
      const nonPdfFile = { ...mockFile, mimeType: 'image/png' };
      expect(() => Controller.handleDocumentUpload(caseId, 'Bank Details', nonPdfFile))
        .toThrow('Security check failed: Only PDF files are allowed.');
    });

    it('should reject a file labelled as PDF that lacks the PDF signature', () => {
      const fakePdf = { ...mockFile, bytes: [0x3c, 0x68, 0x74, 0x6d, 0x6c] }; // "<html"
      expect(() => Controller.handleDocumentUpload(caseId, 'Bank Details', fakePdf))
        .toThrow('Security check failed: Only PDF files are allowed.');
      expect(APIs.saveFileToDrive_).not.toHaveBeenCalled();
    });

    it('should reject files larger than 10 MB', () => {
      const bigPdf = { ...mockFile, bytes: { length: 10 * 1024 * 1024 + 1 } };
      expect(() => Controller.handleDocumentUpload(caseId, 'Bank Details', bigPdf))
        .toThrow('Security check failed: File is larger than 10 MB.');
      expect(APIs.saveFileToDrive_).not.toHaveBeenCalled();
    });

    it('should assign review task to Greek Admin for Signed Volunteer Agreement', () => {
      Controller.handleDocumentUpload(caseId, 'Signed Volunteer Agreement', mockFile);
      expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.objectContaining({ owner: 'Greek Admin' }));
    });

    it('should assign review task to Berlin Admin for other documents', () => {
      Controller.handleDocumentUpload(caseId, 'Bank Details', mockFile);
      expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.objectContaining({ owner: 'Berlin Admin' }));
    });

    it('should throw an error if the underlying submission fails', () => {
      // ARRANGE
      // Simulate a failure in the deeper dependency, which causes submitDocumentForReview to return null.
      APIs.saveFileToDrive_.mockReturnValue(null);

      // ACT & ASSERT
      // The test now correctly expects the error message from handleDocumentUpload itself.
      expect(() => Controller.handleDocumentUpload(caseId, 'Bank Details', mockFile))
        .toThrow('Document submission failed.');
    });
  });

  // --- Test Suite for updateDocumentStatus ---
  describe('updateDocumentStatus', () => {
    const caseId = 'C-123';
    const docName = 'Bank Details';
    const mockCase = {
      id: caseId,
      full_name: 'Jane Doe',
      private_email: 'jane.doe@example.com',
      intern_starting_date: '2025-10-01',
      document_checklist: `{"${docName}":{"status":"submitted_for_review", "fileId": "file-123"}}`
    };
    const mockReviewTask = {
      id: 'T-Review-456',
      title: `Review ${docName} for Jane Doe`,
      case_id: caseId,
      status: 'Pending'
    };
    let updateOnboardingStatusSpy;

    beforeEach(() => {
      // Mock dependencies
      Database.getRowById_.mockReturnValue(mockCase);
      Database.getAllRows_.mockReturnValue([mockReviewTask]);
      Database.updateCell_.mockReturnValue(true);
      APIs.getRoleEmails_.mockReturnValue(['payroll@example.com']);
      APIs.generateDocFromTemplate_.mockReturnValue({ /* some blob */ });

      // Reset the implementation of sendEmailFromTemplate_ before each test.
      APIs.sendEmailFromTemplate_.mockImplementation(() => { });

      // Spy on internal Controller functions
      updateOnboardingStatusSpy = jest.spyOn(Controller, 'updateOnboardingStatus').mockImplementation(() => { });
    });

    afterEach(() => {
      // Restore all spies
      jest.restoreAllMocks();
    });

    // Green Case: Approving a document and completing its task
    it('should approve a document and mark the corresponding review task as Done', () => {
      // ACT
      Controller.updateDocumentStatus(caseId, docName, true, 'Looks good');

      // ASSERT
      // 1. Verify the document checklist was updated to "approved".
      const expectedChecklist = { [docName]: { status: "approved", fileId: "file-123" } };
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'document_checklist', JSON.stringify(expectedChecklist));

      // 2. Verify that the deep dependency (updateCell_) was called to update the task's status.
      expect(Database.updateCell_).toHaveBeenCalledWith('Tasks', 'T-Review-456', 'status', 'Done');
    });

    // Green Case: Rejecting a document
    it('should reject a document, clear its fileId, and send a rejection email', () => {
      // ARRANGE
      const reason = 'Photo was blurry and unreadable.';

      // ACT
      Controller.updateDocumentStatus(caseId, docName, false, reason);

      // ASSERT
      // 1. Verify the checklist was updated to "rejected" and fileId cleared.
      const expectedChecklist = { [docName]: { status: "rejected", fileId: null } };
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'document_checklist', JSON.stringify(expectedChecklist));

      // 2. Verify the intern was notified with the correct reason.
      expect(APIs.sendEmailFromTemplate_).toHaveBeenCalledWith(
        'jane.doe@example.com',
        'document_rejection',
        expect.objectContaining({
          '{{DOCUMENT_NAME}}': docName,
          '{{REASON}}': reason,
        })
      );
    });

    // Red Case: Case not found
    it('should throw an error if the case ID does not exist', () => {
      // ARRANGE
      Database.getRowById_.mockReturnValue(null);

      // ACT & ASSERT
      expect(() => {
        Controller.updateDocumentStatus('C-NotFound', docName, true, '');
      }).toThrow('Case with ID "C-NotFound" not found.');
    });

    // Red Case: Document not in a state to be updated (e.g., already approved)
    it('should throw an error if the document is not in "submitted_for_review" status', () => {
      // ARRANGE
      const alreadyApprovedCase = {
        ...mockCase,
        document_checklist: `{"${docName}":{"status":"approved", "fileId": "file-123"}}`
      };
      Database.getRowById_.mockReturnValue(alreadyApprovedCase);

      // ACT & ASSERT
      expect(() => {
        Controller.updateDocumentStatus(caseId, docName, true, '');
      }).toThrow(`Document "${docName}" is not in a state that can be updated.`);
    });

    // Edge Case: Triggering agreement generation
    it('should call generateAndSendAgreement when the last pre-agreement document is approved', () => {
      // ARRANGE
      const checklist = {
        "Bank Details": { status: "approved", fileId: "file-123" },
        "Learning Agreement": { status: "submitted_for_review", fileId: "file-456" }
      };
      const caseReadyForAgreement = { ...mockCase, document_checklist: JSON.stringify(checklist) };
      Database.getRowById_.mockReturnValue(caseReadyForAgreement);

      // ACT
      Controller.updateDocumentStatus(caseId, 'Learning Agreement', true, 'Approved');

      // ASSERT
      // Test the side effects of the private generateAndSendAgreement_ function
      expect(APIs.generateDocFromTemplate_).toHaveBeenCalledTimes(1);
      expect(APIs.sendEmailFromTemplate_).toHaveBeenCalledWith(
        mockCase.private_email,
        'send-internship-agreement',
        expect.any(Object),
        expect.any(Object)
      );
      // It should also update the checklist to add the 'Signed Volunteer Agreement'
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'document_checklist', expect.stringContaining("pending_signature"));
    });

    // Edge Case: NOT triggering agreement generation
    it('should NOT call generateAndSendAgreement if other pre-agreement documents are not yet approved', () => {
      // ARRANGE
      const checklist = {
        "Bank Details": { status: "submitted_for_review", fileId: "file-123" },
        "Learning Agreement": { status: "submitted_for_review", fileId: "file-456" }
      };
      const caseNotReady = { ...mockCase, document_checklist: JSON.stringify(checklist) };
      Database.getRowById_.mockReturnValue(caseNotReady);

      // ACT
      Controller.updateDocumentStatus(caseId, 'Bank Details', true, 'Approved');

      // ASSERT
      // Verify the agreement generation was NOT triggered
      expect(APIs.generateDocFromTemplate_).not.toHaveBeenCalled();
    });

    // Green Case: Approving the final agreement with all data present
    it('should trigger payroll email and status update when the Signed Volunteer Agreement is approved', () => {
      // ARRANGE
      const docName = 'Signed Volunteer Agreement';
      const checklist = {
        "Bank Details": { status: "approved", fileId: "bank-file-id-789" },
        [docName]: { status: "submitted_for_review", fileId: "agreement-file-id-123" }
      };
      const caseWithAgreement = { ...mockCase, document_checklist: JSON.stringify(checklist) };
      Database.getRowById_.mockReturnValue(caseWithAgreement);
      APIs.getRoleEmails_.mockReturnValue(['payroll.dept@example.com']);

      // ACT
      Controller.updateDocumentStatus(caseId, docName, true, 'All clear');

      // ASSERT
      // 1. Verify the payroll email was sent with the correct link.
      expect(APIs.sendEmailFromTemplate_).toHaveBeenCalledWith(
        'payroll.dept@example.com',
        'payroll_registration',
        expect.objectContaining({
          '{{BANK_DOC}}': 'https://drive.google.com/file/d/bank-file-id-789'
        })
      );

      // 2. Verify that file access was granted for the bank document.
      expect(APIs.setUpAccessToFile_).toHaveBeenCalledWith('bank-file-id-789', 'payroll.dept@example.com', 'viewer');

      // 3. Verify the main onboarding status was updated by checking the deep dependency call with the correct sheet name.
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'status', 'Arrival Prep');
    });

    // Edge Case: Approving the final agreement when Bank Details are missing
    it('should send payroll email with a "not found" message if bank details are missing', () => {
      // ARRANGE
      const docName = 'Signed Volunteer Agreement';
      // This checklist is missing the 'Bank Details' document entirely.
      const checklist = {
        [docName]: { status: "submitted_for_review", fileId: "agreement-file-id-123" }
      };
      const caseWithoutBankDoc = { ...mockCase, document_checklist: JSON.stringify(checklist) };
      Database.getRowById_.mockReturnValue(caseWithoutBankDoc);
      APIs.getRoleEmails_.mockReturnValue(['payroll.dept@example.com']);

      // ACT
      Controller.updateDocumentStatus(caseId, docName, true, 'All clear');

      // ASSERT
      // 1. Verify the payroll email was still sent, but with the "not found" text.
      expect(APIs.sendEmailFromTemplate_).toHaveBeenCalledWith(
        'payroll.dept@example.com',
        'payroll_registration',
        expect.objectContaining({
          '{{BANK_DOC}}': 'Bank document not found or not uploaded.'
        })
      );

      // 2. Verify that file access was NOT called, as there was no fileId.
      expect(APIs.setUpAccessToFile_).not.toHaveBeenCalled();

      // 3. Verify the main onboarding status was still updated by checking the deep dependency call with the correct sheet name.
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'status', 'Arrival Prep');
    });

    // Red Case: PDF generation fails within the agreement handler
    it('should log an error if PDF generation fails during agreement sending', () => {
      // ARRANGE
      const checklist = {
        "Bank Details": { status: "approved", fileId: "file-123" },
        "Learning Agreement": { status: "submitted_for_review", fileId: "file-456" }
      };
      const caseReadyForAgreement = { ...mockCase, document_checklist: JSON.stringify(checklist) };
      Database.getRowById_.mockReturnValue(caseReadyForAgreement);
      // Simulate the PDF generation failing
      APIs.generateDocFromTemplate_.mockReturnValue(null);

      // ACT
      Controller.updateDocumentStatus(caseId, 'Learning Agreement', true, 'Approved');

      // ASSERT
      expect(console.error).toHaveBeenCalledWith(`Failed to generate or send agreement for case ${caseId}: PDF generation failed.`);
      expect(APIs.sendEmailFromTemplate_).not.toHaveBeenCalledWith(
        expect.any(String),
        'send-internship-agreement',
        expect.any(Object),
        expect.any(Object)
      );
    });

    // Red Case: Email sending fails within the agreement handler
    it('should log an error if sending the agreement email fails', () => {
      // ARRANGE
      const checklist = {
        "Bank Details": { status: "approved", fileId: "file-123" },
        "Learning Agreement": { status: "submitted_for_review", fileId: "file-456" }
      };
      const caseReadyForAgreement = { ...mockCase, document_checklist: JSON.stringify(checklist) };
      Database.getRowById_.mockReturnValue(caseReadyForAgreement);
      APIs.generateDocFromTemplate_.mockReturnValue({ /* some valid blob */ });
      // Simulate the email sending failing for this test only
      const emailError = new Error('Daily email quota exceeded');
      APIs.sendEmailFromTemplate_.mockImplementation(() => {
        throw emailError;
      });

      // ACT
      Controller.updateDocumentStatus(caseId, 'Learning Agreement', true, 'Approved');

      // ASSERT
      expect(console.error).toHaveBeenCalledWith(`Failed to generate or send agreement for case ${caseId}: Daily email quota exceeded`);
      expect(Database.updateCell_).not.toHaveBeenCalledWith('OnboardingCases', caseId, 'document_checklist', expect.stringContaining("pending_signature"));
    });
  });

  // --- Test Suite for updateOnboardingStatus ---
  describe('updateOnboardingStatus', () => {
    const caseId = 'C-123';
    const mockCase = {
      id: caseId,
      full_name: 'Jane Doe',
      supervisor: 'John Smith',
      intern_starting_date: '2025-10-01',
      checklist: '[]',
      arrival_email_sent: true, // Assume true for these tests
    };

    beforeEach(() => {
      // Set up default successful mocks for deep dependencies
      Database.updateCell_.mockReturnValue(true);
      Database.getRowById_.mockReturnValue(mockCase);
      Database.getAllRows_.mockReturnValue([]);
      APIs.getRoleEmails_.mockReturnValue(['stakeholder@example.com']);
    });

    // Edge Case: IN_TRAINING status but training task already exists
    it('should do nothing if the training task has already been created', () => {
      // ARRANGE
      const welcomeTask = {
        id: 'T-Welcome-789',
        title: `Conduct Welcome Meeting for ${mockCase.full_name}`,
        status: 'Done'
      };
      // This mock case already has the flag set to true.
      const caseWithTaskCreated = {
        ...mockCase,
        checklist: JSON.stringify([welcomeTask.id]),
        training_task_created: true
      };

      Database.getRowById_.mockReturnValue(caseWithTaskCreated);
      Database.getAllRows_.mockReturnValue([welcomeTask]);

      // ACT
      Controller.updateOnboardingStatus(caseId, 'In Training');

      // ASSERT
      // 1. Verify that no new task was created because the function should have returned early.
      expect(Database.appendRow_).not.toHaveBeenCalledWith('Tasks', expect.any(Object));

      // 2. Verify that `updateCell` was only called ONCE to set the initial status,
      // and not a second time to set the `training_task_created` flag again.
      expect(Database.updateCell_).toHaveBeenCalledTimes(1);
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'status', 'In Training');
    });

    // Red Case: Initial status update fails
    it('should log an error and halt if the initial status update fails', () => {
      // ARRANGE
      // Simulate the first database call failing
      Database.updateCell_.mockImplementation((sheet, id, field) => {
        if (field === 'status') return false;
        return true;
      });

      // ACT
      Controller.updateOnboardingStatus(caseId, 'Arrival Prep');

      // ASSERT
      expect(console.error).toHaveBeenCalledWith('Failed to update status to "Arrival Prep" for case C-123. Halting further action.');
      // Verify no further actions were taken
      expect(Database.getRowById_).not.toHaveBeenCalled();
    });

    // Red Case: Case not found after status update
    it('should halt gracefully if the case cannot be found after the status update', () => {
      // ARRANGE
      // The status update succeeds, but the subsequent lookup fails
      Database.getRowById_.mockReturnValue(null);

      // ACT
      Controller.updateOnboardingStatus(caseId, 'Arrival Prep');

      // ASSERT
      // Verify it logged the successful update but did not proceed further
      expect(console.log).toHaveBeenCalledWith('Status for case C-123 updated to "Arrival Prep".');
      // Verify it did not try to fetch tasks, as it had no case details
      expect(Database.getAllRows_).not.toHaveBeenCalled();
    });

    // Green Case: WAITING_ARRIVAL status
    it('should create the Welcome Meeting task when status is WAITING_ARRIVAL and all prep tasks are done', () => {
      // ARRANGE
      const prepTaskTitles = [
        `Prepare for volunteer arrival: ${mockCase.full_name}`,
        `Prepare computer for ${mockCase.full_name}`,
      ];
      const mockTasks = [
        { id: 'T-1', title: prepTaskTitles[0], status: 'Done' },
        { id: 'T-2', title: prepTaskTitles[1], status: 'Done' },
      ];
      const caseWithPrepTasks = { ...mockCase, checklist: JSON.stringify(['T-1', 'T-2']) };
      Database.getRowById_.mockReturnValue(caseWithPrepTasks);
      Database.getAllRows_.mockReturnValue(mockTasks);

      // ACT
      Controller.updateOnboardingStatus(caseId, 'Waiting Arrival');

      // ASSERT
      // 1. Verify the "Welcome Meeting" task was created
      expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.objectContaining({
        title: `Conduct Welcome Meeting for ${mockCase.full_name}`,
        owner: mockCase.supervisor,
      }));
      // 2. Verify the case was updated to prevent duplicate task creation
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'welcome_meeting_task_created', true);
      // 3. Verify the status was updated again
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'status', 'Waiting Arrival');
    });

    // Green Case: COMPLETE status
    it('should send completion notifications when status is COMPLETE and training is done', () => {
      // ARRANGE
      const trainingTask = {
        id: 'T-Train',
        title: `Conduct professional training for ${mockCase.full_name}`,
        status: 'Done'
      };
      const caseWithTrainingTask = { ...mockCase, checklist: JSON.stringify(['T-Train']) };
      Database.getRowById_.mockReturnValue(caseWithTrainingTask);
      Database.getAllRows_.mockReturnValue([trainingTask]);

      // ACT
      Controller.updateOnboardingStatus(caseId, 'Complete');

      // ASSERT
      // 1. Verify the completion email was sent to all stakeholders from the mock Config.
      const stakeholderEmails = ['payroll@example.com', 'it@example.com', 'berlin@example.com', 'greece@example.com'];
      expect(APIs.sendEmailFromTemplate_).toHaveBeenCalledTimes(stakeholderEmails.length);
      stakeholderEmails.forEach(email => {
        expect(APIs.sendEmailFromTemplate_).toHaveBeenCalledWith(
          email,
          'onboarding-complete-notification',
          expect.any(Object)
        );
      });

      // 2. Verify the status was updated.
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'status', 'Complete');
    });

    // Green Case: IN_TRAINING status
    it('should create the training task when status is IN_TRAINING and the welcome meeting is done', () => {
      // ARRANGE
      const welcomeTask = {
        id: 'T-Welcome-789',
        title: `Conduct Welcome Meeting for ${mockCase.full_name}`,
        status: 'Done'
      };
      const initialCase = {
        ...mockCase,
        checklist: JSON.stringify([welcomeTask.id]),
        // The training_task_created flag is missing initially
      };
      const updatedCase = {
        ...initialCase,
        training_task_created: true // This will be returned on the recursive call to break the loop
      };

      // Make the mock stateful: return the initial case first, then the updated one.
      Database.getRowById_
        .mockReturnValueOnce(initialCase) // For the initial call
        .mockReturnValueOnce(initialCase) // For the call inside handleTrainingTask_
        .mockReturnValue(updatedCase);   // For any subsequent recursive calls

      Database.getAllRows_.mockReturnValue([welcomeTask]);

      // ACT
      Controller.updateOnboardingStatus(caseId, 'In Training');

      // ASSERT
      // 1. Verify the "professional training" task was created.
      expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.objectContaining({
        title: `Conduct professional training for ${mockCase.full_name}`,
        owner: mockCase.supervisor,
      }));

      // 2. Verify the case was updated to prevent duplicate task creation.
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'training_task_created', true);

      // 3. Verify the status was set to IN_TRAINING (this will be called twice, once by the test and once recursively).
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'status', 'In Training');
    });

    // Edge Case: WAITING_ARRIVAL status but prep tasks are not done
    it('should NOT create a welcome meeting task if prerequisite tasks are not done', () => {
      // ARRANGE
      const mockTasks = [
        { id: 'T-1', title: `Prepare for volunteer arrival: ${mockCase.full_name}`, status: 'Pending' } // This task is not done
      ];
      const caseWithPrepTasks = { ...mockCase, checklist: JSON.stringify(['T-1']) };
      Database.getRowById_.mockReturnValue(caseWithPrepTasks);
      Database.getAllRows_.mockReturnValue(mockTasks);

      // ACT
      Controller.updateOnboardingStatus(caseId, 'Waiting Arrival');

      // ASSERT
      // Verify no new task was created
      expect(Database.appendRow_).not.toHaveBeenCalledWith('Tasks', expect.any(Object));
    });
  });

  // --- Test Suite for updateTaskStatus ---
  describe('updateTaskStatus', () => {
    // Green Case: Successful status update
    it('should call the database to update the status of a given task', () => {
      // ARRANGE: Mock the underlying database function to return true for success.
      Database.updateCell_.mockReturnValue(true);

      // ACT
      const result = Controller.updateTaskStatus('T-123', 'Done');

      // ASSERT
      // 1. Verify that the correct database function was called with the correct parameters.
      expect(Database.updateCell_).toHaveBeenCalledWith('Tasks', 'T-123', 'status', 'Done');
      expect(Database.updateCell_).toHaveBeenCalledTimes(1);
      // 2. Verify that the function returns the result from the database call.
      expect(result).toBe(true);
    });

    // Red Case: Database update fails
    it('should return false if the database update fails', () => {
      // ARRANGE: Mock the underlying database function to return false for failure.
      Database.updateCell_.mockReturnValue(false);

      // ACT
      const result = Controller.updateTaskStatus('T-456', 'Done');

      // ASSERT
      expect(result).toBe(false);
    });

    // Edge Case: newStatus is an empty string or null
    it('should pass through any string value for the status, including empty', () => {
      // ARRANGE
      Database.updateCell_.mockReturnValue(true);

      // ACT
      Controller.updateTaskStatus('T-789', '');

      // ASSERT
      // Verify it passes the empty string to the database layer without modification.
      expect(Database.updateCell_).toHaveBeenCalledWith('Tasks', 'T-789', 'status', '');
    });
  });

  // --- Test Suite for submitDocumentForReview ---
  describe('submitDocumentForReview', () => {
    const mockFileObject = { bytes: [1, 2, 3], mimeType: 'application/pdf', name: 'agreement.pdf' };
    const documentName = 'Learning Agreement';

    // Green Case: Successful submission of a missing document
    it('should save the file and update the case when the document status is valid', () => {
      // ARRANGE
      const mockCase = {
        id: 'C-123',
        document_checklist: `{"${documentName}": {"status": "missing", "fileId": null}}`
      };
      Database.getRowById_.mockReturnValue(mockCase);
      APIs.saveFileToDrive_.mockReturnValue('new-file-id-456');

      // ACT
      const result = Controller.submitDocumentForReview('C-123', documentName, mockFileObject);

      // ASSERT
      expect(APIs.saveFileToDrive_).toHaveBeenCalledWith('C-123', { bytes: [1, 2, 3], mimeType: 'application/pdf', name: 'agreement.pdf' });
      const expectedChecklist = { [documentName]: { status: "submitted_for_review", fileId: 'new-file-id-456' } };
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', 'C-123', 'document_checklist', JSON.stringify(expectedChecklist));
      expect(result).toBe('new-file-id-456');
    });

    // Red Case: Case not found
    it('should throw an error if the case ID does not exist', () => {
      // ARRANGE
      Database.getRowById_.mockReturnValue(null);

      // ACT & ASSERT
      expect(() => {
        Controller.submitDocumentForReview('C-NotFound', documentName, mockFileObject);
      }).toThrow('Case with ID "C-NotFound" not found.');
    });

    // Red Case: Document not required for the case
    it('should throw an error if the document is not in the case checklist', () => {
      // ARRANGE
      const mockCase = {
        id: 'C-123',
        document_checklist: `{"Bank Details": {"status": "missing", "fileId": null}}` // Does not contain 'Learning Agreement'
      };
      Database.getRowById_.mockReturnValue(mockCase);

      // ACT & ASSERT
      expect(() => {
        Controller.submitDocumentForReview('C-123', documentName, mockFileObject);
      }).toThrow(`"${documentName}" is not a required document for this case.`);
    });

    // Red Case: Document already submitted
    it('should throw an error if the document status is already "submitted_for_review"', () => {
      // ARRANGE
      const mockCase = {
        id: 'C-123',
        document_checklist: `{"${documentName}": {"status": "submitted_for_review", "fileId": "old-id"}}`
      };
      Database.getRowById_.mockReturnValue(mockCase);

      // ACT & ASSERT
      expect(() => {
        Controller.submitDocumentForReview('C-123', documentName, mockFileObject);
      }).toThrow(`Cannot submit "${documentName}"; current status is "submitted_for_review".`);
    });

    // Red Case: Document already approved
    it('should throw an error if the document status is "approved"', () => {
      // ARRANGE
      const mockCase = {
        id: 'C-123',
        document_checklist: `{"${documentName}": {"status": "approved", "fileId": "old-id"}}`
      };
      Database.getRowById_.mockReturnValue(mockCase);

      // ACT & ASSERT
      expect(() => {
        Controller.submitDocumentForReview('C-123', documentName, mockFileObject);
      }).toThrow(`Cannot submit "${documentName}"; current status is "approved".`);
    });

    // Red Case: Drive save fails
    it('should return null if saving the file to Drive fails', () => {
      // ARRANGE
      const mockCase = {
        id: 'C-123',
        document_checklist: `{"${documentName}": {"status": "missing", "fileId": null}}`
      };
      Database.getRowById_.mockReturnValue(mockCase);
      APIs.saveFileToDrive_.mockReturnValue(null); // Simulate failure

      // ACT
      const result = Controller.submitDocumentForReview('C-123', documentName, mockFileObject);

      // ASSERT
      expect(result).toBeNull();
    });
  });

  // --- Test Suite for addTask ---
  describe('addTask', () => {
    const caseId = 'C-123';
    const mockCase = { id: caseId, office: 'Berlin', checklist: '[]' };
    const validTaskData = { title: 'Review Agreement', owner: 'Berlin Admin', dueDate: '2025-10-01T10:00:00.000Z' };

    beforeEach(() => {
      // Mock the database calls that will be made by both addTask and its internal call to updateCaseField
      Database.getRowById_.mockReturnValue(mockCase);
      // Mock Date.now() to get a predictable task ID
      jest.spyOn(Date, 'now').mockImplementation(() => 1722855600000);
    });

    afterEach(() => {
      // Restore the original implementations
      jest.restoreAllMocks();
    });

    // Green Case: All data is valid
    it('should create a task, update the case, and send notifications for a standard owner', () => {
      // ACT
      Controller.addTask(caseId, validTaskData);

      // ASSERT
      // 1. Verify the task was created in the database with the correct data
      expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', {
        id: 'T-1722855600000',
        case_id: caseId,
        title: 'Review Agreement',
        owner: 'Berlin Admin',
        due_date: new Date('2025-10-01T10:00:00.000Z'),
        status: 'Pending',
      });

      // 2. Verify the case's checklist was updated by checking the deep dependency calls
      expect(Database.getRowById_).toHaveBeenCalledWith('OnboardingCases', caseId);
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'checklist', '["T-1722855600000"]');


      // 3. Verify notifications were sent to the correct group from the mock Config
      expect(APIs.createCalendarEvent_).toHaveBeenCalled();
      expect(APIs.sendEmailFromTemplate_).toHaveBeenCalledWith(
        'berlin@example.com', // This now correctly matches the mock Config
        'new-task-notification',
        expect.any(Object)
      );
    });

    // Red Case: Missing title
    it('should throw an error if the title is missing', () => {
      const invalidData = { ...validTaskData, title: undefined };
      expect(() => {
        Controller.addTask(caseId, invalidData);
      }).toThrow('Mandatory field for addTask: "title" is missing.');
    });

    // Red Case: Missing owner
    it('should throw an error if the owner is missing', () => {
      const invalidData = { ...validTaskData, owner: null };
      expect(() => {
        Controller.addTask(caseId, invalidData);
      }).toThrow('Mandatory field for addTask: "owner" is missing.');
    });

    // Red Case: Missing dueDate
    it('should throw an error if the dueDate is missing', () => {
      const invalidData = { ...validTaskData, dueDate: '' };
      expect(() => {
        Controller.addTask(caseId, invalidData);
      }).toThrow('Mandatory field for addTask: "dueDate" is missing.');
    });

    // Edge Case: Owner group not found
    it('should create a task but warn if the owner group is not found', () => {
      // ARRANGE:
      const mockCaseWithoutOffice = { ...mockCase, office: null };
      Database.getRowById_.mockReturnValue(mockCaseWithoutOffice);

      const taskWithUnknownOwner = { ...validTaskData, owner: 'Unknown Role' };

      // ACT
      Controller.addTask(caseId, taskWithUnknownOwner);

      // ASSERT
      // 1. Verify the task was still created and the case updated
      expect(Database.appendRow_).toHaveBeenCalledTimes(1);
      expect(Database.updateCell_).toHaveBeenCalledTimes(1);

      // 2. Verify a warning was logged and no notifications were sent
      expect(console.warn).toHaveBeenCalledWith('Could not determine recipient group for task owner: "Unknown Role"');
      expect(APIs.createCalendarEvent_).not.toHaveBeenCalled();
      expect(APIs.sendEmailFromTemplate_).not.toHaveBeenCalled();
    });
  });

  // --- Test Suite for processNewOnboardingCase ---
  describe('processNewOnboardingCase', () => {
    const mockCaseData = {
      firstName: 'Jane',
      lastName: 'Doe',
      privateEmail: 'jane.doe@example.com',
      internStartingDate: '2025-10-01',
      office: 'Athens',
      supervisor: 'Nikos Papadopoulos'
    };

    beforeEach(() => {
      Database.getRowById_.mockReturnValue({ office: 'Athens' }); // Needed by addTask

      // Mock Date.now() to get a predictable case/task ID
      jest.spyOn(Date, 'now').mockImplementation(() => 1722855600000);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    // Green Case: Successful processing
    it('should call addCase, send a welcome email, and create an IT task', () => {
      // ACT
      const result = Controller.processNewOnboardingCase(mockCaseData);

      // ASSERT
      // 1. Verify that the `addCase` logic called `appendRow_` correctly.
      const expectedNewCase = {
        id: 'C-1722855600000',
        first_name: 'Jane',
        last_name: 'Doe',
        full_name: 'Jane Doe',
        private_email: 'jane.doe@example.com',
        organization_email: 'jane.doe@example.org',
        status: 'Initiated',
        intern_starting_date: '2025-10-01',
        supervisor: 'Nikos Papadopoulos',
        checklist: '[]',
        assigned_devices: '[]',
        notes: '',
        document_checklist: '{"Bank Details":{"status":"missing","fileId":null},"Learning Agreement":{"status":"missing","fileId":null}}',
        office: 'Athens',
      };
      expect(Database.appendRow_).toHaveBeenCalledWith('OnboardingCases', expectedNewCase);

      // 2. Verify that the welcome email was sent with the correct placeholders.
      expect(APIs.sendEmailFromTemplate_).toHaveBeenCalledWith(
        'jane.doe@example.com',
        'intern_welcome',
        {
          '{{FULL_NAME}}': 'Jane Doe',
          '{{START_DATE}}': '1.10.2025', // de-DE format
          '{{OFFICE}}': 'Athens',
          '{{SUPERVISOR}}': 'Nikos Papadopoulos',
        }
      );

      // 3. Verify that the `addTask` logic was triggered correctly.
      expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.objectContaining({
        title: 'Set up accounts',
        owner: 'IT Admin'
      }));
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', 'C-1722855600000', 'checklist', expect.any(String));

      // 4. Verify that the function returns the newly created case object.
      expect(result).toEqual(expectedNewCase);
    });

    // Red Case: addCase fails
    it('should not send emails or create tasks if addCase throws an error', () => {
      // ARRANGE
      const addCaseError = new Error('Database write permission denied.');
      // Simulate the failure by mocking the deep dependency that `addCase` calls.
      Database.appendRow_.mockImplementation(() => {
        throw addCaseError;
      });

      // ACT & ASSERT
      expect(() => {
        Controller.processNewOnboardingCase(mockCaseData);
      }).toThrow(addCaseError);

      // Verify that no follow-up actions were taken.
      expect(APIs.sendEmailFromTemplate_).not.toHaveBeenCalled();
      // appendRow would have been called once (and failed), but not a second time for the task.
      expect(Database.appendRow_).toHaveBeenCalledTimes(1);
    });
  });

  // --- Test Suite for updateMultipleCaseFields ---
  describe('updateMultipleCaseFields', () => {
    const caseId = 'C-123';

    // Green Case: All updates are successful
    it('should successfully update all provided fields', () => {
      // ARRANGE
      const updates = [
        { fieldName: 'status', newValue: 'On Hold' },
        { fieldName: 'notes', newValue: 'Case paused pending review.' }
      ];
      // The real `updateCaseField` will call `updateCell_`. mock it to return true for success.
      Database.updateCell_.mockReturnValue(true);

      // ACT & ASSERT
      // expect the function to complete without throwing any errors.
      expect(() => {
        Controller.updateMultipleCaseFields(caseId, updates);
      }).not.toThrow();

      // Verify that `updateCell_` was called for each update.
      expect(Database.updateCell_).toHaveBeenCalledTimes(2);
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'status', 'On Hold');
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'notes', 'Case paused pending review.');
    });

    // Red Case: One of the updates fails
    it('should throw an error and stop processing if one update fails', () => {
      // ARRANGE
      const updates = [
        { fieldName: 'status', newValue: 'On Hold' },
        { fieldName: 'supervisor', newValue: 'This update will fail' },
        { fieldName: 'notes', newValue: 'This update should not happen' }
      ];
      // Mock `updateCell_` to fail on the second call.
      Database.updateCell_
        .mockReturnValueOnce(true)  // First call succeeds
        .mockReturnValueOnce(false); // Second call fails

      // ACT & ASSERT
      // 1. Verify that the correct user-facing error is thrown.
      expect(() => {
        Controller.updateMultipleCaseFields(caseId, updates);
      }).toThrow('Failed to save changes: Field supervisor could not be updated!');

      // 2. Verify that the specific error was logged.
      expect(console.error).toHaveBeenCalledWith('Failed to update multiple fields for case C-123: Field supervisor could not be updated!');

      // 3. Verify that processing stopped after the failure.
      expect(Database.updateCell_).toHaveBeenCalledTimes(2);
      expect(Database.updateCell_).not.toHaveBeenCalledWith('OnboardingCases', caseId, 'notes', expect.any(String));
    });

    // Edge Case: An empty array of updates is provided
    it('should do nothing and succeed if the updates array is empty', () => {
      // ARRANGE
      const updates = [];

      // ACT & ASSERT
      expect(() => {
        Controller.updateMultipleCaseFields(caseId, updates);
      }).not.toThrow();

      // Verify no database calls were made.
      expect(Database.updateCell_).not.toHaveBeenCalled();
    });

    // Edge Case: Updating an array field within the loop
    it('should correctly handle updating an array field as part of the updates', () => {
      // ARRANGE
      const updates = [
        { fieldName: 'status', newValue: 'Active' },
        { fieldName: 'checklist', newValue: 'T-NewTask' } // This is an array field
      ];
      // Mock the return for the getRowById call needed by the array field logic.
      Database.getRowById_.mockReturnValue({ checklist: '["T-OldTask"]' });
      Database.updateCell_.mockReturnValue(true);

      // ACT
      Controller.updateMultipleCaseFields(caseId, updates);

      // ASSERT
      expect(Database.updateCell_).toHaveBeenCalledTimes(2);
      // Verify the simple update
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'status', 'Active');
      // Verify the array update
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'checklist', '["T-OldTask","T-NewTask"]');
    });
  });

  // --- Test Suite for processNewOnboardingCase ---
  describe('processNewOnboardingCase', () => {
    const mockCaseData = {
      firstName: 'Jane',
      lastName: 'Doe',
      privateEmail: 'jane.doe@example.com',
      internStartingDate: '2025-10-01',
      office: 'Athens',
      supervisor: 'Nikos Papadopoulos'
    };

    beforeEach(() => {
      // mock the deep dependencies that the
      // real `addCase` and `addTask` functions will call.
      Database.getRowById_.mockReturnValue({ office: 'Athens' }); // Needed by addTask

      Database.appendRow_.mockImplementation(() => true);


      // Mock Date.now() to get a predictable case/task ID
      jest.spyOn(Date, 'now').mockImplementation(() => 1722855600000);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    // Green Case: Successful processing
    it('should call addCase, send a welcome email, and create an IT task', () => {
      // ACT
      const result = Controller.processNewOnboardingCase(mockCaseData);

      // ASSERT
      const expectedNewCase = {
        id: 'C-1722855600000',
        first_name: 'Jane',
        last_name: 'Doe',
        full_name: 'Jane Doe',
        private_email: 'jane.doe@example.com',
        organization_email: 'jane.doe@example.org',
        status: 'Initiated',
        intern_starting_date: '2025-10-01',
        supervisor: 'Nikos Papadopoulos',
        checklist: '[]',
        assigned_devices: '[]',
        notes: '',
        document_checklist: '{"Bank Details":{"status":"missing","fileId":null},"Learning Agreement":{"status":"missing","fileId":null}}',
        office: 'Athens',
      };
      expect(Database.appendRow_).toHaveBeenCalledWith('OnboardingCases', expectedNewCase);

      expect(APIs.sendEmailFromTemplate_).toHaveBeenCalledWith(
        'jane.doe@example.com',
        'intern_welcome',
        expect.any(Object)
      );

      expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.objectContaining({
        title: 'Set up accounts',
        owner: 'IT Admin'
      }));

      expect(result).toEqual(expectedNewCase);
    });

    // Red Case: addCase fails
    it('should not send emails or create tasks if addCase throws an error', () => {
      // ARRANGE
      const addCaseError = new Error('Database write permission denied.');
      // Simulate the failure by mocking the deep dependency that `addCase` calls.
      Database.appendRow_.mockImplementation(() => {
        throw addCaseError;
      });

      // ACT & ASSERT
      expect(() => {
        Controller.processNewOnboardingCase(mockCaseData);
      }).toThrow(addCaseError);

      // Verify that no follow-up actions were taken.
      expect(APIs.sendEmailFromTemplate_).not.toHaveBeenCalled();
      // appendRow would have been called once (and failed), but not a second time for the task.
      expect(Database.appendRow_).toHaveBeenCalledTimes(1);
    });
  });

  // --- Test Suite for checkAndAssignInventory ---
  describe('checkAndAssignInventory', () => {
    const caseId = 'C-123';
    const mockCase = {
      id: caseId,
      full_name: 'Jane Doe',
      office: 'Athens',
      intern_starting_date: '2025-12-01',
      organization_email: 'jane.doe@example.org'
    };

    beforeEach(() => {
      Database.getRowById_.mockReturnValue(mockCase);
      // Mock the deep dependencies for the internal `addTask` calls.
      Database.appendRow_.mockReturnValue(true);
    });

    // Green Case: All inventory is available
    it('should assign all items and not create any tasks when all inventory is available', () => {
      // ARRANGE
      APIs.getAvailableDeviceFromPodio_.mockImplementation(type => {
        if (type === 'Laptop') return { id: 'laptop-1' };
        if (type === 'Phone') return { id: 'phone-1' };
        return null;
      });
      APIs.getAvailableLogisticsFromPodio_.mockReturnValue({ id: 'keys-1' });

      // ACT
      const result = Controller.checkAndAssignInventory(caseId);

      // ASSERT
      expect(APIs.assignDeviceInPodio_).toHaveBeenCalledTimes(2);
      expect(APIs.assignLogisticsInPodio_).toHaveBeenCalledTimes(1);
      expect(Database.appendRow_).not.toHaveBeenCalledWith('Tasks', expect.any(Object));
      expect(result).toEqual({ itTaskCreated: false, logisticsTaskCreated: false });
    });

    // Green Case: IT equipment is missing
    it('should create an IT task with all missing items listed', () => {
      // ARRANGE
      APIs.getAvailableDeviceFromPodio_.mockReturnValue(null); // Both laptop and phone are missing
      APIs.getAvailableLogisticsFromPodio_.mockReturnValue({ id: 'keys-1' });

      // ACT
      const result = Controller.checkAndAssignInventory(caseId);

      // ASSERT
      expect(Database.appendRow_).toHaveBeenCalledTimes(1);
      expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.objectContaining({
        title: 'Missing IT equipment for Jane Doe: Laptop, Phone',
        owner: 'IT Admin',
        due_date: new Date('2025-12-01')
      }));
      expect(result).toEqual({ itTaskCreated: true, logisticsTaskCreated: false });
    });

    // Green Case: Logistics are missing
    it('should create a logistics task when keys are missing', () => {
      // ARRANGE
      APIs.getAvailableDeviceFromPodio_.mockReturnValue({ id: 'some-device' });
      APIs.getAvailableLogisticsFromPodio_.mockReturnValue(null);

      // ACT
      const result = Controller.checkAndAssignInventory(caseId);

      // ASSERT
      expect(Database.appendRow_).toHaveBeenCalledTimes(1);
      expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.objectContaining({
        title: 'Missing Keys for Jane Doe',
        owner: 'Erika Musterfrau',
        due_date: new Date('2025-12-01')
      }));
      expect(result).toEqual({ itTaskCreated: false, logisticsTaskCreated: true });
    });

    // Green Case: Everything is missing
    it('should create both an IT and a logistics task when all items are missing', () => {
      // ARRANGE
      APIs.getAvailableDeviceFromPodio_.mockReturnValue(null);
      APIs.getAvailableLogisticsFromPodio_.mockReturnValue(null);

      // ACT
      const result = Controller.checkAndAssignInventory(caseId);

      // ASSERT
      expect(Database.appendRow_).toHaveBeenCalledTimes(2);
      expect(result).toEqual({ itTaskCreated: true, logisticsTaskCreated: true });
    });

    // Red Case: Case not found
    it('should throw an error if the case ID is not found', () => {
      // ARRANGE
      Database.getRowById_.mockReturnValue(null);

      // ACT & ASSERT
      expect(() => {
        Controller.checkAndAssignInventory('C-NotFound');
      }).toThrow('Case with ID "C-NotFound" not found.');
    });
  });

  // --- Test Suite for markTaskAsDone ---
  describe('markTaskAsDone', () => {
    // Green Case: Successful update
    it('should call updateTaskStatus and return true on success', () => {
      // ARRANGE
      // The underlying `updateTaskStatus` calls `updateCell_`. mock its successful return value.
      Database.updateCell_.mockReturnValue(true);
      const taskId = 'T-Complete-Me';

      // ACT
      const result = Controller.markTaskAsDone(taskId);

      // ASSERT
      // 1. Verify that the deep dependency in the database was called with the correct parameters.
      expect(Database.updateCell_).toHaveBeenCalledWith('Tasks', taskId, 'status', 'Done');
      expect(Database.updateCell_).toHaveBeenCalledTimes(1);

      // 2. Verify that the function correctly returns the success status.
      expect(result).toBe(true);
    });

    // Red Case: Database update fails
    it('should return false if the underlying database call fails', () => {
      // ARRANGE
      // Mock the database call to simulate a failure.
      Database.updateCell_.mockReturnValue(false);
      const taskId = 'T-Fail-Me';

      // ACT
      const result = Controller.markTaskAsDone(taskId);

      // ASSERT
      // 1. Verify the database was still called correctly.
      expect(Database.updateCell_).toHaveBeenCalledWith('Tasks', taskId, 'status', 'Done');

      // 2. Verify that the failure status was correctly returned.
      expect(result).toBe(false);
    });
  });

  // --- Test Suite for handleInventoryAndFollowUpTasks_ (via updateOnboardingStatus) ---
  describe('handleInventoryAndFollowUpTasks_', () => {
    const caseId = 'C-123';
    const mockCase = {
      id: caseId,
      full_name: 'Jane Doe',
      supervisor: 'John Smith',
      office: 'Athens',
      intern_starting_date: '2025-10-01',
      checklist: '[]',
    };

    beforeEach(() => {
      // Set up default successful mocks for deep dependencies
      Database.updateCell_.mockReturnValue(true);
      Database.getRowById_.mockReturnValue(mockCase);
      Database.getAllRows_.mockReturnValue([]);
      APIs.getAvailableDeviceFromPodio_.mockReturnValue({ id: 'device-1' });
      APIs.getAvailableLogisticsFromPodio_.mockReturnValue({ id: 'keys-1' });
    });

    // Test for: if (!keys && supervisor) ...
    it('should create a task for missing keys if a supervisor exists', () => {
      // ARRANGE
      // Simulate inventory check not being done and keys being unavailable.
      const caseForInventoryCheck = { ...mockCase, inventory_check_done: false };
      Database.getRowById_.mockReturnValue(caseForInventoryCheck);
      APIs.getAvailableLogisticsFromPodio_.mockReturnValue(null);

      // ACT
      Controller.updateOnboardingStatus(caseId, 'Arrival Prep');

      // ASSERT
      expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.objectContaining({
        title: 'Prepare keys for Jane Doe',
        owner: 'John Smith' // The supervisor
      }));
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'inventory_check_done', true);
    });

    // Test for: if (!caseDetails.setup_tasks_created && supervisor) ...
    it('should create IT setup check tasks if they have not been created yet', () => {
      // ARRANGE
      // Simulate inventory check is done, but setup tasks are not.
      const caseForSetupTasks = { ...mockCase, inventory_check_done: true, setup_tasks_created: false };
      Database.getRowById_.mockReturnValue(caseForSetupTasks);

      // ACT
      Controller.updateOnboardingStatus(caseId, 'Arrival Prep');

      // ASSERT
      expect(Database.appendRow_).toHaveBeenCalledTimes(2);
      expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.objectContaining({
        title: 'Check if computer for Jane Doe is set up correctly',
      }));
      expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.objectContaining({
        title: 'Check if phone for Jane Doe is set up correctly',
      }));
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'setup_tasks_created', true);
    });

    // Test for: itPrepTasks.forEach(...)
    it('should create a "Receive IT items" task when an IT prep task is marked as Done', () => {
      // ARRANGE
      const itPrepTask = { id: 'T-IT-1', owner: 'IT Admin', status: 'Done' };
      const caseReadyForFollowUp = {
        ...mockCase,
        inventory_check_done: true,
        setup_tasks_created: true,
        checklist: JSON.stringify([itPrepTask.id])
      };
      Database.getRowById_.mockReturnValue(caseReadyForFollowUp);
      Database.getAllRows_.mockReturnValue([itPrepTask]);

      // ACT
      Controller.updateOnboardingStatus(caseId, 'Arrival Prep');

      // ASSERT
      expect(Database.appendRow_).toHaveBeenCalledTimes(1);
      expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.objectContaining({
        title: 'Receive IT items sent for Jane Doe',
        owner: 'John Smith'
      }));
    });

    // Edge Case: No supervisor assigned
    it('should NOT create supervisor-dependent tasks if supervisor is missing', () => {
      // ARRANGE
      const caseWithoutSupervisor = { ...mockCase, supervisor: null, inventory_check_done: false, setup_tasks_created: false };
      Database.getRowById_.mockReturnValue(caseWithoutSupervisor);
      APIs.getAvailableLogisticsFromPodio_.mockReturnValue(null); // Keys are missing
      APIs.getAvailableDeviceFromPodio_.mockReturnValue(null);

      // ACT
      Controller.updateOnboardingStatus(caseId, 'Arrival Prep');

      // ASSERT
      // 1. Verify IT tasks (not supervisor-dependent) were still created.
      expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.objectContaining({ owner: 'IT Admin' }));
      // 2. Verify supervisor-dependent tasks were NOT created.
      expect(Database.appendRow_).not.toHaveBeenCalledWith('Tasks', expect.objectContaining({ title: expect.stringContaining('Prepare keys') }));
      expect(Database.appendRow_).not.toHaveBeenCalledWith('Tasks', expect.objectContaining({ title: expect.stringContaining('Check if') }));
    });
  });

  // --- Test Suite for checkAndAdvanceOnboardingStatus_ (via updateTaskStatus) ---
  describe('checkAndAdvanceOnboardingStatus_', () => {
    const caseId = 'C-123';
    const mockCase = {
      id: caseId,
      full_name: 'Jane Doe',
      supervisor: 'John Smith',
      intern_starting_date: '2025-10-01',
    };

    beforeEach(() => {
      // Set up default successful mocks for deep dependencies
      Database.updateCell_.mockReturnValue(true);
    });

    // Green Case: ARRIVAL_PREP -> WAITING_ARRIVAL
    it('should advance status to WAITING_ARRIVAL when all prep tasks are done', () => {
      // ARRANGE
      const prepTaskTitles = [
        `Prepare for volunteer arrival: ${mockCase.full_name}`,
        `Prepare computer for ${mockCase.full_name}`,
      ];
      const mockTasks = [
        { id: 'T-1', title: prepTaskTitles[0], status: 'Done', case_id: caseId },
        { id: 'T-2', title: prepTaskTitles[1], status: 'Done', case_id: caseId },
      ];
      const caseInPrep = { ...mockCase, status: 'Arrival Prep', checklist: JSON.stringify(['T-1', 'T-2']) };

      // The task being updated is the last prep task
      Database.getRowById_.mockImplementation((sheet, id) => {
        if (sheet === 'Tasks') return mockTasks[1]; // Return the task being updated
        if (sheet === 'OnboardingCases') return caseInPrep; // Return the case
        return null;
      });
      Database.getAllRows_.mockReturnValue(mockTasks);

      // ACT
      // A user marks the final prep task as done, triggering the check.
      Controller.updateTaskStatus('T-2', 'Done');

      // ASSERT
      // 1. Verify the initial task update happened.
      expect(Database.updateCell_).toHaveBeenCalledWith('Tasks', 'T-2', 'status', 'Done');
      // 2. Verify the status was advanced to the next stage.
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'status', 'Waiting Arrival');
    });

    // Edge Case: ARRIVAL_PREP but not all tasks are done
    it('should NOT advance status from ARRIVAL_PREP if prerequisite tasks are still pending', () => {
      // ARRANGE
      const prepTaskTitles = [
        `Prepare for volunteer arrival: ${mockCase.full_name}`,
        `Prepare computer for ${mockCase.full_name}`,
      ];
      const mockTasks = [
        { id: 'T-1', title: prepTaskTitles[0], status: 'Done', case_id: caseId },
        { id: 'T-2', title: prepTaskTitles[1], status: 'Pending', case_id: caseId }, // One task is pending
      ];
      const caseInPrep = { ...mockCase, status: 'Arrival Prep', checklist: JSON.stringify(['T-1', 'T-2']) };

      Database.getRowById_.mockImplementation((sheet, id) => {
        if (sheet === 'Tasks') return mockTasks[0]; // The task being updated
        if (sheet === 'OnboardingCases') return caseInPrep;
        return null;
      });
      Database.getAllRows_.mockReturnValue(mockTasks);

      // ACT
      Controller.updateTaskStatus('T-1', 'Done');

      // ASSERT
      // It should only have been called once to update the task, not again to update the case status.
      expect(Database.updateCell_).toHaveBeenCalledTimes(1);
      expect(Database.updateCell_).toHaveBeenCalledWith('Tasks', 'T-1', 'status', 'Done');
    });

    // Green Case: WAITING_ARRIVAL -> IN_TRAINING
    it('should advance status to IN_TRAINING when the welcome meeting is done', () => {
      // ARRANGE
      const welcomeTask = { id: 'T-Welcome', title: 'Conduct Welcome Meeting', status: 'Done', case_id: caseId };
      const caseWaiting = { ...mockCase, status: 'Waiting Arrival', checklist: JSON.stringify(['T-Welcome']) };

      Database.getRowById_.mockImplementation((sheet, id) => {
        if (sheet === 'Tasks') return welcomeTask;
        if (sheet === 'OnboardingCases') return caseWaiting;
        return null;
      });
      Database.getAllRows_.mockReturnValue([welcomeTask]);

      // ACT
      Controller.updateTaskStatus('T-Welcome', 'Done');

      // ASSERT
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'status', 'In Training');
    });

    // Green Case: IN_TRAINING -> COMPLETE
    it('should advance status to COMPLETE when the training task is done', () => {
      // ARRANGE
      const trainingTask = { id: 'T-Train', title: 'Conduct professional training', status: 'Done', case_id: caseId };
      const caseInTraining = { ...mockCase, status: 'In Training', checklist: JSON.stringify(['T-Train']) };

      Database.getRowById_.mockImplementation((sheet, id) => {
        if (sheet === 'Tasks') return trainingTask;
        if (sheet === 'OnboardingCases') return caseInTraining;
        return null;
      });
      Database.getAllRows_.mockReturnValue([trainingTask]);

      // ACT
      Controller.updateTaskStatus('T-Train', 'Done');

      // ASSERT
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'status', 'Complete');
    });

    // Red Case: Case not found during the check
    it('should do nothing if the case cannot be found', () => {
      // ARRANGE
      const task = { id: 'T-1', case_id: 'C-NotFound' };
      Database.getRowById_.mockImplementation((sheet, id) => {
        if (sheet === 'Tasks') return task;
        if (sheet === 'OnboardingCases') return null; // Case lookup fails
        return null;
      });

      // ACT
      Controller.updateTaskStatus('T-1', 'Done');

      // ASSERT
      // It should only have been called once to update the task. No further calls should be made.
      expect(Database.updateCell_).toHaveBeenCalledTimes(1);
    });
  });

  // --- Test Suite for handlePreArrivalCommunication_ (via dailyOnboardingCheck) ---
  describe('handlePreArrivalCommunication_', () => {
    const caseId = 'C-123';
    const mockCase = {
      id: caseId,
      full_name: 'Jane Doe',
      supervisor: 'John Smith',
      office: 'Athens',
      private_email: 'jane.doe@example.com',
      status: 'Arrival Prep',
      arrival_email_sent: false,
      checklist: '[]', // Add checklist for the internal addTask call
    };

    beforeEach(() => {
      // Set a fixed date for "today" to make the 14-day check predictable.
      jest.useFakeTimers().setSystemTime(new Date('2025-09-01T10:00:00.000Z'));
      Database.getRowById_.mockReturnValue(mockCase);
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    // Green Case: Arrival is within 14 days and a supervisor exists
    it('should send a pre-arrival email and create a prep task for the supervisor', () => {
      // ARRANGE
      // Set the start date to be 10 days from our fake "today"
      const arrivalDate = new Date('2025-09-11T10:00:00.000Z');
      const caseWithinWindow = { ...mockCase, intern_starting_date: arrivalDate };
      Database.getAllRows_.mockReturnValue([caseWithinWindow]);

      // ACT
      Controller.dailyOnboardingCheck();

      // ASSERT
      // 1. Verify the pre-arrival email was sent.
      expect(APIs.sendEmailFromTemplate_).toHaveBeenCalledWith(
        'jane.doe@example.com',
        'pre-arrival-welcome',
        expect.any(Object)
      );

      // 2. Verify the prep task was created for the supervisor.
      expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.objectContaining({
        title: `Prepare for volunteer arrival: ${mockCase.full_name}`,
        owner: mockCase.supervisor,
        due_date: arrivalDate,
      }));

      // 3. Verify the case was updated to prevent duplicate emails.
      // This test will now pass because the missing mock is in place.
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'arrival_email_sent', true);
    });

    // Edge Case: Arrival is within 14 days but supervisor is missing
    it('should send the email but NOT create a prep task if no supervisor is assigned', () => {
      // ARRANGE
      const arrivalDate = new Date('2025-09-11T10:00:00.000Z');
      // This case has a null supervisor
      const caseWithoutSupervisor = { ...mockCase, intern_starting_date: arrivalDate, supervisor: null };
      Database.getAllRows_.mockReturnValue([caseWithoutSupervisor]);
      // The internal getRowById call also needs to return this specific case version
      Database.getRowById_.mockReturnValue(caseWithoutSupervisor);

      // ACT
      Controller.dailyOnboardingCheck();

      // ASSERT
      // 1. Verify the pre-arrival email was still sent.
      expect(APIs.sendEmailFromTemplate_).toHaveBeenCalledTimes(1);

      // 2. Verify that NO task was created.
      expect(Database.appendRow_).not.toHaveBeenCalledWith('Tasks', expect.any(Object));

      // 3. Verify the case was still updated.
      expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'arrival_email_sent', true);
    });

    // Edge Case: Arrival is more than 14 days away
    it('should do nothing if the arrival date is outside the 14-day window', () => {
      // ARRANGE
      // Set the start date to be 20 days from our fake "today"
      const arrivalDate = new Date('2025-09-21T10:00:00.000Z');
      const caseOutsideWindow = { ...mockCase, intern_starting_date: arrivalDate };
      Database.getAllRows_.mockReturnValue([caseOutsideWindow]);

      // ACT
      Controller.dailyOnboardingCheck();

      // ASSERT
      // Verify no actions were taken.
      expect(APIs.sendEmailFromTemplate_).not.toHaveBeenCalled();
      expect(Database.appendRow_).not.toHaveBeenCalled();
      expect(Database.updateCell_).not.toHaveBeenCalled();
    });
  });

  // --- Test Suite for authorization ---
  describe('authorization', () => {
    const ACCESS_DENIED = 'Access denied';
    const internCase = {
      id: 'C1',
      full_name: 'Test User',
      private_email: 'intern@example.com',
      intern_starting_date: '2025-10-01',
      document_checklist: JSON.stringify({ 'Bank Details': { status: 'missing', fileId: null } }),
    };
    const pdf = { bytes: [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37], mimeType: 'application/pdf', name: 'doc.pdf' };

    // Every function that only admins may call through google.script.run.
    const adminOnlyCalls = [
      ['getOnboardings', () => Controller.getOnboardings()],
      ['getOnboardingDetails', () => Controller.getOnboardingDetails('C1')],
      ['updateTaskStatus', () => Controller.updateTaskStatus('T1', 'Done')],
      ['addCase', () => Controller.addCase({ firstName: 'A', lastName: 'B', privateEmail: 'a@b.c', internStartingDate: '2025-10-01', office: 'Berlin' })],
      ['submitDocumentForReview', () => Controller.submitDocumentForReview('C1', 'Bank Details', pdf)],
      ['addTask', () => Controller.addTask('C1', { title: 'T', owner: 'IT Admin', dueDate: '2025-10-01' })],
      ['processNewOnboardingCase', () => Controller.processNewOnboardingCase({ firstName: 'A', lastName: 'B', privateEmail: 'a@b.c', internStartingDate: '2025-10-01', office: 'Berlin' })],
      ['updateCaseField', () => Controller.updateCaseField('C1', 'status', 'Complete')],
      ['updateMultipleCaseFields', () => Controller.updateMultipleCaseFields('C1', [{ fieldName: 'status', newValue: 'Complete' }])],
      ['checkAndAssignInventory', () => Controller.checkAndAssignInventory('C1')],
      ['updateDocumentStatus', () => Controller.updateDocumentStatus('C1', 'Bank Details', true, 'ok')],
      ['markTaskAsDone', () => Controller.markTaskAsDone('T1')],
      ['updateOnboardingStatus', () => Controller.updateOnboardingStatus('C1', 'Complete')],
      ['dailyOnboardingCheck', () => Controller.dailyOnboardingCheck({})],
    ];

    describe('when the caller is not an admin', () => {
      beforeEach(() => {
        Auth.isUserAuthorized_.mockReturnValue(false);
        Database.getRowById_.mockReturnValue(internCase);
        Database.getAllRows_.mockReturnValue([internCase]);
      });

      it.each(adminOnlyCalls)('%s should throw before touching any data', (_name, call) => {
        expect(call).toThrow(ACCESS_DENIED);
        expect(Database.getAllRows_).not.toHaveBeenCalled();
        expect(Database.getRowById_).not.toHaveBeenCalled();
        expect(Database.updateCell_).not.toHaveBeenCalled();
        expect(Database.appendRow_).not.toHaveBeenCalled();
        expect(APIs.sendEmailFromTemplate_).not.toHaveBeenCalled();
        expect(APIs.saveFileToDrive_).not.toHaveBeenCalled();
      });

      it('findCaseByTerm should reject callers who are not signed in', () => {
        Auth.requireSignedInUser_.mockImplementation(() => { throw new Error(Auth.ACCESS_DENIED_MESSAGE); });
        expect(() => Controller.findCaseByTerm('C1')).toThrow(ACCESS_DENIED);
        expect(Database.getAllRows_).not.toHaveBeenCalled();
      });

      it('findCaseByTerm should return null for a case the caller does not own', () => {
        Auth.isCaseOwner_.mockReturnValue(false);
        expect(Controller.findCaseByTerm('C1')).toBeNull();
      });

      it('findCaseByTerm should return the case the caller owns', () => {
        Auth.isCaseOwner_.mockReturnValue(true);
        expect(Controller.findCaseByTerm('C1')).toEqual(expect.objectContaining({ id: 'C1' }));
        expect(Auth.isCaseOwner_).toHaveBeenCalledWith(expect.objectContaining({ id: 'C1' }));
      });

      it('handleDocumentUpload should reject callers who are not signed in', () => {
        Auth.requireSignedInUser_.mockImplementation(() => { throw new Error(Auth.ACCESS_DENIED_MESSAGE); });
        expect(() => Controller.handleDocumentUpload('C1', 'Bank Details', pdf)).toThrow(ACCESS_DENIED);
        expect(APIs.saveFileToDrive_).not.toHaveBeenCalled();
      });

      it('handleDocumentUpload should reject uploads to a case the caller does not own', () => {
        Auth.isCaseOwner_.mockReturnValue(false);
        expect(() => Controller.handleDocumentUpload('C1', 'Bank Details', pdf)).toThrow(ACCESS_DENIED);
        expect(APIs.saveFileToDrive_).not.toHaveBeenCalled();
        expect(Database.updateCell_).not.toHaveBeenCalled();
      });

      it('handleDocumentUpload should accept uploads from the intern who owns the case', () => {
        Auth.isCaseOwner_.mockReturnValue(true);
        APIs.saveFileToDrive_.mockReturnValue('file-1');

        expect(Controller.handleDocumentUpload('C1', 'Bank Details', pdf)).toBe(true);
        expect(APIs.saveFileToDrive_).toHaveBeenCalled();
        // The review task is still created, even though the intern is not an admin.
        expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.objectContaining({ owner: 'Berlin Admin' }));
      });
    });

    it('dailyOnboardingCheck should run when called by a project trigger', () => {
      Auth.isUserAuthorized_.mockReturnValue(false);
      Auth.requireTriggerOrAdmin_.mockImplementationOnce(() => { });
      Database.getAllRows_.mockReturnValue([]);
      const event = { triggerUid: '42' };

      expect(() => Controller.dailyOnboardingCheck(event)).not.toThrow();
      expect(Auth.requireTriggerOrAdmin_).toHaveBeenCalledWith(event);
      expect(Database.getAllRows_).toHaveBeenCalledWith('OnboardingCases');
    });

    it('checks the caller once, and internal calls do not check again', () => {
      Auth.isUserAuthorized_.mockReturnValue(true);
      expect(() => Controller.markTaskAsDone('T1')).not.toThrow();
      expect(Auth.requireAdmin_).toHaveBeenCalledTimes(1);
    });
  });
});
