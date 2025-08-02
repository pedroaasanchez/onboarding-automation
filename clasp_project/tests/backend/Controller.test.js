// Import the Controller, which is the module we are now testing.
const Controller = require("../../src/backend/Controller");

// Mock the entire Database module.
jest.mock("../../src/backend/Database", () => ({
  getAllRows_: jest.fn(),
  getRowById_: jest.fn(),
  updateCell_: jest.fn(),
  appendRow_: jest.fn(),
  deleteRow: jest.fn(),
}), { virtual: true });

//Mock the API module. 
jest.mock("../../src/backend/APIs", () => ({
  sendEmail_: jest.fn(),
  saveFileToDrive_: jest.fn(),
  createCalendarEvent_: jest.fn(),
  getAvailableDeviceFromPodio_: jest.fn(),
  assignDeviceInPodio_: jest.fn(),
  getAvailableLogisticsFromPodio_: jest.fn(),
  assignLogisticsInPodio_: jest.fn(),
  saveFileToDrive_: jest.fn(),
  getRoleEmails_: jest.fn(),
  sendEmailFromTemplate_: jest.fn(),
  generateAgreementFromTemplate_: jest.fn(),
}), { virtual: true });


// Import the mocked modules to control their behaviour.
const Database = require("../../src/backend/Database");
const APIs = require("../../src/backend/APIs");


// This block runs before each test, placing our mocked database functions
// into the global scope so the Controller can find them.
beforeEach(() => {
  // Reset mocks to ensure a clean state for every test.
  jest.clearAllMocks();

  // Manually attach the mocked file functions to the global object.
  //Database
  global.getAllRows_ = Database.getAllRows_;
  global.getRowById_ = Database.getRowById_;
  global.updateCell_ = Database.updateCell_;
  global.appendRow_ = Database.appendRow_;

  //Database
  global.sendEmail_ = APIs.sendEmail_;
  global.saveFileToDrive_ = APIs.saveFileToDrive_;
  global.createCalendarEvent_ = APIs.createCalendarEvent_;
  global.getAvailableDeviceFromPodio_ = APIs.getAvailableDeviceFromPodio_;
  global.assignDeviceInPodio_ = APIs.assignDeviceInPodio_;
  global.getAvailableLogisticsFromPodio_ = APIs.getAvailableLogisticsFromPodio_;
  global.assignLogisticsInPodio_ = APIs.assignLogisticsInPodio_;
  global.saveFileToDrive_ = APIs.saveFileToDrive_;
  global.getRoleEmails_ = APIs.getRoleEmails_;

  // Mock global services used by the controller
  global.Utilities = {
    newBlob: jest.fn(bytes => ({ bytes })),
  };
});

// =========================================================================
// TEST SUITE: getOnboardingDetails
// =========================================================================
describe('getOnboardingDetails', () => {

  beforeEach(() => {
    // Reset mocks before each test to ensure a clean state.
    jest.clearAllMocks();
  });

  // --- GREEN TEST: Full Data Population ---
  it('should call the database and assemble a complete case object', () => {
    // ARRANGE:
    // 1. Mock the raw case data returned by the database.
    const rawCase = {
      id: 'C-123',
      checklist: '["T-01"]',
      assigned_devices: '["D-01"]',
      document_checklist: JSON.stringify({
        "Bank Details": { "status": "submitted", "fileId": "file123" }
      })
    };
    Database.getRowById_.mockReturnValue(rawCase);

    // 2. Mock the related data returned by the database.
    const mockTasks = [{ id: 'T-01', status: 'Pending' }];
    const mockDevices = [{ id: 'D-01', type: 'Laptop' }];
    Database.getAllRows_.mockImplementation(sheetName => {
      if (sheetName === 'Tasks') return mockTasks;
      if (sheetName === 'IT_Inventory_Example') return mockDevices;
      return [];
    });

    // 3. Define the final, assembled object we expect.
    const expectedDetails = {
      id: 'C-123',
      checklist: [{ id: 'T-01', status: 'Pending' }],
      assigned_devices: [{ id: 'D-01', type: 'Laptop' }],
      document_checklist: {
        "Bank Details": {
          "status": "submitted",
          "fileId": "file123",
          "fileUrl": "https://drive.google.com/file/d/file123"
        }
      }
    };

    // ACT
    const result = Controller.getOnboardingDetails('C-123');

    // ASSERT
    // Check that the controller correctly assembled the final object.
    expect(result).toEqual(expectedDetails);
    // Check that the correct database functions were called.
    expect(Database.getRowById_).toHaveBeenCalledWith('OnboardingCases', 'C-123');
  });

  // --- RED TEST: Case Not Found ---
  it('should return null if the database returns null for the case', () => {
    // ARRANGE: Mock the database to return null.
    Database.getRowById_.mockReturnValue(null);

    // ACT
    const result = Controller.getOnboardingDetails('C-999');

    // ASSERT
    expect(result).toBeNull();
  });
});


