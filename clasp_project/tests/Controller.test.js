// Import the Controller, which is the module we are now testing.
const Controller = require("../src/Controller");

// Mock the entire Database module.
jest.mock("../src/Database", () => ({
  getAllRows: jest.fn(),
  getRowById: jest.fn(),
  updateCell: jest.fn(),
  appendRow: jest.fn(),
  deleteRow: jest.fn(),
}), { virtual: true });

//Mock the API module. 
jest.mock("../src/APIs", () => ({ 
    sendWelcomeEmail: jest.fn(),
    saveFileToDrive: jest.fn(),
 }), { virtual: true });


// Import the mocked modules to control their behaviour.
const Database = require("../src/Database");
const APIs = require("../src/APIs");


// This block runs before each test, placing our mocked database functions
// into the global scope so the Controller can find them.
beforeEach(() => {
  // Reset mocks to ensure a clean state for every test.
  jest.clearAllMocks();

  // Manually attach the mocked file functions to the global object.
  //Database
  global.getAllRows_ = Database.getAllRows;
  global.getRowById_ = Database.getRowById;
  global.updateCell_ = Database.updateCell;
  global.appendRow_ = Database.appendRow;

  //Database
  global.sendWelcomeEmail_ = APIs.sendWelcomeEmail;
  global.saveFileToDrive_ = APIs.saveFileToDrive;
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
    const rawCase = { id: 'C-123', checklist: '["T-01"]', assigned_devices: '["D-01"]', uploaded_documents: '["file123"]' };
    Database.getRowById.mockReturnValue(rawCase);
    
    // 2. Mock the related data returned by the database.
    const mockTasks = [{ id: 'T-01', status: 'Pending' }];
    const mockDevices = [{ id: 'D-01', type: 'Laptop' }];
    Database.getAllRows.mockImplementation(sheetName => {
      if (sheetName === 'Tasks') return mockTasks;
      if (sheetName === 'IT_Inventory_Example') return mockDevices;
      return [];
    });

    // 3. Define the final, assembled object we expect.
    const expectedDetails = {
      id: 'C-123',
      checklist: [{ id: 'T-01', status: 'Pending' }],
      assigned_devices: [{ id: 'D-01', type: 'Laptop' }],
      uploaded_documents: ['https://drive.google.com/file/d/file123']
    };

    // ACT
    const result = Controller.getOnboardingDetails('C-123');

    // ASSERT
    // Check that the controller correctly assembled the final object.
    expect(result).toEqual(expectedDetails);
    // Check that the correct database functions were called.
    expect(Database.getRowById).toHaveBeenCalledWith('OnboardingCases', 'C-123');
  });

  // --- RED TEST: Case Not Found ---
  it('should return null if the database returns null for the case', () => {
    // ARRANGE: Mock the database to return null.
    Database.getRowById.mockReturnValue(null);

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
  
  beforeEach(() => jest.clearAllMocks());

  // --- GREEN TEST: Successful Creation ---
  it('should prepare a new case object and pass it to the database', () => {
    // ARRANGE
    const inputData = { firstName: 'Jane', lastName: 'Doe', privateEmail: 'jane@test.com', internStartingDate: '2025-01-01' };

    // ACT
    const result = Controller.addCase(inputData);

    // ASSERT
    // 1. Check that the controller created the object correctly before saving.
    expect(result.id).toMatch(/^C-\d+$/);
    expect(result.full_name).toBe('Jane Doe');
    expect(result.status).toBe('In Vorbereitung');
    
    // 2. Check that the controller called the database with the correct arguments.
    expect(Database.appendRow).toHaveBeenCalledTimes(1);
    expect(Database.appendRow).toHaveBeenCalledWith('OnboardingCases', result);
  });

  // --- RED TEST: Missing Mandatory Field ---
  it('should throw an error and not call the database if data is missing', () => {
    // ARRANGE
    const incompleteData = { firstName: 'Jane', lastName: 'Doe' };

    // ACT & ASSERT
    expect(() => Controller.addCase(incompleteData)).toThrow('Mandatory field "privateEmail" is missing.');
    expect(Database.appendRow).not.toHaveBeenCalled();
  });
});


