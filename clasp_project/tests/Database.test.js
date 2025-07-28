const db = require("../src/Database");

// Mock function variables to hold instances for assertion checks.
let mockGetSheetByName;
let mockGetActiveSpreadsheet;



/**
 * @describe Test suite for the getAllData_ function.
 */
describe('getAllData_', () => {

  /**
   * @beforeEach Sets up the mock environment before each test is run.
   * This ensures a clean, predictable state for every test case.
   */
  beforeEach(() => {
    // Define the mock spreadsheet header.
    const header = ['id', 'first_name', 'last_name', 'full_name', 'private_email', 'iban', 'status', 'intern_starting_date', 'supervisor', 'checklist', 'assigned_devices', 'notes', 'uploaded_documents'];

    // Define mock data as a 2D array to simulate the output of sheet.getValues().
    const mockSheetValues = [
      header,
      ['C-123', 'Max', 'Mustermann', 'Max Mustermann', 'max@email.com', 'DE12...', 'Aktiv', new Date('2025-08-01'), 'Anna Koordinatorin', '["Task1","Task2"]', '["Laptop01"]', 'Wichtige Notiz', '["FileID123"]'],
      ['C-124', 'Erika', 'Musterfrau', 'Erika Musterfrau', 'erika@email.com', 'DE34...', 'In Vorbereitung', new Date('2025-09-01'), 'Jan Koordinator', '[]', '[]', '', '[]']
    ];

    // Create a stable mock for the getSheetByName function.
    mockGetSheetByName = jest.fn(() => ({
      getDataRange: jest.fn(() => ({
        getValues: jest.fn(() => mockSheetValues),
      })),
    }));

    // Create a stable mock for the getActiveSpreadsheet function.
    mockGetActiveSpreadsheet = jest.fn(() => ({
      getSheetByName: mockGetSheetByName,
    }));

    // Assign the mock to the global SpreadsheetApp object to simulate the GAS environment.
    global.SpreadsheetApp = {
      getActiveSpreadsheet: mockGetActiveSpreadsheet,
    };
  });

  // --- RED TEST 1: Sheet Not Found ---
  /**
   * @it Tests the error handling for a non-existent sheet.
   */
  it('should throw an error if the sheet is not found', () => {
    // ARRANGE: Set the mock to return null, simulating a sheet that is not found.
    mockGetSheetByName.mockReturnValue(null);
    const sheetName = 'NonExistentSheet';

    // ACT & ASSERT: Expect the function to throw a specific error.
    expect(() => {
      db.getAllData_(sheetName);
    }).toThrow(`Sheet with name "${sheetName}" not found.`);
  });

  // --- RED TEST 2: Header Only ---
  /**
   * @it Should return an empty array if the sheet contains only a header row.
   * This test covers the edge case of an empty (but valid) sheet.
   */
  it('should return an empty array for a sheet with only a header', () => {
    // ARRANGE: Override the default mock for a specific sheet name to return only a header.
    const headerOnly = [['id', 'first_name', 'last_name']];
    mockGetSheetByName.mockImplementation(sheetName => {
      if (sheetName === 'EmptySheet') {
        return {
          getDataRange: jest.fn(() => ({
            getValues: jest.fn(() => headerOnly),
          })),
        };
      }
      return null;
    });

    // ACT: Call the function with the name of our specially mocked sheet.
    const result = db.getAllData_('EmptySheet');

    // ASSERT: The result should be an empty array.
    expect(result).toEqual([]);
  });

  // ---- GREEN TEST: Aceptable Scenario ---- //
  /**
   * @it Verifies that the function correctly reads data from a mocked sheet
   * and transforms it into the expected JSON array format.
   */
  it('should read all data from a sheet and return it as a correctly formatted JSON array', () => {
    // ARRANGE: Define the expected JSON output.
    const expectedJson = [
      { id: 'C-123', first_name: 'Max', last_name: 'Mustermann', full_name: 'Max Mustermann', private_email: 'max@email.com', iban: 'DE12...', status: 'Aktiv', intern_starting_date: new Date('2025-08-01'), supervisor: 'Anna Koordinatorin', checklist: '["Task1","Task2"]', assigned_devices: '["Laptop01"]', notes: 'Wichtige Notiz', uploaded_documents: '["FileID123"]' },
      { id: 'C-124', first_name: 'Erika', last_name: 'Musterfrau', full_name: 'Erika Musterfrau', private_email: 'erika@email.com', iban: 'DE34...', status: 'In Vorbereitung', intern_starting_date: new Date('2025-09-01'), supervisor: 'Jan Koordinator', checklist: '[]', assigned_devices: '[]', notes: '', uploaded_documents: '[]' }
    ];

    // ACT: Execute the function being tested.
    const result = db.getAllData_('OnboardingCases');

    // ASSERT: Validate the output and the behavior of the mocks.
    expect(result).toEqual(expectedJson);
    expect(mockGetActiveSpreadsheet).toHaveBeenCalled();
    expect(mockGetSheetByName).toHaveBeenCalledWith('OnboardingCases');
  });
});

