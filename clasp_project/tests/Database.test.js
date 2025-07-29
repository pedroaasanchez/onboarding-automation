// Import the database module to be tested.
const db = require("../src/Database");

// Mock function variables to hold instances for assertion checks.
let mockGetSheetByName;

// Set up a global mock for the SpreadsheetApp service. This is done once.
global.SpreadsheetApp = {
  getActiveSpreadsheet: jest.fn(() => ({
    getSheetByName: (sheetName) => mockGetSheetByName(sheetName),
  })),
};

// =========================================================================
// TEST SUITE: getAllRows
// =========================================================================
describe('getAllRows', () => {
  // --- GREEN TEST: Successful Read ---
  it('should return an array of JSON objects for a valid sheet', () => {
    // ARRANGE
    const mockData = [['id', 'name'], ['1', 'Alice'], ['2', 'Bob']];
    mockGetSheetByName = jest.fn().mockReturnValue({
      getDataRange: () => ({ getValues: () => [...mockData] }),
    });
    const expected = [{ id: '1', name: 'Alice' }, { id: '2', name: 'Bob' }];

    // ACT
    const result = db.getAllRows('MySheet');

    // ASSERT
    expect(result).toEqual(expected);
  });

  // --- RED TEST: Sheet Not Found ---
  it('should throw an error if the sheet does not exist', () => {
    // ARRANGE
    mockGetSheetByName = jest.fn().mockReturnValue(null);

    // ACT & ASSERT
    expect(() => db.getAllRows('NonExistentSheet')).toThrow('Sheet with name "NonExistentSheet" not found.');
  });

  // --- EDGE CASE: Header Only ---
  it('should return an empty array for a sheet with only a header', () => {
    // ARRANGE
    const mockData = [['id', 'name']];
    mockGetSheetByName = jest.fn().mockReturnValue({
      getDataRange: () => ({ getValues: () => [...mockData] }),
    });

    // ACT
    const result = db.getAllRows('EmptySheet');

    // ASSERT
    expect(result).toEqual([]);
  });
});


// =========================================================================
// TEST SUITE: getRowById
// =========================================================================
describe('getRowById', () => {
  // --- GREEN TEST: Successful Find ---
  it('should return the correct object when the ID is found', () => {
    // ARRANGE
    const mockData = [['id', 'name'], ['1', 'Alice'], ['2', 'Bob']];
    mockGetSheetByName = jest.fn().mockReturnValue({
      getDataRange: () => ({ getValues: () => [...mockData] }),
    });
    const expected = { id: '2', name: 'Bob' };
    
    // ACT
    const result = db.getRowById('MySheet', '2');

    // ASSERT
    expect(result).toEqual(expected);
  });

  // --- RED TEST: ID Not Found ---
  it('should return null if the ID is not found', () => {
    // ARRANGE
    const mockData = [['id', 'name'], ['1', 'Alice']];
    mockGetSheetByName = jest.fn().mockReturnValue({
      getDataRange: () => ({ getValues: () => [...mockData] }),
    });

    // ACT
    const result = db.getRowById('MySheet', '99');

    // ASSERT
    expect(result).toBeNull();
  });

  // --- RED TEST: Sheet Not Found ---
  it('should throw an error if the sheet does not exist', () => {
    // ARRANGE
    mockGetSheetByName = jest.fn().mockReturnValue(null);

    // ACT & ASSERT
    expect(() => db.getRowById('NonExistentSheet', '1')).toThrow('Sheet with name "NonExistentSheet" not found.');
  });
});