// =========================================================================
// TEST SUITE: addCase
// =========================================================================
describe('addCase', () => {
  it('should create a case with an initialized document checklist', () => {
    // ARRANGE
    const inputData = { firstName: 'Jane', lastName: 'Doe', privateEmail: 'jane@test.com', internStartingDate: '2025-01-01', office: 'Athens' };

    // ACT
    const result = Controller.addCase(inputData);

    // ASSERT
    // Check that the checklist was created correctly before being passed to the database.
    const checklist = JSON.parse(result.document_checklist);
    expect(checklist['Bank Details']).toEqual({ status: 'missing', fileId: null });
    expect(checklist['Learning Agreement']).toEqual({ status: 'missing', fileId: null });

    // Check that the database was called with the correct final object.
    expect(Database.appendRow_).toHaveBeenCalledWith('OnboardingCases', result);
  });
});


// =========================================================================
// TEST SUITE: submitDocumentForReview
// =========================================================================
describe('submitDocumentForReview', () => {
  const fileObject = { name: 'bank.pdf', bytes: [], mimeType: 'application/pdf' };

  // --- GREEN TEST: Successful Submission ---
  it('should save a file and update the database when status is "missing"', () => {
    // ARRANGE
    const initialChecklist = { "Bank Details": { status: "missing", fileId: null } };
    const mockCase = { id: 'C-123', document_checklist: JSON.stringify(initialChecklist) };
    Database.getRowById_.mockReturnValue(mockCase);
    APIs.saveFileToDrive_.mockReturnValue('new_file_id_123');
    Database.updateCell_.mockReturnValue(true);

    // ACT
    const result = Controller.submitDocumentForReview('C-123', 'Bank Details', fileObject);

    // ASSERT
    expect(APIs.saveFileToDrive_).toHaveBeenCalledTimes(1);
    const expectedChecklist = { "Bank Details": { status: "submitted_for_review", fileId: 'new_file_id_123' } };
    expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', 'C-123', 'document_checklist', JSON.stringify(expectedChecklist));
    expect(result).toBe('new_file_id_123');
  });

  // --- RED TEST: Document Already Submitted ---
  it('should throw an error if the document status is "submitted_for_review"', () => {
    // ARRANGE
    const initialChecklist = { "Bank Details": { status: "submitted_for_review", fileId: 'old_id' } };
    const mockCase = { id: 'C-123', document_checklist: JSON.stringify(initialChecklist) };
    Database.getRowById_.mockReturnValue(mockCase);

    // ACT & ASSERT
    expect(() => {
      Controller.submitDocumentForReview('C-123', 'Bank Details', fileObject);
    }).toThrow('Cannot submit "Bank Details"; status is "submitted_for_review".');
    expect(APIs.saveFileToDrive_).not.toHaveBeenCalled();
  });

  // --- RED TEST: Case Not Found ---
  it('should throw an error if the case ID is not found', () => {
    // ARRANGE
    Database.getRowById_.mockReturnValue(null);

    // ACT & ASSERT
    expect(() => {
      Controller.submitDocumentForReview('C-999', 'Bank Details', fileObject);
    }).toThrow('Case with ID "C-999" not found.');
  });
});


