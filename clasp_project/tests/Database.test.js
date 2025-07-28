const db = require("../src/Database");

// Mock function variables to hold instances for assertion checks.
let mockGetSheetByName;

// Set up the global mock for the SpreadsheetApp service.
global.SpreadsheetApp = {
  getActiveSpreadsheet: jest.fn(() => ({
    getSheetByName: (sheetName) => mockGetSheetByName(sheetName),
  })),
};

// =========================================================================
// TEST SUITE: getInventory
// =========================================================================
describe('getInventory', () => {
  
  // --- GREEN TEST: Successful Case ---
  it('should return all items from the inventory sheet', () => {
    // ARRANGE
    const mockInventory = [
      ['id', 'type', 'status', 'assigned_to'],
      ['D-01', 'Laptop', 'Available', ''],
    ];
    mockGetSheetByName = jest.fn().mockReturnValue({
      getDataRange: () => ({ getValues: () => mockInventory }),
    });
    const expectedJson = [{ id: 'D-01', type: 'Laptop', status: 'Available', assigned_to: '' }];

    // ACT
    const result = db.getInventory();

    // ASSERT
    expect(result).toEqual(expectedJson);
    expect(mockGetSheetByName).toHaveBeenCalledWith('IT_Inventory_Example');
  });

  // --- EDGE CASE: Empty Sheet ---
  it('should return an empty array if the inventory sheet has only a header', () => {
    // ARRANGE
    const headerOnly = [['id', 'type', 'status', 'assigned_to']];
    mockGetSheetByName = jest.fn().mockReturnValue({
      getDataRange: () => ({ getValues: () => headerOnly }),
    });

    // ACT
    const result = db.getInventory();

    // ASSERT
    expect(result).toEqual([]);
  });
  
  // --- RED TEST: Sheet Not Found ---
  it('should throw an error if the inventory sheet does not exist', () => {
    // ARRANGE
    mockGetSheetByName = jest.fn().mockReturnValue(null);

    // ACT & ASSERT
    expect(() => {
      db.getInventory();
    }).toThrow('Sheet with name "IT_Inventory_Example" not found.');
  });
});


// =========================================================================
// TEST SUITE: updateTaskStatus
// =========================================================================
describe('updateTaskStatus', () => {
  let mockSetValue;
  let mockGetRange;

  beforeEach(() => {
    mockSetValue = jest.fn();
    mockGetRange = jest.fn(() => ({ setValue: mockSetValue }));
  });

  // --- GREEN TEST: Successful Update ---
  it('should update the status of the correct task and return true', () => {
    // ARRANGE
    const mockTasks = [['id', 'owner', 'due_date', 'status'], ['T-02', 'Erika', '2025-09-10', 'Pending']];
    mockGetSheetByName = jest.fn().mockReturnValue({
      getDataRange: () => ({ getValues: () => mockTasks }),
      getRange: mockGetRange,
    });

    // ACT
    const result = db.updateTaskStatus('T-02', 'Done');

    // ASSERT
    expect(result).toBe(true);
    expect(mockGetRange).toHaveBeenCalledWith(2, 4);
    expect(mockSetValue).toHaveBeenCalledWith('Done');
  });

  // --- RED TEST: Task ID Not Found ---
  it('should return false if the task ID is not found', () => {
    // ARRANGE
    const mockTasks = [['id', 'status'], ['T-01', 'Pending']];
    mockGetSheetByName = jest.fn().mockReturnValue({
      getDataRange: () => ({ getValues: () => mockTasks }),
      getRange: mockGetRange,
    });

    // ACT
    const result = db.updateTaskStatus('T-99', 'Done');

    // ASSERT
    expect(result).toBe(false);
    expect(mockSetValue).not.toHaveBeenCalled();
  });

  // --- RED TEST: Missing Status Column ---
  it('should return false if the sheet is missing the "status" column', () => {
    // ARRANGE
    const malformedTasks = [['id', 'owner'], ['T-01', 'Max']]; // No 'status' header
    mockGetSheetByName = jest.fn().mockReturnValue({
      getDataRange: () => ({ getValues: () => malformedTasks }),
      getRange: mockGetRange,
    });
      
    // ACT
    const result = db.updateTaskStatus('T-01', 'Done');
      
    // ASSERT
    expect(result).toBe(false);
    expect(mockSetValue).not.toHaveBeenCalled();
  });
});