/**
 * @describe Test suite for the getOnboardings function.
 */
describe('getOnboardings', () => {

  /**
   * @beforeEach Sets up the mock environment before each test is run.
   */
  beforeEach(() => {
    mockGetSheetByName = jest.fn();
    mockGetActiveSpreadsheet = jest.fn(() => ({
      getSheetByName: mockGetSheetByName,
    }));

    global.SpreadsheetApp = {
      getActiveSpreadsheet: mockGetActiveSpreadsheet,
    };
  });

  // ---- GREEN TEST: Expected Scenario ----- //
  /**
   * @it Verifies that the function correctly fetches and processes data 
   * from the 'OnboardingCases' sheet.
   */
  it('should return all items from the OnboardingCases sheet as JSON', () => {
    // ARRANGE: Define the full header and mock data for the 'OnboardingCases' sheet.
    const header = ['id', 'first_name', 'last_name', 'full_name', 'private_email', 'iban', 'status', 'intern_starting_date', 'supervisor', 'checklist', 'assigned_devices', 'notes', 'uploaded_documents'];
    const mockSheetValues = [
      header,
      ['C-123', 'Max', 'Mustermann', 'Max Mustermann', 'max@email.com', 'DE12...', 'Aktiv', new Date('2025-08-01'), 'Anna Koordinatorin', '["Task1","Task2"]', '["Laptop01"]', 'Wichtige Notiz', '["FileID123"]']
    ];
    const expectedJson = [
      { id: 'C-123', first_name: 'Max', last_name: 'Mustermann', full_name: 'Max Mustermann', private_email: 'max@email.com', iban: 'DE12...', status: 'Aktiv', intern_starting_date: new Date('2025-08-01'), supervisor: 'Anna Koordinatorin', checklist: '["Task1","Task2"]', assigned_devices: '["Laptop01"]', notes: 'Wichtige Notiz', uploaded_documents: '["FileID123"]' }
    ];
    
    // Configure the mock to return the sheet data when 'OnboardingCases' is requested.
    mockGetSheetByName.mockImplementation(sheetName => {
      if (sheetName === 'OnboardingCases') {
        return {
          getDataRange: () => ({
            getValues: () => mockSheetValues,
          }),
        };
      }
      return null;
    });

    // ACT: Call the specific getOnboardings function.
    const result = db.getOnboardings();

    // ASSERT: Validate the final JSON output and the underlying mock behavior.
    expect(result).toEqual(expectedJson);
    expect(mockGetActiveSpreadsheet).toHaveBeenCalled();
    expect(mockGetSheetByName).toHaveBeenCalledWith('OnboardingCases');
  });
});

/**
 * @describe Test suite for the getTaskDetail_ function.
 */
describe('getTaskDetail_', () => {

  // Mock data for the "Tasks" sheet.
  const mockTasks = [
    ['id', 'owner', 'due_date', 'status'],
    ['T-01', 'Max Mustermann', '2025-08-15', 'In Progress'],
    ['T-02', 'Erika Musterfrau', '2025-09-10', 'Pending'],
  ];

  beforeEach(() => {
    // Before each test, set up the mock to return the Tasks sheet data.
    mockGetSheetByName = jest.fn(sheetName => {
      if (sheetName === 'Tasks') {
        return {
          getDataRange: () => ({
            getValues: () => mockTasks,
          }),
        };
      }
      return null;
    });
  });

  // --- GREEN TEST: Successful Case ---
  it('should return the correct task object for a valid ID', () => {
    // ARRANGE
    const taskId = 'T-01';
    const expectedTask = {
      id: 'T-01',
      owner: 'Max Mustermann',
      due_date: '2025-08-15',
      status: 'In Progress'
    };

    // ACT
    const result = db.getTaskDetail_(taskId);

    // ASSERT
    expect(result).toEqual(expectedTask);
    expect(mockGetSheetByName).toHaveBeenCalledWith('Tasks');
  });

  // --- RED TEST: Task Not Found ---
  it('should return null if the task ID does not exist', () => {
    // ARRANGE
    const taskId = 'T-99'; // This ID is not in our mock data

    // ACT
    const result = db.getTaskDetail_(taskId);

    // ASSERT
    expect(result).toBeNull();
  });

  // --- RED TEST: Invalid Input ---
  it('should return null when called with a null or undefined taskId', () => {
    // ACT & ASSERT
    expect(db.getTaskDetail_(null)).toBeNull();
    expect(db.getTaskDetail_(undefined)).toBeNull();
  });
});