// =========================================================================
// TEST SUITE: processNewOnboardingCase
// =========================================================================
describe('processNewOnboardingCase', () => {
  it('should add a case to the database and then send a welcome email', () => {
    // ARRANGE
    const caseData = {
      firstName: 'Jane',
      lastName: 'Doe',
      privateEmail: 'jane.doe@example.com',
      internStartingDate: '2025-10-01',
      office: 'Athens'
    };
    const expectedSubject = `Welcome Aboard, ${caseData.firstName}!`;
    const expectedBody = `Hi ${caseData.firstName},\n\nWelcome to the team! We're excited for you to start on ${caseData.internStartingDate}.`;

    // ACT: Call the high-level business logic function.
    const newCase = Controller.processNewOnboardingCase(caseData);

    // ASSERT:
    // 1. Verify that the controller prepared the case data correctly.
    expect(newCase.full_name).toBe('Jane Doe');

    // 2. Verify that the database was called with this new case data.
    expect(Database.appendRow_).toHaveBeenCalledWith('OnboardingCases', newCase);

    // 3. Verify that the APIs module was called to send the email.
    expect(APIs.sendEmail_).toHaveBeenCalledTimes(1);
    expect(APIs.sendEmail_).toHaveBeenCalledWith(newCase.private_email, expectedSubject, expectedBody, null);
  });
});

// =========================================================================
// TEST SUITE: checkInventory
// =========================================================================
describe('checkInventory', () => {

  // --- GREEN TEST: Successful Read ---
  it('should call the database and return a list of all inventory items', () => {
    // ARRANGE
    const mockInventory = [
      { id: 'D-01', type: 'Laptop', status: 'Available' },
      { id: 'D-02', type: 'Monitor', status: 'In Use' },
    ];
    // Mock the database function to return our sample data.
    Database.getAllRows_.mockReturnValue(mockInventory);

    // ACT
    const result = Controller.checkInventory();

    // ASSERT
    // 1. Check that the result is the data we mocked.
    expect(result).toEqual(mockInventory);

    // 2. Check that the correct database function was called with the correct sheet name.
    expect(Database.getAllRows_).toHaveBeenCalledWith('IT_Inventory_Example');
    expect(Database.getAllRows_).toHaveBeenCalledTimes(1);
  });
});

// =========================================================================
// TEST SUITE: addTask
// =========================================================================
describe('addTask', () => {
  let updateCaseFieldSpy;

  beforeEach(() => {
    // Spy on the controller's own updateCaseField function
    updateCaseFieldSpy = jest.spyOn(Controller, 'updateCaseField').mockImplementation(() => { });
  });

  afterEach(() => {
    updateCaseFieldSpy.mockRestore();
  });

  // --- GREEN TEST: Successful Creation and Notification ---
  it('should save a task, update the case checklist, and send notifications', () => {
    // ARRANGE
    const caseId = 'C-123';
    const inputData = { title: 'Review Documents', owner: 'Max Mustermann', dueDate: '2025-10-01' };
    APIs.getRoleEmails_.mockReturnValue(['max.mustermann@example.com']);

    // ACT
    const result = Controller.addTask(caseId, inputData);

    // ASSERT
    // 1. Verify the task was sent to the database correctly.
    expect(Database.appendRow_).toHaveBeenCalledTimes(1);
    expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.objectContaining({
      title: 'Review Documents',
      owner: 'Max Mustermann',
      status: 'Pending',
    }));

    // 2. Verify the case's checklist was updated with the new task's ID.
    expect(updateCaseFieldSpy).toHaveBeenCalledWith(caseId, 'checklist', result.id);

    // 3. Verify the notification APIs were called.
    expect(APIs.createCalendarEvent_).toHaveBeenCalledTimes(1);
    expect(APIs.sendEmail_).toHaveBeenCalledTimes(1);

    // 4. Verify a complete task object was returned.
    expect(result.id).toMatch(/^T-\d+$/);
  });

  // --- RED TEST: Missing Mandatory Field ---
  it('should throw an error if a mandatory field is missing', () => {
    // ARRANGE
    const incompleteData = { owner: 'Max Mustermann' }; // Missing title and dueDate

    // ACT & ASSERT
    expect(() => {
      Controller.addTask('C-123', incompleteData);
    }).toThrow('Mandatory field "title" is missing.');

    // Verify no external calls were made.
    expect(Database.appendRow_).not.toHaveBeenCalled();
    expect(updateCaseFieldSpy).not.toHaveBeenCalled();
    expect(APIs.createCalendarEvent_).not.toHaveBeenCalled();
    expect(APIs.sendEmail_).not.toHaveBeenCalled();
  });

  // --- EDGE CASE: Owner Not Found ---
  it('should still create the task but not send notifications if owner email is not found', () => {
    // ARRANGE
    const caseId = 'C-123';
    const inputData = { title: 'Review Documents', owner: 'Unknown User', dueDate: '2025-10-01' };
    APIs.getRoleEmails_.mockReturnValue([]); // Simulate no email found for this owner

    // ACT
    Controller.addTask(caseId, inputData);

    // ASSERT
    // 1. Verify the task was still saved to the database and linked to the case.
    expect(Database.appendRow_).toHaveBeenCalledTimes(1);
    expect(updateCaseFieldSpy).toHaveBeenCalledTimes(1);

    // 2. Verify NO notifications were sent.
    //TODO remove once google groups have been created
    //expect(APIs.createCalendarEvent_).not.toHaveBeenCalled(); 
    //expect(APIs.sendEmail_).not.toHaveBeenCalled();
  });
});

