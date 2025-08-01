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
        expect(APIs.sendEmail_).toHaveBeenCalledWith(newCase.private_email, expectedSubject, expectedBody);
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

  // --- GREEN TEST: Successful Creation and Notification ---
  it('should save a task, create a calendar event, and send an email', () => {
    // ARRANGE
    const inputData = { title: 'Review Documents', owner: 'Max Mustermann', dueDate: '2025-10-01' };
    APIs.getRoleEmails_.mockReturnValue(['max.mustermann@example.com']);

    // ACT
    const result = Controller.addTask(inputData);

    // ASSERT
    // 1. Verify the task was sent to the database correctly.
    expect(Database.appendRow_).toHaveBeenCalledTimes(1);
    expect(Database.appendRow_).toHaveBeenCalledWith('Tasks', expect.objectContaining({
      title: 'Review Documents',
      owner: 'Max Mustermann',
      status: 'Pending',
    }));

    // 2. Verify the notification APIs were called.
    expect(APIs.createCalendarEvent_).toHaveBeenCalledTimes(1);
    expect(APIs.sendEmail_).toHaveBeenCalledTimes(1);
    expect(APIs.sendEmail_).toHaveBeenCalledWith(
      'max.mustermann@example.com',
      'New Task Assigned: Review Documents',
      expect.any(String) // The exact body is business logic we trust is correct
    );
    
    // 3. Verify a complete task object was returned.
    expect(result.id).toMatch(/^T-\d+$/);
  });

  // --- RED TEST: Missing Mandatory Field ---
  it('should throw an error if a mandatory field is missing', () => {
    // ARRANGE
    const incompleteData = { owner: 'Max Mustermann' }; // Missing title and dueDate

    // ACT & ASSERT
    expect(() => {
      Controller.addTask(incompleteData);
    }).toThrow('Mandatory field "title" is missing.');

    // Verify no external calls were made.
    expect(Database.appendRow_).not.toHaveBeenCalled();
    expect(APIs.createCalendarEvent_).not.toHaveBeenCalled();
    expect(APIs.sendEmail_).not.toHaveBeenCalled();
  });

  // --- EDGE CASE: Owner Not Found ---
  it('should still create the task but not send notifications if owner email is not found', () => {
    // ARRANGE
    const inputData = { title: 'Review Documents', owner: 'Unknown User', dueDate: '2025-10-01' };
    APIs.getRoleEmails_.mockReturnValue([]); // Simulate no email found for this owner

    // ACT
    Controller.addTask(inputData);

    // ASSERT
    // 1. Verify the task was still saved to the database.
    expect(Database.appendRow_).toHaveBeenCalledTimes(1);

    // 2. Verify NO notifications were sent.
    expect(APIs.createCalendarEvent_).not.toHaveBeenCalled();
    expect(APIs.sendEmail_).not.toHaveBeenCalled();
  });
});