// =========================================================================
// TEST SUITE: addDocument
// =========================================================================
describe('addDocument', () => {
  
  beforeEach(() => jest.clearAllMocks());

  // --- GREEN TEST: Appending to an existing list ---
  it('should read, update, and write the document list', () => {
    // ARRANGE
    const rawCase = { id: 'C-123', uploaded_documents: '["file1"]' };
    Database.getRowById.mockReturnValue(rawCase); // Mock the read operation
    Database.updateCell.mockReturnValue(true); // Mock the write operation

    // ACT
    const result = Controller.addDocument('C-123', 'file2');

    // ASSERT
    expect(result).toBe(true);
    // Check that the controller called the database with the correctly updated JSON string.
    expect(Database.updateCell).toHaveBeenCalledWith('OnboardingCases', 'C-123', 'uploaded_documents', '["file1","file2"]');
  });

  // --- EDGE CASE: Adding to an empty list ---
  it('should create a new list if one does not exist', () => {
    // ARRANGE
    const rawCase = { id: 'C-123', uploaded_documents: '[]' };
    Database.getRowById.mockReturnValue(rawCase);
    Database.updateCell.mockReturnValue(true);

    // ACT
    Controller.addDocument('C-123', 'file1');

    // ASSERT
    expect(Database.updateCell).toHaveBeenCalledWith('OnboardingCases', 'C-123', 'uploaded_documents', '["file1"]');
  });

  // --- RED TEST: Case Not Found ---
  it('should return false if the case ID is not found', () => {
    // ARRANGE
    Database.getRowById.mockReturnValue(null);

    // ACT
    const result = Controller.addDocument('C-999', 'file1');

    // ASSERT
    expect(result).toBe(false);
    expect(Database.updateCell).not.toHaveBeenCalled();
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
      internStartingDate: '2025-10-01'
    };

    // ACT: Call the high-level business logic function.
    const newCase = Controller.processNewOnboardingCase(caseData);

    // ASSERT:
    // 1. Verify that the controller prepared the case data correctly.
    expect(newCase.full_name).toBe('Jane Doe');

    // 2. Verify that the database was called with this new case data.
    expect(Database.appendRow).toHaveBeenCalledWith('OnboardingCases', newCase);

    // 3. Verify that the APIs module was called to send the email.
    expect(APIs.sendWelcomeEmail).toHaveBeenCalledTimes(1);
    expect(APIs.sendWelcomeEmail).toHaveBeenCalledWith(newCase.private_email, newCase.first_name);
  });
});

// =========================================================================
// TEST SUITE: uploadAndAssignDocument
// =========================================================================
describe('uploadAndAssignDocument', () => {
  it('should save a file via the API and add the new ID to the case in the database', () => {
    // ARRANGE
    const caseId = 'C-123';
    const mockFileBlob = { name: 'contract.pdf', bytes: [1,2,3] };
    const newFileId = 'mock_file_id_12345';

    // 1. Mock the API layer to return a fake file ID.
    APIs.saveFileToDrive.mockReturnValue(newFileId);
    
    // 2. Mock the Database layer's read-and-write operations.
    const rawCase = { id: caseId, uploaded_documents: '["old_file_id"]' };
    Database.getRowById.mockReturnValue(rawCase);
    Database.updateCell.mockReturnValue(true);

    // ACT: Call the high-level controller function.
    const result = Controller.uploadAndAssignDocument(caseId, mockFileBlob);

    // ASSERT
    // 1. Verify the API was called correctly to save the file.
    expect(APIs.saveFileToDrive).toHaveBeenCalledWith(caseId, mockFileBlob);

    // 2. Verify the Database was called correctly to append the new ID.
    const expectedJson = '["old_file_id","mock_file_id_12345"]';
    expect(Database.updateCell).toHaveBeenCalledWith('OnboardingCases', caseId, 'uploaded_documents', expectedJson);

    // 3. Verify the final return value.
    expect(result).toBe(true);
  });
});
