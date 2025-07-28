const { getAllData } = require('./Database'); 

const GasMock = require('gasmask');
const gas = new GasMock();

describe('Database Functions', () => {
  beforeEach(() => {
    global.SpreadsheetApp = gas.SpreadsheetApp;
  });

  test('getAllData sollte ein Array von Objekten aus den Sheet-Daten zurückgeben', () => {
    
    // 1. Arrange: Bereite deine Mock-Daten und das Verhalten der Mocks vor
    const mockData = [
      ['id', 'first_name', 'last_name', 'full_name', 'private_email', 'iban', 'status', 'intern_starting_date',
        'supervisor', 'checklist', 'assigned_devices', 'notes', 'uploaded_coduments'
      ],
      ['C-123', 'Max', 'Mustermann', 'Aktiv'],
      ['C-124', 'Erika', 'In Vorbereitung']
    ];

    const expectedOutput = [
      { VorgangsID: 'C-123', Vorname: 'Max', Status: 'Aktiv' },
      { VorgangsID: 'C-124', Vorname: 'Erika', 'Status': 'In Vorbereitung' }
    ];

    // Konfiguriere das Verhalten der Mock-Funktionen von gasmask
    gas.SpreadsheetApp.getActiveSpreadsheet.mockReturnValue({
      getSheetByName: (name) => ({
        getDataRange: () => ({
          getValues: () => mockData
        })
      })
    });

    // 2. Act: Führe die zu testende Funktion aus
    const result = getAllData('OnboardingFaelle');

    // 3. Assert: Überprüfe, ob das Ergebnis dem erwarteten Output entspricht
    expect(result).toEqual(expectedOutput);
    expect(gas.SpreadsheetApp.getActiveSpreadsheet).toHaveBeenCalled();
  });

});