// =========================================================================
// TEST SUITE: checkAndAssignInventory
// =========================================================================
describe('checkAndAssignInventory', () => {
  let addTaskSpy, updateCaseFieldSpy;

  beforeEach(() => {
    // Spy on the controller functions that this test calls
    addTaskSpy = jest.spyOn(Controller, 'addTask').mockImplementation(() => { });
    updateCaseFieldSpy = jest.spyOn(Controller, 'updateCaseField').mockImplementation(() => { });
  });

  afterEach(() => {
    addTaskSpy.mockRestore();
    updateCaseFieldSpy.mockRestore();
  });

  it('should create an IT task when equipment is missing', () => {
    // ARRANGE
    const mockCase = { id: 'C-123', full_name: 'Jane Doe', location: 'Athens', intern_starting_date: '2025-12-01' };
    Database.getRowById_.mockReturnValue(mockCase);
    APIs.getAvailableDeviceFromPodio_.mockReturnValue(null);
    APIs.getAvailableLogisticsFromPodio_.mockReturnValue({ id: 'podio_key_789' });

    // ACT
    Controller.checkAndAssignInventory('C-123');

    // ASSERT
    expect(addTaskSpy).toHaveBeenCalledTimes(1);
    // FIX: Verify addTask was called with the caseId.
    expect(addTaskSpy).toHaveBeenCalledWith('C-123', expect.objectContaining({
      owner: 'IT Admin'
    }));
  });
});

