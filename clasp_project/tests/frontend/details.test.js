// import the single public function from the module.
import { initialize } from '../../src/frontend/js/details.js';

// A helper function to wait for async DOM updates to complete
const flushPromises = () => new Promise(resolve => setTimeout(resolve, 0));

describe('Case Details Page (details.js)', () => {

    // A detailed mock object simulating the data returned for a successful fetch.
    // At the top of details.test.js
    const mockCaseDetails = {
        id: 'C-123',
        full_name: 'Jane Doe',
        office: 'Athens',
        supervisor: 'Anna K.',
        status: 'Initiated',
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
            <option value="Initiated">Initiated</option>
            <option value="Arrival Prep">Arrival Prep</option>
            <option value="Complete">Complete</option>
            <option value="Cancelled">Cancelled</option>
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
                    }),
                    updateOnboardingStatus: jest.fn(function () {
                        if (this._successHandler) this._successHandler(true);
                    }),
                    updateDocumentStatus: jest.fn(function () {
                        if (this._successHandler) this._successHandler(true);
                    }),
                    markTaskAsDone: jest.fn(function () {
                        if (this._successHandler) this._successHandler(true);
                    })
                },
            },
        };

        jest.spyOn(window, 'alert').mockImplementation(() => { });
        jest.spyOn(window, 'confirm').mockReturnValue(true);
        jest.spyOn(window, 'prompt').mockReturnValue('Test reason');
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

        it('should display a "No tasks found" message if the case has an empty checklist', async () => {
            // ARRANGE: Override the mock to return a case with an empty checklist.
            const mockCaseWithoutTasks = {
                ...mockCaseDetails,
                checklist: [] // The checklist is an empty array
            };
            google.script.run.getOnboardingDetails.mockImplementation(function () {
                if (this._successHandler) {
                    this._successHandler(mockCaseWithoutTasks);
                }
            });

            // ACT
            initialize('C-123');
            await flushPromises();

            // ASSERT
            const tasksBody = document.getElementById('tasks-table-body');
            expect(tasksBody.textContent).toContain('No tasks found.');
        });

        it('should display a "No documents found" message if the document checklist is empty', async () => {
            // ARRANGE: Override the mock to return a case with an empty document checklist.
            const mockCaseWithoutDocs = {
                ...mockCaseDetails,
                document_checklist: {} // The document checklist is an empty object
            };
            google.script.run.getOnboardingDetails.mockImplementation(function () {
                if (this._successHandler) {
                    this._successHandler(mockCaseWithoutDocs);
                }
            });

            // ACT
            initialize('C-123');
            await flushPromises();

            // ASSERT
            const docList = document.getElementById('documents-list');
            expect(docList.textContent).toContain('No documents required or found.');
        });

        it('should disable all inputs and buttons when the case status is "Complete"', async () => {
            // ARRANGE: Override the mock to return a case with a "Complete" status.
            const mockCaseComplete = {
                ...mockCaseDetails,
                status: 'Complete',
                // Add a task that would normally have an action button
                checklist: [{ id: 'T-1', title: 'A Task', status: 'Pending', actionCell: '<button data-task-id="T-1"></button>' }]
            };
            google.script.run.getOnboardingDetails.mockImplementation(function () {
                if (this._successHandler) {
                    this._successHandler(mockCaseComplete);
                }
            });

            // ACT
            initialize('C-123');
            await flushPromises();

            // ASSERT
            const saveButton = document.getElementById('save-button');
            const taskButton = document.querySelector('[data-task-id]');

            // 1. Verify that standard inputs are disabled.
            expect(saveButton.disabled).toBe(true);
            expect(document.getElementById('status-select').disabled).toBe(true);

            // 2. Verify that the action button is disabled and styled correctly.
            expect(taskButton.disabled).toBe(true);
            expect(taskButton.classList.contains('opacity-50')).toBe(true);
            expect(taskButton.classList.contains('cursor-not-allowed')).toBe(true);
        });
    });

    // --- Test Suite for handleStatusSelectChange ---
    describe('handleStatusSelectChange', () => {
        let statusSelect;

        // For this group of tests, set up the page in a loaded state first.
        beforeEach(async () => {
            // Mock the global confirm and alert functions to control their behavior during tests.
            jest.spyOn(window, 'confirm').mockReturnValue(true); // Default to user confirming "yes"
            jest.spyOn(window, 'alert').mockImplementation(() => { });

            // Load the page with valid data before each test.
            initialize('C-123');
            await flushPromises();
            statusSelect = document.getElementById('status-select');
        });

        // Green Case: Successful status change
        it('should call the server to update status and refresh on success', async () => {
            // ARRANGE
            // The initial status is 'Initiated' from the mock data.

            // ACT: Simulate the user selecting a new status.
            statusSelect.value = 'On Hold';
            statusSelect.dispatchEvent(new Event('change'));

            // ASSERT
            // 1. Verify the confirmation dialog was shown.
            expect(window.confirm).toHaveBeenCalledWith('Are you sure you want to change the status from "Initiated" to "On Hold"?');

            // 2. Verify the server was called with the new status.
            expect(google.script.run.updateOnboardingStatus).toHaveBeenCalledWith('C-123', 'On Hold');

            // 3. Simulate the server call succeeding and verify the page refreshes.
            google.script.run._successHandler(); // Trigger the success callback
            await flushPromises();
            expect(window.alert).toHaveBeenCalledWith('Status updated successfully!');
            expect(google.script.run.getOnboardingDetails).toHaveBeenCalledTimes(2); // Initial load + refresh
        });

        // Red Case: User cancels the confirmation dialog
        it('should revert the status and not call the server if the user cancels', () => {
            // ARRANGE
            window.confirm.mockReturnValue(false); // Simulate user clicking "Cancel"
            const originalStatus = statusSelect.value;

            // ACT
            statusSelect.value = 'Cancelled';
            statusSelect.dispatchEvent(new Event('change'));

            // ASSERT
            // 1. Verify the server was NOT called.
            expect(google.script.run.updateOnboardingStatus).not.toHaveBeenCalled();
            // 2. Verify the dropdown value was reset to the original status.
            expect(statusSelect.value).toBe(originalStatus);
        });

        // Red Case: Attempting to complete a case with open tasks
        it('should show an alert and prevent completion if tasks are pending', () => {
            // ARRANGE
            // The mock data already has a pending task.
            const originalStatus = statusSelect.value;

            // ACT
            statusSelect.value = 'Complete';
            statusSelect.dispatchEvent(new Event('change'));

            // ASSERT
            // 1. Verify the correct alert message was shown.
            expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('- There are one or more pending tasks.'));
            // 2. Verify the server was NOT called.
            expect(google.script.run.updateOnboardingStatus).not.toHaveBeenCalled();
            // 3. Verify the dropdown was reverted.
            expect(statusSelect.value).toBe(originalStatus);
        });

        // Red Case: Attempting to complete a case with unapproved documents
        it('should show an alert and prevent completion if documents are not approved', async () => {
            // ARRANGE
            // Load a case where all tasks are done but a document is not approved.
            const mockCaseWithUnapprovedDoc = {
                ...mockCaseDetails,
                checklist: [{ status: 'Done' }], // All tasks are done
                document_checklist: { "Bank Details": { status: "submitted_for_review" } }
            };
            google.script.run.getOnboardingDetails.mockImplementation(function () {
                if (this._successHandler) this._successHandler(mockCaseWithUnapprovedDoc);
            });
            initialize('C-123');
            await flushPromises();
            const originalStatus = document.getElementById('status-select').value;

            // ACT
            document.getElementById('status-select').value = 'Complete';
            document.getElementById('status-select').dispatchEvent(new Event('change'));

            // ASSERT
            expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('- There are one or more unapproved or missing documents.'));
            expect(google.script.run.updateOnboardingStatus).not.toHaveBeenCalled();
            expect(document.getElementById('status-select').value).toBe(originalStatus);
        });

        // Red Case: Server returns an error during status update
        it('should show an error and revert the status if the server call fails', async () => {
            // ARRANGE
            const mockError = { message: 'Update failed.' };
            google.script.run.updateOnboardingStatus = jest.fn(function () {
                if (this._failureHandler) this._failureHandler(mockError);
            });
            const originalStatus = statusSelect.value;

            // ACT
            statusSelect.value = 'Cancelled';
            statusSelect.dispatchEvent(new Event('change'));
            await flushPromises();

            // ASSERT
            // 1. Verify the error message was displayed.
            expect(document.getElementById('error-message').textContent).toContain(mockError.message);
            // 2. Verify the dropdown was reverted.
            expect(statusSelect.value).toBe(originalStatus);
        });

        // Edge Case: User selects the same status
        it('should do nothing if the selected status is the same as the current status', () => {
            // ARRANGE
            // The initial status is 'Initiated'. simulate the user re-selecting it.

            // ACT
            statusSelect.value = 'Initiated';
            statusSelect.dispatchEvent(new Event('change'));

            // ASSERT
            // Verify no confirmation was shown and no server call was made.
            expect(window.confirm).not.toHaveBeenCalled();
            expect(google.script.run.updateOnboardingStatus).not.toHaveBeenCalled();
        });
    });

    // --- Test Suite for handleDocumentAction ---
    describe('handleDocumentAction', () => {
        let docList;

        beforeEach(async () => {
            // Mock the global confirm and prompt functions for these tests.
            jest.spyOn(window, 'confirm').mockReturnValue(true);
            jest.spyOn(window, 'prompt').mockReturnValue('This is the reason for rejection.');

            // Load the page with data that includes action buttons.
            const mockCaseWithActions = {
                ...mockCaseDetails,
                document_checklist: { "Bank Details": { status: "submitted_for_review" } }
            };
            google.script.run.getOnboardingDetails.mockImplementation(function () {
                if (this._successHandler) this._successHandler(mockCaseWithActions);
            });

            initialize('C-123');
            await flushPromises();
            docList = document.getElementById('documents-list');
        });

        // Green Case: Clicking the "Approve" button
        it('should call handleApprove when the approve button is clicked', () => {
            // ARRANGE
            const approveButton = docList.querySelector('[data-action="approve"]');

            // ACT
            approveButton.dispatchEvent(new Event('click', { bubbles: true }));

            // ASSERT
            // 1. Verify the confirmation dialog was shown.
            expect(window.confirm).toHaveBeenCalledWith('Are you sure you want to approve "Bank Details"?');
            // 2. Verify the correct server function was called with 'true' for approval.
            expect(google.script.run.updateDocumentStatus).toHaveBeenCalledWith('C-123', 'Bank Details', true, 'Approved by Admin');
        });

        // Green Case: Clicking the "Reject" button
        it('should call handleReject when the reject button is clicked', () => {
            // ARRANGE
            const rejectButton = docList.querySelector('[data-action="reject"]');

            // ACT
            rejectButton.dispatchEvent(new Event('click', { bubbles: true }));

            // ASSERT
            // 1. Verify the prompt was shown.
            expect(window.prompt).toHaveBeenCalledWith('Please provide a reason for rejecting "Bank Details":');
            // 2. Verify the correct server function was called with 'false' and the reason.
            expect(google.script.run.updateDocumentStatus).toHaveBeenCalledWith('C-123', 'Bank Details', false, 'This is the reason for rejection.');
        });

        // Red Case: Clicking something other than a button
        it('should do nothing if the clicked element is not a button', () => {
            // ARRANGE
            const listItemText = docList.querySelector('p'); // Click on the text instead of a button

            // ACT
            listItemText.dispatchEvent(new Event('click', { bubbles: true }));

            // ASSERT
            // Verify no confirmation was shown and no server call was made.
            expect(window.confirm).not.toHaveBeenCalled();
            expect(window.prompt).not.toHaveBeenCalled();
            expect(google.script.run.updateDocumentStatus).not.toHaveBeenCalled();
        });

        // Red Case: Clicking a button without the required data attributes
        it('should do nothing if the button is missing data attributes', () => {
            // ARRANGE
            // Add a button without the necessary `data-action` or `data-doc-name` attributes.
            docList.innerHTML += '<button id="bad-button">A Bad Button</button>';
            const badButton = document.getElementById('bad-button');

            // ACT
            badButton.dispatchEvent(new Event('click', { bubbles: true }));

            // ASSERT
            expect(google.script.run.updateDocumentStatus).not.toHaveBeenCalled();
        });
    });

    // --- Test Suite for handleTaskAction ---
    describe('handleTaskAction', () => {
        let tasksBody;

        beforeEach(async () => {
            // Mock the global confirm and alert functions for these tests.
            jest.spyOn(window, 'confirm').mockReturnValue(true); // Default to user confirming "yes"
            jest.spyOn(window, 'alert').mockImplementation(() => { });

            // Load the page with data that includes a pending task with an action button.
            const mockCaseWithPendingTask = {
                ...mockCaseDetails,
                checklist: [{ id: 'T-789', title: 'A Pending Task', status: 'Pending' }]
            };
            google.script.run.getOnboardingDetails.mockImplementation(function () {
                if (this._successHandler) this._successHandler(mockCaseWithPendingTask);
            });

            initialize('C-123');
            await flushPromises();
            tasksBody = document.getElementById('tasks-table-body');
        });

        // Green Case: Clicking the "Mark as Done" button
        it('should call the server to mark a task as done and refresh the page', async () => {
            // ARRANGE
            const markAsDoneButton = tasksBody.querySelector('[data-task-id="T-789"]');

            // ACT
            markAsDoneButton.dispatchEvent(new Event('click', { bubbles: true }));

            // ASSERT
            // 1. Verify the confirmation dialog was shown.
            expect(window.confirm).toHaveBeenCalledWith('Are you sure you want to mark task T-789 as Done?');
            // 2. Verify the correct server function was called.
            expect(google.script.run.markTaskAsDone).toHaveBeenCalledWith('T-789');

            // 3. Simulate success and verify the page reloads.
            google.script.run._successHandler();
            await flushPromises();
            expect(window.alert).toHaveBeenCalledWith('Task updated successfully. Refreshing...');
            expect(google.script.run.getOnboardingDetails).toHaveBeenCalledTimes(2); // Initial load + refresh
        });

        // Red Case: User cancels the confirmation
        it('should not call the server if the user cancels the confirmation', () => {
            // ARRANGE
            window.confirm.mockReturnValue(false); // Simulate user clicking "Cancel"
            const markAsDoneButton = tasksBody.querySelector('[data-task-id="T-789"]');

            // ACT
            markAsDoneButton.dispatchEvent(new Event('click', { bubbles: true }));

            // ASSERT
            // Verify no server call was made.
            expect(google.script.run.markTaskAsDone).not.toHaveBeenCalled();
        });

        // Red Case: Clicking somewhere else in the row
        it('should do nothing if the click target does not have a taskId', () => {
            // ARRANGE
            const tableCell = tasksBody.querySelector('td'); // Click a generic cell

            // ACT
            tableCell.dispatchEvent(new Event('click', { bubbles: true }));

            // ASSERT
            // Verify no server call was made.
            expect(google.script.run.markTaskAsDone).not.toHaveBeenCalled();
        });
    });

    describe('User Actions', () => {
        // For this group of tests, set up the page in a loaded state first.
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

            // ACT: Simulate clicking the save button.
            document.getElementById('save-button').dispatchEvent(new Event('click'));

            // ASSERT
            const expectedUpdates = [
                { fieldName: 'office', newValue: 'Berlin' }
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

    describe('Escaping of stored values', () => {
        it('renders task and document values as text, and blocks script URLs', async () => {
            const payload = '<img src=x onerror="window.__xss=1">';
            google.script.run.getOnboardingDetails = jest.fn(function () {
                this._successHandler({
                    id: 'C-123',
                    full_name: payload,
                    status: 'Initiated',
                    checklist: [{ id: '"><img src=x>', title: payload, owner: payload, status: payload }],
                    document_checklist: {
                        [payload]: { status: 'submitted_for_review', fileUrl: 'javascript:alert(1)' },
                    },
                });
            });
            initialize('C-123');
            await flushPromises();

            const main = document.getElementById('main-content');
            expect(main.querySelector('img')).toBeNull();
            expect(document.getElementById('tasks-table-body').textContent).toContain(payload);
            expect(document.getElementById('documents-list').textContent).toContain(payload);
            expect(document.querySelector('[data-task-id]').dataset.taskId).toBe('"><img src=x>');
            expect(document.querySelector('[data-action="approve"]').dataset.docName).toBe(payload);
            expect(document.querySelector('#documents-list a').getAttribute('href')).toBe('#');
        });
    });
});
