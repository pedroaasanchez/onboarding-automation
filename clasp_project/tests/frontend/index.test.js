import { initialize } from '../../src/frontend/js/index.js';

const flushPromises = () => new Promise(resolve => setTimeout(resolve, 0));
describe('Dashboard Page (index.js)', () => {
  const mockCases = [
    { id: 'C-123', full_name: 'Jane Doe', office: 'Athens', supervisor: 'Anna K.', status: 'Aktiv' },
    { id: 'C-456', full_name: 'John Smith', office: 'Berlin', supervisor: 'Max M.', status: 'In Vorbereitung' },
  ];

  beforeEach(() => {
    // 1. Set up the JSDOM environment with a VALID HTML structure.
    //    The <tbody> and sortable headers are now inside a <table>.
    document.body.innerHTML = `
      <span id="user-name"></span>
      <input type="search" id="search-bar">
      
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

    // 2. Mock the global `google.script.run` object. (This is unchanged)
    global.google = {
      script: {
        run: {
          _successHandler: null,
          withSuccessHandler: jest.fn(function(callback) {
            this._successHandler = callback;
            return this;
          }),
          withFailureHandler: jest.fn(function() {
            // This can be a simple mock for now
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

  // Your 'it' blocks for testing remain exactly the same.
  it('should fetch and render the case data when the page loads', async () => {
    initialize();
    await flushPromises();
    
    const tableBody = document.getElementById('dashboard-table-body');
    const rows = tableBody.querySelectorAll('tr');
    
    expect(rows.length).toBe(2);
    expect(rows[0].innerHTML).toContain('C-123');
    expect(document.getElementById('user-name').textContent).toBe('test.user@example.com');
  });
  
  it('should filter the table when a user types in the search bar', async () => {
    initialize();
    await flushPromises();

    const searchBar = document.getElementById('search-bar');
    searchBar.value = 'berlin';
    searchBar.dispatchEvent(new Event('input'));

    const tableBody = document.getElementById('dashboard-table-body');
    const rows = tableBody.querySelectorAll('tr');
    
    expect(rows.length).toBe(1);
    expect(rows[0].innerHTML).toContain('C-456');
  });
});