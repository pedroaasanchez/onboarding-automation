// We ONLY import the single public function from our module.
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
      <table>
        <thead>
          <tr>
            <th class="sortable-header" data-sort="id">ID</th>
            <th class="sortable-header" data-sort="full_name">Name</th>
          </tr>
        </thead>
        <tbody id="dashboard-table-body"></tbody>
      </table>
    `;

    // Mock the global `google.script.run` object.
    global.google = {
      script: {
        run: {
          _successHandler: null,
          // Add a property to store the failure handler.
          _failureHandler: null, 
          withSuccessHandler: jest.fn(function(callback) {
            this._successHandler = callback;
            return this;
          }),
          // Update this function to store the callback.
          withFailureHandler: jest.fn(function(callback) {
            this._failureHandler = callback;
            return this;
          }),
          getOnboardings: jest.fn(function() {
            if (this._successHandler) {
              this._successHandler(mockCases);
            }
          }),
          getUserName: jest.fn(function() {
            if (this._successHandler) {
              this._successHandler('test.user@example.com');
            }
          }),
          getWebAppUrl: jest.fn(function() {
            if (this._successHandler) {
              this._successHandler('https://mock.url/dev');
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
    global.google.script.run.getOnboardings = jest.fn(function() {
        if (this._failureHandler) this._failureHandler(mockError);
    });

    // ACT
    initialize();
    await flushPromises();

    // ASSERT
    const tableBody = document.getElementById('dashboard-table-body');
    expect(tableBody.textContent).toContain('Error loading data: Server is down');
  });
});