// =========================================================================
// TEST SUITE: getOnboardingDetails
// =========================================================================
describe('getOnboardingDetails', () => {
  beforeEach(() => {
    mockGetSheetByName = jest.fn(sheetName => {
      const mockData = {
        OnboardingCases: [
          ['id', 'full_name', 'checklist', 'assigned_devices', 'uploaded_documents'],
          ['C-123', 'Max Mustermann', '["T-01"]', '["D-01"]', '["file_id_123"]'],
          ['C-456', 'Erika Musterfrau', '[]', null, '["file_id_456"]']
        ],
        Tasks: [['id', 'owner', 'due_date', 'status'], ['T-01', 'Max', '2025-08-15', 'Pending']],
        IT_Inventory_Example: [['id', 'type', 'status', 'assigned_to'], ['D-01', 'Laptop', 'In Use', 'Max']]
      };
      
      const sheetData = mockData[sheetName];
      if (sheetData) {
        return { getDataRange: () => ({ getValues: () => sheetData }) };
      }
      return null;
    });
  });

  // --- GREEN TEST: Full Data Population ---
  it('should return full case details with populated nested data', () => {
    // ARRANGE
    const expectedDetails = {
      id: 'C-123',
      full_name: 'Max Mustermann',
      checklist: [{ id: 'T-01', owner: 'Max', due_date: '2025-08-15', status: 'Pending' }],
      assigned_devices: [{ id: 'D-01', type: 'Laptop', status: 'In Use', assigned_to: 'Max' }],
      uploaded_documents: ['https://drive.google.com/file/d/file_id_123']
    };

    // ACT
    const result = db.getOnboardingDetails('C-123');

    // ASSERT
    expect(result).toEqual(expectedDetails);
  });

  // --- RED TEST: Case Not Found ---
  it('should return null if the case ID does not exist', () => {
    // ACT
    const result = db.getOnboardingDetails('C-999');

    // ASSERT
    expect(result).toBeNull();
  });

  // --- EDGE CASE: Empty or Null Linked Data ---
  it('should correctly handle cases with empty or null arrays for linked data', () => {
    // ARRANGE
     const expectedDetails = {
      id: 'C-456',
      full_name: 'Erika Musterfrau',
      checklist: [], // Should be an empty array
      assigned_devices: [], // Should be an empty array, not null
      uploaded_documents: ['https://drive.google.com/file/d/file_id_456']
    };

    // ACT
    const result = db.getOnboardingDetails('C-456');

    // ASSERT
    expect(result).toEqual(expectedDetails);
  });
  
  // --- RED TEST: Dependent Sheet Missing ---
  it('should throw an error if a dependent sheet like "Tasks" is missing', () => {
    // ARRANGE
    // Override the mock to simulate the "Tasks" sheet not being found
    mockGetSheetByName.mockImplementation(sheetName => {
      if (sheetName === 'Tasks') return null; // Simulate missing sheet
      const mockData = {
        OnboardingCases: [
          ['id', 'checklist'],
          ['C-123', '["T-01"]']
        ]
      };
      const sheetData = mockData[sheetName];
      return { getDataRange: () => ({ getValues: () => sheetData }) };
    });

    // ACT & ASSERT
    expect(() => {
      db.getOnboardingDetails('C-123');
    }).toThrow('Sheet with name "Tasks" not found.');
  });
});

// =========================================================================
// TEST SUITE: addCase
// =========================================================================
describe('addCase', () => {
  let mockAppendRow;
  let mockGetRange;

  beforeEach(() => {
    // Set up a mock for appendRow and getRange before each test
    mockAppendRow = jest.fn();
    const headers = ['id', 'first_name', 'last_name', 'full_name', 'private_email', 'iban', 'status', 'intern_starting_date', 'supervisor', 'checklist', 'assigned_devices', 'notes', 'uploaded_documents'];
    mockGetRange = jest.fn(() => ({
      getValues: () => [headers] // Mock returning the header row
    }));

    mockGetSheetByName = jest.fn().mockReturnValue({
      appendRow: mockAppendRow,
      getRange: mockGetRange,
      getLastColumn: () => headers.length,
    });
  });

  // --- GREEN TEST: Successful Creation ---
  it('should add a new row with correct data and return the new case object', () => {
    // ARRANGE
    const inputData = {
      firstName: 'Erika',
      lastName: 'Musterfrau',
      privateEmail: 'erika.musterfrau@email.com',
      internStartingDate: '2025-10-01',
    };

    // ACT
    const result = db.addCase(inputData);

    // ASSERT
    // 1. Check that appendRow was called once
    expect(mockAppendRow).toHaveBeenCalledTimes(1);

    // 2. Check the data sent to appendRow has the correct values and order
    const appendedRow = mockAppendRow.mock.calls[0][0];
    expect(appendedRow[1]).toBe('Erika'); // first_name
    expect(appendedRow[3]).toBe('Erika Musterfrau'); // full_name
    expect(appendedRow[6]).toBe('In Vorbereitung'); // default status

    // 3. Check that the returned object contains the generated ID
    expect(result.id).toMatch(/^C-\d+$/);
    expect(result.full_name).toBe('Erika Musterfrau');
  });

  // --- RED TEST: Missing Mandatory Field ---
  it('should throw an error if a mandatory field is missing', () => {
    // ARRANGE
    const incompleteData = {
      // firstName is missing
      lastName: 'Musterfrau',
      privateEmail: 'erika.musterfrau@email.com',
      internStartingDate: '2025-10-01',
    };

    // ACT & ASSERT
    expect(() => {
      db.addCase(incompleteData);
    }).toThrow('Mandatory field "firstName" is missing.');
  });
  
  // --- EDGE CASE: Input with Extra Unnecessary Data ---
  it('should ignore extra properties in the input data object', () => {
    // ARRANGE
    const extraData = {
      firstName: 'Max',
      lastName: 'Mustermann',
      privateEmail: 'max.mustermann@email.com',
      internStartingDate: '2025-11-01',
      favoriteColor: 'Blue', // This property should be ignored
    };

    // ACT & ASSERT
    // We just need to ensure it doesn't throw an error and that appendRow is called.
    expect(() => {
      db.addCase(extraData);
    }).not.toThrow();
    expect(mockAppendRow).toHaveBeenCalledTimes(1);
  });
});

