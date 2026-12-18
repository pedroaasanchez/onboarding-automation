// Import the database module to be tested.
const db = require("../../src/backend/Database");

// Mock function variables to hold instances for assertion checks.
let mockGetSheetByName;

// Set up a global mock for the SpreadsheetApp service. This is done once.
global.SpreadsheetApp = {
  getActiveSpreadsheet: jest.fn(() => ({
    getSheetByName: (sheetName) => mockGetSheetByName(sheetName),
  })),
};

// =========================================================================
// TEST SUITE: getAllRows_
// =========================================================================
describe('getAllRows_', () => {
  // --- GREEN TEST: Successful Read ---
  it('should return an array of JSON objects for a valid sheet', () => {
    // ARRANGE
    const mockData = [['id', 'name'], ['1', 'Alice'], ['2', 'Bob']];
    mockGetSheetByName = jest.fn().mockReturnValue({
      getDataRange: () => ({ getValues: () => [...mockData] }),
    });
    const expected = [{ id: '1', name: 'Alice' }, { id: '2', name: 'Bob' }];

    // ACT
    const result = db.getAllRows_('MySheet');

    // ASSERT
    expect(result).toEqual(expected);
  });

  // --- RED TEST: Sheet Not Found ---
  it('should throw an error if the sheet does not exist', () => {
    // ARRANGE
    mockGetSheetByName = jest.fn().mockReturnValue(null);

    // ACT & ASSERT
    expect(() => db.getAllRows_('NonExistentSheet')).toThrow('Sheet with name "NonExistentSheet" not found.');
  });

  // --- EDGE CASE: Header Only ---
  it('should return an empty array for a sheet with only a header', () => {
    // ARRANGE
    const mockData = [['id', 'name']];
    mockGetSheetByName = jest.fn().mockReturnValue({
      getDataRange: () => ({ getValues: () => [...mockData] }),
    });

    // ACT
    const result = db.getAllRows_('EmptySheet');

    // ASSERT
    expect(result).toEqual([]);
  });
});


// =========================================================================
// TEST SUITE: getRowById_
// =========================================================================
describe('getRowById_', () => {
  // --- GREEN TEST: Successful Find ---
  it('should return the correct object when the ID is found', () => {
    // ARRANGE
    const mockData = [['id', 'name'], ['1', 'Alice'], ['2', 'Bob']];
    mockGetSheetByName = jest.fn().mockReturnValue({
      getDataRange: () => ({ getValues: () => [...mockData] }),
    });
    const expected = { id: '2', name: 'Bob' };
    
    // ACT
    const result = db.getRowById_('MySheet', '2');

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
    const result = db.getRowById_('MySheet', '99');

    // ASSERT
    expect(result).toBeNull();
  });

  // --- RED TEST: Sheet Not Found ---
  it('should throw an error if the sheet does not exist', () => {
    // ARRANGE
    mockGetSheetByName = jest.fn().mockReturnValue(null);

    // ACT & ASSERT
    expect(() => db.getRowById_('NonExistentSheet', '1')).toThrow('Sheet with name "NonExistentSheet" not found.');
  });
});


// =========================================================================
// TEST SUITE: updateCell_
// =========================================================================
describe('updateCell_', () => {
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
    const result = db.updateCell_('MySheet', '1', 'status', 'Done');

    // ASSERT
    expect(result).toBe(true);
    expect(mockGetRange).toHaveBeenCalledWith(2, 3); // Row 2, Column 3
    expect(mockSetValue).toHaveBeenCalledWith('Done');
  });

  it('should write a formula-like value as plain text', () => {
    const mockData = [['id', 'name', 'status'], ['1', 'Alice', 'Pending']];
    mockGetSheetByName = jest.fn().mockReturnValue({
      getDataRange: () => ({ getValues: () => [...mockData] }),
      getRange: mockGetRange,
    });
    db.updateCell_('MySheet', '1', 'name', '+SUM(1,2)');
    expect(mockSetValue).toHaveBeenCalledWith("'+SUM(1,2)");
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
    const result = db.updateCell_('MySheet', '99', 'status', 'Done');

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
    const result = db.updateCell_('MySheet', '1', 'non_existent_field', 'Done');

    // ASSERT
    expect(result).toBe(false);
    expect(mockSetValue).not.toHaveBeenCalled();
  });
});