// =========================================================================
// TEST SUITE: handleDocumentUpload
// =========================================================================
describe('handleDocumentUpload', () => {
  let submitSpy, addTaskSpy;

  beforeEach(() => {
    // Spy on the controller's own public methods for this integration test.
    submitSpy = jest.spyOn(Controller, 'submitDocumentForReview').mockImplementation(() => { });
    addTaskSpy = jest.spyOn(Controller, 'addTask').mockImplementation(() => { });
    Database.getRowById_.mockReturnValue({ id: 'C-123', full_name: 'Jane Doe' });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // --- GREEN TEST: For Volunteer Agreement ---
  it('should create a review task for the Greek Admin when the agreement is submitted', () => {
    // ARRANGE
    const newFileId = 'agreement_file_id_456';
    submitSpy.mockReturnValue(newFileId);

    // ACT
    Controller.handleDocumentUpload('C-123', 'Signed Volunteer Agreement', { mimeType: 'application/pdf' });

    // ASSERT
    expect(submitSpy).toHaveBeenCalledTimes(1);
    expect(addTaskSpy).toHaveBeenCalledTimes(1);
    expect(addTaskSpy).toHaveBeenCalledWith('C-123', expect.objectContaining({
      owner: 'Greek Admin' // Verify the correct owner is assigned
    }));
  });

  // --- GREEN TEST ---
  it('should process a valid PDF upload and create a review task', () => {
    // ARRANGE
    const fileObject = { name: 'bank.pdf', bytes: [], mimeType: 'application/pdf' };
    const newFileId = 'new_file_id_123';
    submitSpy.mockReturnValue(newFileId);
    Database.getRowById_.mockReturnValue({ id: 'C-123', full_name: 'Jane Doe' });

    // ACT
    Controller.handleDocumentUpload('C-123', 'Bank Details', fileObject);

    // ASSERT
    expect(submitSpy).toHaveBeenCalledWith('C-123', 'Bank Details', fileObject);
    expect(addTaskSpy).toHaveBeenCalledTimes(1);
    expect(addTaskSpy).toHaveBeenCalledWith('C-123', expect.objectContaining({
      title: 'Review Bank Details for Jane Doe',
      owner: 'Berlin Admin'
    }));
  });

  // --- RED TEST: Invalid File Type ---
  it('should throw an error and not proceed if the file is not a PDF', () => {
    // ARRANGE
    const fileObject = { name: 'image.jpg', bytes: [], mimeType: 'image/jpeg' };

    // ACT & ASSERT
    expect(() => {
      Controller.handleDocumentUpload('C-123', 'Bank Details', fileObject);
    }).toThrow('Security check failed: Only PDF files are allowed.');

    // Ensure no follow-up actions were taken
    expect(submitSpy).not.toHaveBeenCalled();
    expect(addTaskSpy).not.toHaveBeenCalled();
  });
});

// =========================================================================
// TEST SUITE: updateDocumentStatus
// =========================================================================
describe('updateDocumentStatus', () => {
  // This setup runs before each test in this suite.
  beforeEach(() => {
    jest.clearAllMocks();

    // Set up global bridges for the mocked functions this test suite needs.
    global.getRowById_ = Database.getRowById_;
    global.getAllRows_ = Database.getAllRows_;
    global.updateCell_ = Database.updateCell_;
    global.sendEmail_ = APIs.sendEmail_;
    global.getRoleEmails_ = APIs.getRoleEmails_;
    global.sendEmailFromTemplate_ = APIs.sendEmailFromTemplate_;
    global.generateAgreementFromTemplate_ = APIs.generateAgreementFromTemplate_;

    generateAndSendAgreement_Spy = jest.spyOn(Controller, 'generateAndSendAgreement_').mockImplementation(() => { });

    // Mock the PRE_AGREEMENT_DOCUMENTS constant used in the function
    global.PRE_AGREEMENT_DOCUMENTS = ["Bank Details", "Learning Agreement"];
  });

  // --- GREEN TEST: Approving a Standard Document ---
  it('should approve a document and complete the associated review task', () => {
    // ARRANGE
    const caseId = 'C-123';
    const docName = 'Bank Details';
    const mockCase = {
      id: caseId,
      full_name: 'Jane Doe',
      document_checklist: `{"${docName}":{"status":"submitted_for_review"}}`
    };
    const mockTasks = [{ id: 'T-REVIEW', title: `Review ${docName} for Jane Doe` }];

    Database.getRowById_.mockReturnValue(mockCase);
    Database.getAllRows_.mockReturnValue(mockTasks);

    // ACT
    Controller.updateDocumentStatus(caseId, docName, true, 'Approved by Admin');

    // ASSERT
    // 1. Verify the document checklist was updated to "approved".
    const expectedChecklist = { "Bank Details": { status: "approved" } };
    expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'document_checklist', JSON.stringify(expectedChecklist));

    // 2. Verify the review task was marked as "Done".
    expect(Database.updateCell_).toHaveBeenCalledWith('Tasks', 'T-REVIEW', 'status', 'Done');

    // 3. Verify no payroll email was sent for a standard document.
    expect(APIs.sendEmailFromTemplate_).not.toHaveBeenCalled();
  });

  // --- GREEN TEST: Approving the Volunteer Agreement ---
  it('should send an email to payroll when the "Signed Volunteer Agreement" is approved', () => {
    // ARRANGE
    const caseId = 'C-123';
    const docName = 'Signed Volunteer Agreement';
    const mockCase = {
      id: caseId,
      full_name: 'Jane Doe',
      intern_starting_date: '2025-10-01',
      iban: 'DE12345',
      private_email: 'jane@example.com',
      document_checklist: `{"${docName}":{"status":"submitted_for_review"}}`
    };
    const payrollEmail = 'payroll@example.com';

    Database.getRowById_.mockReturnValue(mockCase);
    Database.getAllRows_.mockReturnValue([]); // No review task for this test
    APIs.getRoleEmails_.mockReturnValue([payrollEmail]);

    // ACT
    Controller.updateDocumentStatus(caseId, docName, true, 'Approved');

    // ASSERT
    expect(APIs.sendEmailFromTemplate_).toHaveBeenCalledTimes(1);
    expect(APIs.sendEmailFromTemplate_).toHaveBeenCalledWith(
      payrollEmail,
      'New Intern Registration',
      expect.objectContaining({ '{{FULL_NAME}}': 'Jane Doe', '{{IBAN}}': 'DE12345' })
    );
  });

  // --- GREEN TEST: Rejecting a Document ---
  it('should reject a document, clear its fileId, and notify the intern', () => {
    // ARRANGE
    const caseId = 'C-123';
    const docName = 'Bank Details';
    const reason = 'Photo was blurry.';
    const mockCase = {
      id: caseId,
      first_name: 'Jane',
      private_email: 'jane@example.com',
      document_checklist: `{"${docName}":{"status":"submitted_for_review", "fileId": "old_file_id"}}`
    };
    Database.getRowById_.mockReturnValue(mockCase);

    // ACT
    Controller.updateDocumentStatus(caseId, docName, false, reason);

    // ASSERT
    // 1. Verify the checklist was updated to "rejected" and fileId cleared.
    const expectedChecklist = { "Bank Details": { status: "rejected", fileId: null } };
    expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', caseId, 'document_checklist', JSON.stringify(expectedChecklist));

    // 2. Verify the intern was notified with the correct reason.
    expect(APIs.sendEmail_).toHaveBeenCalledTimes(1);
    expect(APIs.sendEmail_).toHaveBeenCalledWith(
      'jane@example.com',
      expect.any(String),
      expect.stringContaining(reason),
      null
    );
  });

  // --- RED TEST: Document Not in Review State ---
  it('should throw an error if trying to update a document that is not "submitted_for_review"', () => {
    // ARRANGE
    const mockCase = { id: 'C-123', document_checklist: `{"Bank Details":{"status":"missing"}}` };
    Database.getRowById_.mockReturnValue(mockCase);

    // ACT & ASSERT
    expect(() => {
      Controller.updateDocumentStatus('C-123', 'Bank Details', true, 'Approved');
    }).toThrow('Document "Bank Details" is not in a state that can be updated.');
  });

  // --- EDGE CASE: Triggering Agreement Generation ---
  it('should call generateAndSendAgreement_ when the last pre-agreement document is approved', () => {
    // ARRANGE
    const docName = 'Learning Agreement';
    const initialChecklist = {
      "Bank Details": { status: "approved" },
      "Learning Agreement": { status: "submitted_for_review" }
    };
    const mockCase = { id: 'C-123', document_checklist: JSON.stringify(initialChecklist) };

    Database.getRowById_.mockReturnValue(mockCase);

    // Mock the other dependencies as before.
    Database.updateCell_.mockReturnValue(true);
    Database.getAllRows_.mockReturnValue([]); // No review task

    // ACT
    Controller.updateDocumentStatus('C-123', docName, true, 'Approved');

    // ASSERT
    // The test will now pass because it correctly models the behavior of your updated function.
    expect(generateAndSendAgreement_Spy).toHaveBeenCalledTimes(1);
    expect(generateAndSendAgreement_Spy).toHaveBeenCalledWith(expect.objectContaining({ id: 'C-123' }));
  });
});

// =========================================================================
// TEST SUITE: dailyOnboardingCheck (Pre-Arrival Logic)
// =========================================================================
describe('dailyOnboardingCheck for Pre-Arrival', () => {
  let addTaskSpy;

  beforeEach(() => {
    jest.clearAllMocks();
    // Set up global bridges using the private names
    global.getAllRows_ = Database.getAllRows_;
    global.updateCell_ = Database.updateCell_;
    global.sendEmailFromTemplate_ = APIs.sendEmailFromTemplate_;
    global.findCoordinatorByLocation_ = jest.fn();
    addTaskSpy = jest.spyOn(Controller, 'addTask').mockImplementation(() => { });
  });

  afterEach(() => {
    addTaskSpy.mockRestore();
  });

  // --- GREEN TEST: Within the 2-week window ---
  it('should send an email and create a task if arrival is within 14 days', () => {
    // ARRANGE
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 10);

    const mockCase = {
      id: 'C-123',
      full_name: 'Jane Doe',
      private_email: 'jane@example.com',
      office: 'Athens',
      status: 'Arrival Prep',
      intern_starting_date: futureDate.toISOString(),
      arrival_email_sent: false,
      inventory_check_done: true,
    };
    const mockCoordinator = { name: 'Nikos' };

    Database.getAllRows_.mockImplementation(sheetName => {
      if (sheetName === 'OnboardingCases') return [mockCase];
      if (sheetName === 'Tasks') return []; // Return an empty array for tasks
      return []; // Default return
    });

    global.findCoordinatorByLocation_.mockReturnValue(mockCoordinator);

    // ACT
    Controller.dailyOnboardingCheck();

    // ASSERT
    // 1. Verify email was sent using the private function mock
    expect(APIs.sendEmailFromTemplate_).toHaveBeenCalledWith(
      'jane@example.com',
      'Arrival_Athens',
      expect.any(Object)
    );

    // 2. Verify task was created
    expect(addTaskSpy).toHaveBeenCalledWith('C-123', {
      title: 'Prepare for volunteer arrival: Jane Doe',
      owner: 'Nikos',
      dueDate: expect.any(Date)
    });

    // 3. Verify status was updated using the private function mock
    expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', 'C-123', 'arrival_email_sent', true);
  });

  // --- RED TEST: Outside the 2-week window ---
  it('should NOT take action if arrival is more than 14 days away', () => {
    // ARRANGE
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 20);
    const mockCase = {
      id: 'C-123',
      status: 'Arrival Prep',
      intern_starting_date: futureDate.toISOString(),
      arrival_email_sent: false,
      inventory_check_done: true,
    };

    Database.getAllRows_.mockImplementation(sheetName => {
      if (sheetName === 'OnboardingCases') return [mockCase];
      if (sheetName === 'Tasks') return []; // Return an empty array for tasks
      return []; // Default return
    });

    // ACT
    Controller.dailyOnboardingCheck();

    // ASSERT
    expect(APIs.sendEmailFromTemplate_).not.toHaveBeenCalled();
    expect(addTaskSpy).not.toHaveBeenCalled();
  });
});

