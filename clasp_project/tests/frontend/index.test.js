// import the single public function from the module.
import { initialize } from '../../src/frontend/js/index.js';

// A helper function to wait for async DOM updates to complete
const flushPromises = () => new Promise(resolve => setTimeout(resolve, 0));

describe('Dashboard Page (index.js)', () => {

  const mockCases = [
    { id: 'C-456', full_name: 'John Smith', office: 'Berlin', supervisor: 'Max M.', status: 'In Vorbereitung' },
    { id: 'C-123', full_name: 'Jane Doe', office: 'Athens', supervisor: 'Anna K.', status: 'Aktiv' },
  ];

  beforeEach(() => {
    // Set up the JSDOM environment with a valid HTML structure.
    document.body.innerHTML = `
      <span id="user-name"></span>
      <input type="search" id="search-bar">
      <a id="new-case-link"></a>
      <table>
        <thead>
          <tr>
            <th class="sortable-header" data-sort="id">ID</th>
            <th class="sortable-header" data-sort="full_name">Name</th>
            <th class="sortable-header" data-sort="office">Office</th>
            <th class="sortable-header" data-sort="supervisor">Supervisor</th>
            <th class="sortable-header" data-sort="status">Status</th>
          </tr>
        </thead>
        <tbody id="dashboard-table-body"></tbody>
      </table>
    `;

    // Mock the global console object to verify logging behavior
    global.console = {
      log: jest.fn(),
      error: jest.fn(),
      warn: jest.fn(),
    };

    // Mock the global `google.script.run` object.
    global.google = {
      script: {
        run: {
          _successHandler: null,
          // Add a property to store the failure handler.
          _failureHandler: null,
          withSuccessHandler: jest.fn(function (callback) {
            this._successHandler = callback;
            return this;
          }),
          // Update this function to store the callback.
          withFailureHandler: jest.fn(function (callback) {
            this._failureHandler = callback;
            return this;
          }),
          getOnboardings: jest.fn(function () {
            if (this._successHandler) {
              this._successHandler(mockCases);
            }
          }),
          getUserName: jest.fn(function () {
            if (this._successHandler) {
              this._successHandler('test.user@example.com');
            }
          }),
          getWebAppUrl: jest.fn(function () {
            if (this._successHandler) {
              this._successHandler('https://mock.url/dev');
            }
          }),
          getFormUrl: jest.fn(function () {
            // Simulate a successful return of a form URL by default
            if (this._successHandler) {
              this._successHandler('https://mock.form.url/new');
            }
          }),
        },
      },
    };
  });

  // --- TEST CASES ---

  it('should fetch all data and render the table on page load', async () => {
    // ARRANGE
    initialize();
    await flushPromises();

    // ACT
    const rows = document.querySelectorAll('#dashboard-table-body tr');

    // ASSERT
    expect(rows.length).toBe(2);
    expect(rows[1].innerHTML).toContain('C-123');
  });

  it('should filter the table when a user types in the search bar', async () => {
    // ARRANGE
    initialize();
    await flushPromises();

    // ACT
    const searchBar = document.getElementById('search-bar');
    searchBar.value = 'jane'; // Search for "jane"
    searchBar.dispatchEvent(new Event('input'));

    // ASSERT
    const rows = document.querySelectorAll('#dashboard-table-body tr');
    expect(rows.length).toBe(1);
    expect(rows[0].innerHTML).toContain('C-123');
  });

  it('should sort the table when a header is clicked', async () => {
    // ARRANGE
    initialize();
    await flushPromises();

    // ACT: Simulate a user clicking the 'Full Name' header to sort it.
    const nameHeader = document.querySelector('[data-sort="full_name"]');
    nameHeader.dispatchEvent(new Event('click'));

    // ASSERT
    const rows = document.querySelectorAll('#dashboard-table-body tr');
    // "Jane Doe" should now be the first row alphabetically.
    expect(rows[0].innerHTML).toContain('Jane Doe');
    expect(rows[1].innerHTML).toContain('John Smith');
  });

  it('should display an error message if fetching data fails', async () => {
    // ARRANGE: Override the mock to simulate a failure.
    const mockError = { message: 'Server is down' };
    global.google.script.run.getOnboardings = jest.fn(function () {
      if (this._failureHandler) this._failureHandler(mockError);
    });

    // ACT
    initialize();
    await flushPromises();

    // ASSERT
    const tableBody = document.getElementById('dashboard-table-body');
    expect(tableBody.textContent).toContain('Error loading data: Server is down');
  });

  it('should display a "no cases" message when the server returns an empty array', async () => {
    // ARRANGE: Override the mock to return an empty array for cases.
    global.google.script.run.getOnboardings = jest.fn(function () {
      if (this._successHandler) {
        this._successHandler([]); // Simulate server returning no cases
      }
    });

    // ACT
    initialize();
    await flushPromises();

    // ASSERT
    const tableBody = document.getElementById('dashboard-table-body');
    expect(tableBody.textContent).toContain('No matching cases found.');
    // Also verify that no regular case rows were created.
    const rows = tableBody.querySelectorAll('tr');
    expect(rows.length).toBe(1); // Should only be the "no cases" row
  });

  it('should apply the correct red color for a "rejected" status', async () => {
    // ARRANGE: Override the mock to return a case with a rejected status.
    const rejectedCase = [{ id: 'C-789', status: 'abgelehnt' }];
    global.google.script.run.getOnboardings = jest.fn(function () {
      if (this._successHandler) {
        this._successHandler(rejectedCase);
      }
    });

    // ACT
    initialize();
    await flushPromises();

    // ASSERT
    const tableBody = document.getElementById('dashboard-table-body');
    const statusPill = tableBody.querySelector('span'); // Get the first (and only) status pill

    // 1. Verify that the pill contains the correct CSS classes for a rejected status.
    expect(statusPill.classList.contains('bg-red-100')).toBe(true);
    expect(statusPill.classList.contains('text-red-800')).toBe(true);

    // 2. Verify it does NOT contain the default gray color.
    expect(statusPill.classList.contains('bg-gray-100')).toBe(false);
  });

  it('should reverse the sort direction when the same header is clicked twice', async () => {
    // ARRANGE
    initialize();
    await flushPromises();
    const idHeader = document.querySelector('[data-sort="id"]');

    // ACT 1: First click to sort by ID ascending.
    idHeader.dispatchEvent(new Event('click'));
    let rows = document.querySelectorAll('#dashboard-table-body tr');

    // ASSERT 1: Verify the initial ascending sort.
    expect(rows[0].textContent).toContain('C-123');
    expect(rows[1].textContent).toContain('C-456');

    // ACT 2: Second click on the same header.
    idHeader.dispatchEvent(new Event('click'));
    rows = document.querySelectorAll('#dashboard-table-body tr');

    // ASSERT 2: Verify the sort direction has been reversed to descending.
    expect(rows[0].textContent).toContain('C-456');
    expect(rows[1].textContent).toContain('C-123');
  });

  it('should maintain the relative order of items with equal sort values', async () => {
    // ARRANGE: Override the mock to return cases with duplicate values in a sortable column.
    const mockCasesWithDuplicates = [
      { id: 'C-003', full_name: 'Charlie', office: 'Berlin' },
      { id: 'C-001', full_name: 'Alice', office: 'Athens' },
      { id: 'C-002', full_name: 'Bob', office: 'Berlin' }, // Charlie and Bob are in the same office
    ];
    global.google.script.run.getOnboardings = jest.fn(function () {
      if (this._successHandler) {
        this._successHandler(mockCasesWithDuplicates);
      }
    });

    initialize();
    await flushPromises();

    // ACT: Sort by the 'office' column, which has duplicates.
    const officeHeader = document.querySelector('[data-sort="office"]');
    officeHeader.dispatchEvent(new Event('click'));

    // ASSERT
    const rows = document.querySelectorAll('#dashboard-table-body tr');
    const rowTexts = Array.from(rows).map(row => row.textContent);

    // 1. Verify that Athens comes before Berlin.
    expect(rowTexts[0]).toContain('Athens');
    expect(rowTexts[1]).toContain('Berlin');
    expect(rowTexts[2]).toContain('Berlin');

    // 2. Verify that the relative order of the two Berlin cases (Charlie and Bob) is preserved.
    // This confirms the `return 0;` line is working correctly.
    expect(rowTexts[1]).toContain('Charlie');
    expect(rowTexts[2]).toContain('Bob');
  });

it('should hide the "New Case" button if no form URL is returned', async () => {
    // ARRANGE: Override the mock to simulate the server returning null for the form URL.
    global.google.script.run.getFormUrl = jest.fn(function() {
        if (this._successHandler) {
          this._successHandler(null); // Simulate no form linked
        }
    });

    // ACT
    initialize();
    await flushPromises();

    // ASSERT
    const newCaseLink = document.getElementById('new-case-link');
    // 1. Verify that the button's display style was set to 'none'.
    expect(newCaseLink.style.display).toBe('none');
    // 2. Verify that the appropriate warning was logged to the console.
    expect(console.warn).toHaveBeenCalledWith("No Google Form is linked to this spreadsheet, hiding the 'New Case' button.");
  });

  it('renders form-supplied values as text, not HTML', async () => {
    const payload = '<img src=x onerror="window.__xss=1">';
    google.script.run.getOnboardings = jest.fn(function () {
      this._successHandler([{ id: '"><script>x</script>', full_name: payload, office: payload, supervisor: payload, status: payload }]);
    });
    initialize();
    await flushPromises();

    const tableBody = document.getElementById('dashboard-table-body');
    expect(tableBody.querySelector('img')).toBeNull();
    expect(tableBody.querySelector('script')).toBeNull();
    expect(tableBody.textContent).toContain(payload);
    const link = tableBody.querySelector('a');
    expect(link.getAttribute('href')).toBe('https://mock.url/dev?page=details&caseId=%22%3E%3Cscript%3Ex%3C%2Fscript%3E');
  });

  it('renders the error message as text, not HTML', async () => {
    google.script.run.getOnboardings = jest.fn(function () {
      this._failureHandler({ message: '<img src=x>' });
    });
    initialize();
    await flushPromises();

    const tableBody = document.getElementById('dashboard-table-body');
    expect(tableBody.querySelector('img')).toBeNull();
    expect(tableBody.textContent).toContain('Error loading data: <img src=x>');
  });
});
