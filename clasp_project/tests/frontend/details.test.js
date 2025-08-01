// We import the single public function from our module.
import { initialize } from '../../src/frontend/js/details.js';

// A helper function to wait for async DOM updates to complete
const flushPromises = () => new Promise(resolve => setTimeout(resolve, 0));

describe('Case Details Page (details.js)', () => {

    // A detailed mock object simulating the data returned for a successful fetch.
    const mockCaseDetails = {
        id: 'C-123',
        full_name: 'Jane Doe',
        office: 'Athens',
        supervisor: 'Anna K.',
        status: 'In Vorbereitung',
        notes: 'Initial notes.',
        checklist: [{ title: 'Sign Contract', owner: 'Jane Doe', due_date: '2025-10-01T00:00:00.000Z', status: 'Pending' }],
        document_checklist: { "Bank Details": { status: "submitted_for_review", fileId: "file123", fileUrl: "https://mock.url/file123" } }
    };

    // This setup runs before each test in the suite.
    beforeEach(() => {
        // 1. Set up the JSDOM environment with the page's HTML structure.
        document.body.innerHTML = `
      <h1 id="page-header"></h1>
      <a id="back-button"></a>
      <div id="loader" style="display: none;"></div>
      <div id="error-message" style="display: none;"></div>
      <main id="main-content" style="display: none;">
        <p id="case-id"></p>
        <p id="full-name"></p>
        <input id="office-input">
        <input id="supervisor-input">
        <select id="status-select">
            <option value="In Vorbereitung">In Vorbereitung</option>
            <option value="Aktiv">Aktiv</option>
            <option value="Abgeschlossen">Abgeschlossen</option>
            <option value="Abgelehnt">Abgelehnt</option>
            </select>
        <table>
          <tbody id="tasks-table-body"></tbody>
        </table>
        <ul id="documents-list"></ul>
        <textarea id="notes-textarea"></textarea>
        <button id="save-button">Save Changes</button>
      </main>
    `;

        // 2. Mock the global `google.script.run` object for all tests.
        global.google = {
            script: {
                run: {
                    _successHandler: null,
                    _failureHandler: null,
                    withSuccessHandler: jest.fn(function (callback) { this._successHandler = callback; return this; }),
                    withFailureHandler: jest.fn(function (callback) { this._failureHandler = callback; return this; }),
                    getOnboardingDetails: jest.fn(function (caseId) {
                        if (caseId === 'C-123' && this._successHandler) {
                            this._successHandler(mockCaseDetails);
                        } else if (this._successHandler) {
                            this._successHandler(null); // Simulate case not found
                        }
                    }),
                    getWebAppUrl: jest.fn(function () {
                        if (this._successHandler) this._successHandler('https://mock.url/dev');
                    }),
                    updateMultipleCaseFields: jest.fn(function () {
                        if (this._successHandler) this._successHandler(true); // Simulate a successful save
                    })
                },
            },
        };
    });

    // Clean up mocks after each test to prevent test interference.
    afterEach(() => {
        jest.restoreAllMocks();
    });


    // --- TEST SUITES ---

    describe('Initialization and Rendering', () => {
        it('should fetch details and render the page when a valid caseId is provided', async () => {
            // ACT: Call the initialize function with a valid ID.
            initialize('C-123');
            await flushPromises();

            // ASSERT: Check that the DOM is populated correctly.
            expect(document.getElementById('case-id').textContent).toBe('C-123');
            expect(document.getElementById('full-name').textContent).toBe('Jane Doe');
            expect(document.getElementById('office-input').value).toBe('Athens');
            expect(document.getElementById('tasks-table-body').textContent).toContain('Sign Contract');
            expect(document.getElementById('documents-list').textContent).toContain('Bank Details');
            expect(document.getElementById('main-content').style.display).toBe('block');
            expect(document.getElementById('loader').style.display).toBe('none');
        });

        it('should show an error message if the caseId is not found', async () => {
            // ACT: Call initialize with an ID that the mock will return null for.
            initialize('C-999');
            await flushPromises();

            // ASSERT: Check that the error message is shown.
            expect(document.getElementById('error-message').textContent).toContain('Could not find details for the provided Case ID.');
            expect(document.getElementById('error-message').style.display).toBe('block');
            expect(document.getElementById('main-content').style.display).toBe('none');
        });

        it('should show an error message if the server call fails', async () => {
            // ARRANGE: Override the mock to simulate a server failure.
            const mockError = { message: 'Server is overloaded.' };
            google.script.run.getOnboardingDetails = jest.fn(function () {
                if (this._failureHandler) {
                    this._failureHandler(mockError);
                }
            });

            // ACT
            initialize('C-123');
            await flushPromises();

            // ASSERT
            expect(document.getElementById('error-message').textContent).toContain(mockError.message);
            expect(document.getElementById('error-message').style.display).toBe('block');
        });

        it('should show an error if no caseId is provided', async () => {
            // ACT: Call initialize with a falsy value.
            initialize('');
            await flushPromises();

            // ASSERT
            expect(document.getElementById('error-message').textContent).toContain('No Case ID provided.');
        });
    });

    describe('User Actions', () => {
        // For this group of tests, we set up the page in a loaded state first.
        beforeEach(async () => {
            // Mock window.alert so it doesn't pop up during tests.
            jest.spyOn(window, 'alert').mockImplementation(() => { });

            // Load the page with valid data before each 'action' test.
            initialize('C-123');
            await flushPromises();
        });

        it('should call the server to save only the changed fields', () => {
            // ARRANGE: Simulate a user changing the office and status.
            document.getElementById('office-input').value = 'Berlin';
            document.getElementById('status-select').value = 'Aktiv';

            // ACT: Simulate clicking the save button.
            document.getElementById('save-button').dispatchEvent(new Event('click'));

            // ASSERT
            const expectedUpdates = [
                { fieldName: 'office', newValue: 'Berlin' },
                { fieldName: 'status', newValue: 'Aktiv' }
            ];
            expect(google.script.run.updateMultipleCaseFields).toHaveBeenCalledWith('C-123', expectedUpdates);
        });

        it('should not call the server if no changes were made', () => {
            // ACT: Click save without changing anything.
            document.getElementById('save-button').dispatchEvent(new Event('click'));

            // ASSERT
            expect(google.script.run.updateMultipleCaseFields).not.toHaveBeenCalled();
            expect(window.alert).toHaveBeenCalledWith("No changes to save.");
        });

        it('should re-fetch details after a successful save', async () => {
            // ARRANGE: Change a field and clear the mock's call history.
            document.getElementById('office-input').value = 'Berlin';
            google.script.run.getOnboardingDetails.mockClear();

            // ACT: Click save.
            document.getElementById('save-button').dispatchEvent(new Event('click'));
            await flushPromises(); // Wait for the save and re-fetch to complete.

            // ASSERT: The success handler for saving should re-trigger getOnboardingDetails.
            expect(google.script.run.getOnboardingDetails).toHaveBeenCalledTimes(1);
        });
    });
});