// =========================================================================
// TEST SUITE: appendRow_
// =========================================================================
describe('toSafeCellValue_', () => {
  it.each(['=IMPORTXML("http://x","//a")', '+1+1', '-2+3', '@SUM(A1)', '\t=1'])(
    'should prefix formula-like string %p with an apostrophe', (value) => {
      expect(db.toSafeCellValue_(value)).toBe(`'${value}`);
    });

  it.each(['Alice', '{"a":1}', '', 42, null])('should leave %p unchanged', (value) => {
    expect(db.toSafeCellValue_(value)).toBe(value);
  });
});

describe('appendRow_', () => {
  let mockappendRow;

  beforeEach(() => {
    mockappendRow = jest.fn();
    const headers = ['id', 'name', 'status'];
    mockGetSheetByName = jest.fn().mockReturnValue({
      appendRow: mockappendRow,
      getRange: () => ({ getValues: () => [headers] }),
      getLastColumn: () => headers.length,
    });
  });

  // --- GREEN TEST: Successful Append ---
  it('should append a correctly ordered row', () => {
    // ARRANGE
    const newRecord = { name: 'Charlie', id: '3', status: 'New' };

    // ACT
    db.appendRow_('MySheet', newRecord);

    // ASSERT
    expect(mockappendRow).toHaveBeenCalledTimes(1);
    expect(mockappendRow).toHaveBeenCalledWith(['3', 'Charlie', 'New']);
  });

  it('should write formula-like form input as plain text', () => {
    db.appendRow_('MySheet', { id: '5', name: '=HYPERLINK("http://evil")', status: 'New' });
    expect(mockappendRow).toHaveBeenCalledWith(['5', '\'=HYPERLINK("http://evil")', 'New']);
  });

  // --- RED TEST: Sheet Not Found ---
  it('should throw an error if the sheet does not exist', () => {
    // ARRANGE
    mockGetSheetByName = jest.fn().mockReturnValue(null);
    
    // ACT & ASSERT
    expect(() => db.appendRow_('BadSheet', {})).toThrow('Sheet "BadSheet" not found.');
  });

  // --- EDGE CASE: Partial Data ---
  it('should append a row with blank values for missing properties', () => {
    // ARRANGE
    const partialRecord = { id: '4', status: 'Partial' }; // 'name' is missing

    // ACT
    db.appendRow_('MySheet', partialRecord);

    // ASSERT
    expect(mockappendRow).toHaveBeenCalledWith(['4', '', 'Partial']);
  });
});


// =========================================================================
// TEST SUITE: deleteRow_
// =========================================================================
describe('deleteRow_', () => {
  let mockdeleteRow;

  beforeEach(() => {
    mockdeleteRow = jest.fn();
  });

  // --- GREEN TEST: Successful Deletion ---
  it('should delete the correct row and return true', () => {
    // ARRANGE
    const mockData = [['id'], ['1'], ['2'], ['3']];
    mockGetSheetByName = jest.fn().mockReturnValue({
      getDataRange: () => ({ getValues: () => [...mockData] }),
      deleteRow: mockdeleteRow,
    });

    // ACT
    const result = db.deleteRow_('MySheet', '2');

    // ASSERT
    expect(result).toBe(true);
    expect(mockdeleteRow).toHaveBeenCalledTimes(1);
    expect(mockdeleteRow).toHaveBeenCalledWith(3); // '2' is in row 3 of the sheet
  });

  // --- RED TEST: Record ID Not Found ---
  it('should return false if the record ID is not found', () => {
    // ARRANGE
    const mockData = [['id'], ['1']];
    mockGetSheetByName = jest.fn().mockReturnValue({
      getDataRange: () => ({ getValues: () => [...mockData] }),
      deleteRow_: mockdeleteRow,
    });

    // ACT
    const result = db.deleteRow_('MySheet', '99');

    // ASSERT
    expect(result).toBe(false);
    expect(mockdeleteRow).not.toHaveBeenCalled();
  });

  // --- RED TEST: Sheet Not Found ---
  it('should return false if the sheet does not exist', () => {
    // ARRANGE
    mockGetSheetByName = jest.fn().mockReturnValue(null);

    // ACT
    const result = db.deleteRow_('BadSheet', '1');

    // ASSERT
    expect(result).toBe(false);
  });
});