// =========================================================================
// TEST SUITE: addDocument
// =========================================================================
describe('addDocument', () => {
  let mockSetValue;
  let mockGetRange;

  beforeEach(() => {
    mockSetValue = jest.fn();
    mockGetRange = jest.fn(() => ({ setValue: mockSetValue }));

    const headers = ['id', 'first_name', 'last_name', 'full_name', 'private_email', 'iban', 'status', 'intern_starting_date', 'supervisor', 'checklist', 'assigned_devices', 'notes', 'uploaded_documents'];
    const mockCases = [
      headers,
      ['C-123', 'Max', 'Mustermann', 'Max Mustermann', '', '', '', '', '', '', '', '', '["doc_id_1"]'],
      ['C-456', 'Erika', 'Musterfrau', 'Erika Musterfrau', '', '', '', '', '', '', '', '', '[]']
    ];

    mockGetSheetByName = jest.fn().mockReturnValue({
      // Return a fresh copy of the array each time to prevent mutation issues.
      getDataRange: () => ({ getValues: () => [...mockCases] }), 
      getRange: mockGetRange,
    });
  });

  // --- GREEN TEST: Appending to an existing list ---
  it('should correctly prepare and write the updated document list', () => {
    // ACT
    const result = db.addDocument('C-123', 'doc_id_2');

    // ASSERT
    expect(result).toBe(true);
    expect(mockGetRange).toHaveBeenCalledWith(2, 13);
    expect(mockSetValue).toHaveBeenCalledWith('["doc_id_1","doc_id_2"]');
  });

  // --- EDGE CASE: Adding to an empty list ---
  it('should create a new list when adding to a case with no documents', () => {
    // ACT
    const result = db.addDocument('C-456', 'doc_id_3');
    
    // ASSERT
    expect(result).toBe(true);
    expect(mockGetRange).toHaveBeenCalledWith(3, 13);
    expect(mockSetValue).toHaveBeenCalledWith('["doc_id_3"]');
  });

  // --- RED TEST: Case Not Found ---
  it('should return false if the case ID is not found', () => {
    // ACT
    const result = db.addDocument('C-999', 'doc_id_fail');
    
    // ASSERT
    expect(result).toBe(false);
    expect(mockSetValue).not.toHaveBeenCalled();
  });
});

// =========================================================================
// TEST SUITE: addTask
// =========================================================================
describe('addTask', () => {
  let mockAppendRow;

  beforeEach(() => {
    // This setup is consistent with your addCase test.
    mockAppendRow = jest.fn();
    const headers = ['id', 'owner', 'due_date', 'status'];
    
    mockGetSheetByName = jest.fn().mockReturnValue({
      appendRow: mockAppendRow,
      getRange: () => ({ getValues: () => [headers] }),
      getLastColumn: () => headers.length
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // --- GREEN TEST: Successful Creation ---
  it('should add a new row with correct data and return the new task object', () => {
    // ARRANGE
    const inputData = {
      owner: 'Max Mustermann',
      dueDate: '2025-12-01',
    };

    // ACT
    const result = db.addTask(inputData);

    // ASSERT
    // 1. Check that the returned object is correct
    expect(result.id).toMatch(/^T-\d+$/);
    expect(result.owner).toBe('Max Mustermann');
    expect(result.status).toBe('Pending');

    // 2. Check that the appendRow mock was called with the correct data
    expect(mockAppendRow).toHaveBeenCalledTimes(1);
    const appendedRowData = mockAppendRow.mock.calls[0][0];
    
    // 3. Verify the contents of the appended row array
    expect(appendedRowData[0]).toMatch(/^T-\d+$/); // id
    expect(appendedRowData[1]).toBe('Max Mustermann');   // owner
    expect(appendedRowData[2]).toBe('2025-12-01');     // due_date
    expect(appendedRowData[3]).toBe('Pending');        // status
  });

  // --- RED TEST: Missing Mandatory Field ---
  it('should throw an error if a mandatory field is missing', () => {
    // ARRANGE
    const incompleteData = {
      owner: 'Max Mustermann' // dueDate is missing
    };

    // ACT & ASSERT
    expect(() => {
      db.addTask(incompleteData);
    }).toThrow('Mandatory field "dueDate" is missing.');
    
    // Ensure no attempt was made to write to the sheet
    expect(mockAppendRow).not.toHaveBeenCalled();
  });
});