// =========================================================================
// TEST SUITE: updateCell
// =========================================================================
describe('updateCell', () => {
  let mockSetValue;
  let mockGetRange;

  beforeEach(() => {
    mockSetValue = jest.fn();
    mockGetRange = jest.fn(() => ({ setValue: mockSetValue }));
  });

  // --- GREEN TEST: Successful Update ---
  it('should update the correct cell and return true', () => {
    // ARRANGE
    const mockData = [['id', 'name', 'status'], ['1', 'Alice', 'Pending']];
    mockGetSheetByName = jest.fn().mockReturnValue({
      getDataRange: () => ({ getValues: () => [...mockData] }),
      getRange: mockGetRange,
    });

    // ACT
    const result = db.updateCell('MySheet', '1', 'status', 'Done');

    // ASSERT
    expect(result).toBe(true);
    expect(mockGetRange).toHaveBeenCalledWith(2, 3); // Row 2, Column 3
    expect(mockSetValue).toHaveBeenCalledWith('Done');
  });

  // --- RED TEST: Record ID Not Found ---
  it('should return false if the record ID is not found', () => {
    // ARRANGE
    const mockData = [['id', 'status'], ['1', 'Pending']];
    mockGetSheetByName = jest.fn().mockReturnValue({
      getDataRange: () => ({ getValues: () => [...mockData] }),
      getRange: mockGetRange,
    });

    // ACT
    const result = db.updateCell('MySheet', '99', 'status', 'Done');

    // ASSERT
    expect(result).toBe(false);
    expect(mockSetValue).not.toHaveBeenCalled();
  });

  // --- RED TEST: Field Name Not Found ---
  it('should return false if the field to update is not in the header', () => {
    // ARRANGE
    const mockData = [['id', 'status'], ['1', 'Pending']];
    mockGetSheetByName = jest.fn().mockReturnValue({
      getDataRange: () => ({ getValues: () => [...mockData] }),
      getRange: mockGetRange,
    });

    // ACT
    const result = db.updateCell('MySheet', '1', 'non_existent_field', 'Done');

    // ASSERT
    expect(result).toBe(false);
    expect(mockSetValue).not.toHaveBeenCalled();
  });
});


// =========================================================================
// TEST SUITE: appendRow
// =========================================================================
describe('appendRow', () => {
  let mockAppendRow;

  beforeEach(() => {
    mockAppendRow = jest.fn();
    const headers = ['id', 'name', 'status'];
    mockGetSheetByName = jest.fn().mockReturnValue({
      appendRow: mockAppendRow,
      getRange: () => ({ getValues: () => [headers] }),
      getLastColumn: () => headers.length,
    });
  });

  // --- GREEN TEST: Successful Append ---
  it('should append a correctly ordered row', () => {
    // ARRANGE
    const newRecord = { name: 'Charlie', id: '3', status: 'New' };

    // ACT
    db.appendRow('MySheet', newRecord);

    // ASSERT
    expect(mockAppendRow).toHaveBeenCalledTimes(1);
    expect(mockAppendRow).toHaveBeenCalledWith(['3', 'Charlie', 'New']);
  });

  // --- RED TEST: Sheet Not Found ---
  it('should throw an error if the sheet does not exist', () => {
    // ARRANGE
    mockGetSheetByName = jest.fn().mockReturnValue(null);
    
    // ACT & ASSERT
    expect(() => db.appendRow('BadSheet', {})).toThrow('Sheet "BadSheet" not found.');
  });

  // --- EDGE CASE: Partial Data ---
  it('should append a row with blank values for missing properties', () => {
    // ARRANGE
    const partialRecord = { id: '4', status: 'Partial' }; // 'name' is missing

    // ACT
    db.appendRow('MySheet', partialRecord);

    // ASSERT
    expect(mockAppendRow).toHaveBeenCalledWith(['4', '', 'Partial']);
  });
});


// =========================================================================
// TEST SUITE: deleteRow
// =========================================================================
describe('deleteRow', () => {
  let mockDeleteRow;

  beforeEach(() => {
    mockDeleteRow = jest.fn();
  });

  // --- GREEN TEST: Successful Deletion ---
  it('should delete the correct row and return true', () => {
    // ARRANGE
    const mockData = [['id'], ['1'], ['2'], ['3']];
    mockGetSheetByName = jest.fn().mockReturnValue({
      getDataRange: () => ({ getValues: () => [...mockData] }),
      deleteRow: mockDeleteRow,
    });

    // ACT
    const result = db.deleteRow('MySheet', '2');

    // ASSERT
    expect(result).toBe(true);
    expect(mockDeleteRow).toHaveBeenCalledTimes(1);
    expect(mockDeleteRow).toHaveBeenCalledWith(3); // '2' is in row 3 of the sheet
  });

  // --- RED TEST: Record ID Not Found ---
  it('should return false if the record ID is not found', () => {
    // ARRANGE
    const mockData = [['id'], ['1']];
    mockGetSheetByName = jest.fn().mockReturnValue({
      getDataRange: () => ({ getValues: () => [...mockData] }),
      deleteRow: mockDeleteRow,
    });

    // ACT
    const result = db.deleteRow('MySheet', '99');

    // ASSERT
    expect(result).toBe(false);
    expect(mockDeleteRow).not.toHaveBeenCalled();
  });

  // --- RED TEST: Sheet Not Found ---
  it('should return false if the sheet does not exist', () => {
    // ARRANGE
    mockGetSheetByName = jest.fn().mockReturnValue(null);

    // ACT
    const result = db.deleteRow('BadSheet', '1');

    // ASSERT
    expect(result).toBe(false);
  });
});