/**
 * @fileoverview Test-Suite für die Backend-Funktionen in Database.gs.
 * @jest-environment node
 */

// Importiert die zu testenden Funktionen aus der Zieldatei.
const { getAllData } = require('./Database'); 

// Importiert und initialisiert die Mocking-Bibliothek für Google Apps Script.
const GasMock = require('gasmask');
const gas = new GasMock();

/**
 * Test-Suite für die Datenbank-Funktionen.
 */
describe('Database Functions', () => {

  /**
   * Setzt vor jedem Test die globalen Mocks für die Google-Dienste zurück,
   * um eine saubere und isolierte Testumgebung zu gewährleisten.
   */
  beforeEach(() => {
    global.SpreadsheetApp = gas.SpreadsheetApp;
  });

  /**
   * Testet die Funktion getAllData, um sicherzustellen, dass sie Tabellendaten
   * korrekt in ein Array von JavaScript-Objekten umwandelt.
   */
  test('getAllData sollte ein Array von Objekten aus den Sheet-Daten zurückgeben', () => {
    
    /**
     * @const {Array<Array<any>>} mockData - Simuliert die von sheet.getDataRange().getValues() zurückgegebenen Rohdaten,
     * inklusive einer Kopfzeile.
     */
    const mockData = [
      ['id', 'first_name', 'last_name', 'full_name', 'private_email', 'iban', 'status', 'intern_starting_date', 'supervisor', 'checklist', 'assigned_devices', 'notes', 'uploaded_documents'],
      ['C-123', 'Max', 'Mustermann', 'Max Mustermann', 'max@email.com', 'DE12...', 'Aktiv', new Date('2025-08-01'), 'Anna Koordinatorin', '["Task1","Task2"]', '["Laptop01"]', 'Wichtige Notiz', '["FileID123"]'],
      ['C-124', 'Erika', 'Musterfrau', 'Erika Musterfrau', 'erika@email.com', 'DE34...', 'In Vorbereitung', new Date('2025-09-01'), 'Jan Koordinator', '[]', '[]', '', '[]']
    ];

    /**
     * @const {Array<Object>} expectedOutput - Das erwartete Ergebnis nach der Transformation der Rohdaten.
     * Jede Zeile wird zu einem Objekt, bei dem die Kopfzeilen die Schlüssel sind.
     */
    const expectedOutput = [
      { 
        id: 'C-123', 
        first_name: 'Max', 
        last_name: 'Mustermann', 
        full_name: 'Max Mustermann', 
        private_email: 'max@email.com', 
        iban: 'DE12...', 
        status: 'Aktiv', 
        intern_starting_date: new Date('2025-08-01'), 
        supervisor: 'Anna Koordinatorin', 
        checklist: '["Task1","Task2"]', 
        assigned_devices: '["Laptop01"]', 
        notes: 'Wichtige Notiz', 
        uploaded_documents: '["FileID123"]' 
      },
      { 
        id: 'C-124', 
        first_name: 'Erika', 
        last_name: 'Musterfrau', 
        full_name: 'Erika Musterfrau', 
        private_email: 'erika@email.com', 
        iban: 'DE34...', 
        status: 'In Vorbereitung', 
        intern_starting_date: new Date('2025-09-01'), 
        supervisor: 'Jan Koordinator', 
        checklist: '[]', 
        assigned_devices: '[]', 
        notes: '', 
        uploaded_documents: '[]'
      }
    ];

    // Konfiguriert das Verhalten der Mock-Funktionen von gasmask für diesen Testfall.
    gas.SpreadsheetApp.getActiveSpreadsheet.mockReturnValue({
      getSheetByName: (name) => ({
        getDataRange: () => ({
          getValues: () => mockData
        })
      })
    });

    // Führt die zu testende Funktion aus.
    const result = getAllData('OnboardingFaelle');

    // Überprüft, ob das tatsächliche Ergebnis dem erwarteten Ergebnis entspricht.
    expect(result).toEqual(expectedOutput);
    // Stellt sicher, dass die Mock-Funktion wie erwartet aufgerufen wurde.
    expect(gas.SpreadsheetApp.getActiveSpreadsheet).toHaveBeenCalled();
  });

});