// =========================================================================
// TEST SUITE: checkAndAssignInventory
// =========================================================================
describe('checkAndAssignInventory', () => {
    // Define mock data for reuse
    const MOCK_CASE = {
        id: 'C-123',
        full_name: 'Jane Doe',
        location: 'Athens',
        intern_starting_date: '2025-12-01',
        assigned_devices: '[]' // Important for updateCaseField logic
    };
    const MOCK_LAPTOP = { id: 'podio_laptop_123' };
    const MOCK_PHONE = { id: 'podio_phone_456' };
    const MOCK_KEYS = { id: 'podio_key_789' };

    beforeEach(() => {
        // Set up mocks for the *external* dependencies
        Database.getRowById_.mockReturnValue(MOCK_CASE);
        Database.updateCell_.mockReturnValue(true); // Mock for updateCaseField
    });



    it('should assign all devices and create no tasks when all items are available', () => {
        // ARRANGE
        APIs.getAvailableDeviceFromPodio_
            .mockReturnValueOnce(MOCK_LAPTOP)
            .mockReturnValueOnce(MOCK_PHONE);
        APIs.getAvailableLogisticsFromPodio_.mockReturnValue(MOCK_KEYS);

        // ACT
        const result = Controller.checkAndAssignInventory(MOCK_CASE.id);

        // ASSERT
        expect(APIs.assignDeviceInPodio_).toHaveBeenCalledTimes(2);
        expect(APIs.assignLogisticsInPodio_).toHaveBeenCalledTimes(1);
        expect(result).toEqual({ itTaskCreated: false, logisticsTaskCreated: false });
    });

    it('should create an IT task when a laptop is missing', () => {
        // ARRANGE
        APIs.getAvailableDeviceFromPodio_
            .mockReturnValueOnce(null)
            .mockReturnValueOnce(MOCK_PHONE);
        APIs.getAvailableLogisticsFromPodio_.mockReturnValue(MOCK_KEYS);

        // ACT
        const result = Controller.checkAndAssignInventory(MOCK_CASE.id);

        // ASSERT
        expect(result).toEqual({ itTaskCreated: true, logisticsTaskCreated: false });
    });

    it('should create a logistics task if keys are missing', () => {
        // ARRANGE
        APIs.getAvailableDeviceFromPodio_
            .mockReturnValueOnce(MOCK_LAPTOP)
            .mockReturnValueOnce(MOCK_PHONE);
        APIs.getAvailableLogisticsFromPodio_.mockReturnValue(null);

        // ACT
        const result = Controller.checkAndAssignInventory(MOCK_CASE.id);

        // ASSERT
        expect(result).toEqual({ itTaskCreated: false, logisticsTaskCreated: true });


    });

    it('should create two tasks when both IT equipment and keys are missing', () => {
        // ARRANGE
        APIs.getAvailableDeviceFromPodio_.mockReturnValue(null);
        APIs.getAvailableLogisticsFromPodio_.mockReturnValue(null);

        // ACT
        let result = Controller.checkAndAssignInventory(MOCK_CASE.id);

        // ASSERT
        expect(result).toEqual({ itTaskCreated: true, logisticsTaskCreated: true });
    });
});

// =========================================================================
// TEST SUITE: handleDocumentUpload
// =========================================================================
describe('handleDocumentUpload', () => {
  let submitSpy, addTaskSpy;

  beforeEach(() => {
    // Spy on the controller's own public methods for this integration test.
    submitSpy = jest.spyOn(Controller, 'submitDocumentForReview').mockImplementation(() => {});
    addTaskSpy = jest.spyOn(Controller, 'addTask').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // --- GREEN TEST: Successful Process ---
  it('should call submitDocumentForReview and then create a review task', () => {
    // ARRANGE
    const newFileId = 'new_file_id_123';
    submitSpy.mockReturnValue(newFileId);
    Database.getRowById_.mockReturnValue({ id: 'C-123', full_name: 'Jane Doe' });

    // ACT
    Controller.handleDocumentUpload('C-123', 'Bank Details', {});

    // ASSERT
    expect(submitSpy).toHaveBeenCalledTimes(1);
    expect(addTaskSpy).toHaveBeenCalledTimes(1);
    expect(addTaskSpy).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Review Bank Details for Jane Doe',
      owner: 'Berlin Admin'
    }));
  });

  // --- RED TEST: Submission Fails ---
  it('should not create a task if the initial submission fails', () => {
    // ARRANGE
    const submissionError = new Error('File is too large.');
    submitSpy.mockImplementation(() => { 
      throw submissionError; 
    });

    // ACT & ASSERT
    expect(() => {
      Controller.handleDocumentUpload('C-123', 'Bank Details', {});
    }).toThrow(submissionError);
    
    // Ensure the follow-up action (creating a task) was never started.
    expect(addTaskSpy).not.toHaveBeenCalled();
  });
});