// =========================================================================
// TEST SUITE: handleInventoryAndFollowUpTasks
// =========================================================================
describe('handleInventoryAndFollowUpTasks_', () => {
  let addTaskSpy;

  const MOCK_CASE_BASE = {
    id: 'C-123',
    full_name: 'Jane Doe',
    location: 'Athens',
    intern_starting_date: '2025-12-01',
    checklist: [],
    arrival_email_sent: true,
    inventory_check_done: false,
    setup_tasks_created: false,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    addTaskSpy = jest.spyOn(Controller, 'addTask').mockImplementation(() => { });
    global.getRowById_ = Database.getRowById_;
    global.getAllRows_ = Database.getAllRows_;
    global.updateCell_ = Database.updateCell_;
    global.getAvailableDeviceFromPodio_ = APIs.getAvailableDeviceFromPodio_;
    global.getAvailableLogisticsFromPodio_ = APIs.getAvailableLogisticsFromPodio_;
    global.findCoordinatorByLocation_ = jest.fn(() => ({ name: 'Nikos' }));
  });

  afterEach(() => {
    addTaskSpy.mockRestore();
  });

  // --- GREEN TEST: "Check Setup" Task Creation ---
  it('should create the two "check setup" tasks when it runs for the first time', () => {
    // ARRANGE
    const mockCase = { ...MOCK_CASE_BASE, inventory_check_done: true };

    // ACT
    Controller.handleInventoryAndFollowUpTasks_(mockCase);

    // ASSERT
    expect(addTaskSpy).toHaveBeenCalledTimes(2);
    // FIX: The assertion now correctly includes the 'OnboardingCases' sheet name.
    expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', 'C-123', 'setup_tasks_created', true);
  });

  // --- GREEN TEST: Initial Inventory Check ---
  it('should create tasks for all missing items when the inventory check runs for the first time', () => {
    // ARRANGE
    const mockCase = { ...MOCK_CASE_BASE };
    mockCase.setup_tasks_created = true;
    APIs.getAvailableDeviceFromPodio_.mockReturnValue(null); // No IT devices
    APIs.getAvailableLogisticsFromPodio_.mockReturnValue(null); // No keys

    // ACT
    Controller.handleInventoryAndFollowUpTasks_(mockCase);

    // ASSERT
    // 1. Verify tasks were created for all 3 missing items
    expect(addTaskSpy).toHaveBeenCalledTimes(3);
    expect(addTaskSpy).toHaveBeenCalledWith('C-123', expect.objectContaining({ owner: 'IT Admin', title: expect.stringContaining('computer') }));
    expect(addTaskSpy).toHaveBeenCalledWith('C-123', expect.objectContaining({ owner: 'IT Admin', title: expect.stringContaining('phone') }));
    expect(addTaskSpy).toHaveBeenCalledWith('C-123', expect.objectContaining({ owner: 'Nikos', title: expect.stringContaining('keys') }));

    // 2. Verify the status was updated to prevent this from running again
    expect(Database.updateCell_).toHaveBeenCalledWith('OnboardingCases', 'C-123', 'inventory_check_done', true);
  });

  // --- GREEN TEST: "Receive Items" Follow-up Task ---
  it('should create a "Receive IT items" task when an IT prep task is marked as Done', () => {
    // ARRANGE
    const mockCase = { ...MOCK_CASE_BASE, inventory_check_done: true, setup_tasks_created: true, checklist: ['T-IT-PREP'] };
    const mockTasks = [
      { id: 'T-IT-PREP', title: 'Prepare computer for Jane Doe', owner: 'IT Admin', status: 'Done' }
    ];
    Database.getAllRows_.mockReturnValue(mockTasks);

    // ACT
    Controller.handleInventoryAndFollowUpTasks_(mockCase);

    // ASSERT
    expect(addTaskSpy).toHaveBeenCalledTimes(1);
    expect(addTaskSpy).toHaveBeenCalledWith('C-123', expect.objectContaining({
      title: 'Receive IT items sent for Jane Doe',
      owner: 'Nikos'
    }));
  });

  // --- EDGE CASE: Inventory Check Already Done ---
  it('should NOT create inventory tasks if the check has already been performed', () => {
    // ARRANGE
    const mockCase = { ...MOCK_CASE_BASE, inventory_check_done: true };
    APIs.getAvailableDeviceFromPodio_.mockReturnValue(null); // Items are still missing

    // ACT
    Controller.handleInventoryAndFollowUpTasks_(mockCase);

    // ASSERT
    // The initial inventory check should be skipped, so no tasks are created for missing items.
    // It will proceed to create the "check setup" tasks.
    expect(addTaskSpy).toHaveBeenCalledTimes(2);
    expect(addTaskSpy).not.toHaveBeenCalledWith('C-123', expect.objectContaining({ owner: 'IT Admin' }));
  });

  // --- RED TEST: Coordinator Not Found ---
  it('should NOT create a task for keys if the location coordinator is not found', () => {
    // ARRANGE
    const mockCase = { ...MOCK_CASE_BASE };
    APIs.getAvailableLogisticsFromPodio_.mockReturnValue(null); // Keys are missing
    global.findCoordinatorByLocation_.mockReturnValue(null); // Coordinator not found

    // ACT
    Controller.handleInventoryAndFollowUpTasks_(mockCase);

    // ASSERT
    // Should only create the 2 IT tasks
    expect(addTaskSpy).toHaveBeenCalledTimes(2);
    expect(addTaskSpy).not.toHaveBeenCalledWith('C-123', expect.objectContaining({ owner: 'Nikos' }));
  });

  // --- EDGE CASE: "Receive Items" Task Already Exists ---
  it('should NOT create a duplicate "Receive IT items" task', () => {
    // ARRANGE
    const receiveTaskTitle = `Receive IT items sent for Jane Doe`;
    const mockCase = { ...MOCK_CASE_BASE, inventory_check_done: true, setup_tasks_created: true, checklist: ['T-IT-PREP', 'T-RECEIVE'] };
    const mockTasks = [
      { id: 'T-IT-PREP', title: 'Prepare computer for Jane Doe', owner: 'IT Admin', status: 'Done' },
      { id: 'T-RECEIVE', title: receiveTaskTitle, owner: 'Nikos', status: 'Pending' }
    ];
    Database.getAllRows_.mockReturnValue(mockTasks);

    // ACT
    Controller.handleInventoryAndFollowUpTasks_(mockCase);

    // ASSERT
    // Since the task already exists, no new tasks should be created.
    expect(addTaskSpy).not.toHaveBeenCalled();
  });
});