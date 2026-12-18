// import the single public function from the module.
import { initialize } from '../../src/frontend/js/upload.js';

// A helper function to wait for async DOM updates to complete
const flushPromises = () => new Promise(resolve => setTimeout(resolve, 0));

describe('Upload Page (upload.js)', () => {

  // Mock data simulating a case returned from the server.
  const mockCaseData = {
    id: 'C-123',
    full_name: 'Jane Doe',
    document_checklist: {
      "Passport": { status: 'missing' },
      "Contract": { status: 'rejected' },
      "Bank Details": { status: 'submitted_for_review' }
    }
  };

  // This setup runs before each test in the suite.
  beforeEach(() => {
    // 1. Set up the JSDOM environment with the page's complete HTML structure.
    document.body.innerHTML = `
      <div id="loader" style="display: none;"></div>
      <div id="message-area"></div>

      <section id="lookup-section">
        <input id="case-search-input">
        <button id="case-lookup-button">Find Case</button>
      </section>
      
      <main id="main-content" style="display: none;">
        <h1 id="page-header"></h1>
        <div id="status-list"></div>
        <form id="upload-form">
          <select id="document-type-select"></select>
          <input type="file" id="file-input">
          <button type="submit">Upload</button>
        </form>
      </main>
    `;

    // 2. Mock the global `google.script.run` object.
    global.google = {
      script: {
        run: {
          _successHandler: null,
          _failureHandler: null,
          withSuccessHandler: jest.fn(function (callback) { this._successHandler = callback; return this; }),
          withFailureHandler: jest.fn(function (callback) { this._failureHandler = callback; return this; }),
          findCaseByTerm: jest.fn(function (term) {
            if (term === 'C-123' && this._successHandler) {
              this._successHandler(mockCaseData);
            } else if (this._successHandler) {
              this._successHandler(null); // Simulate case not found
            }
          }),
          handleDocumentUpload: jest.fn(function () {
            if (this._successHandler) {
              this._successHandler('new-file-id-123'); // Simulate a successful upload
            }
          })
        },
      },
    };

    // 3. Mock the FileReader API used for handling file uploads.
    global.FileReader = jest.fn(() => ({
      readAsArrayBuffer: jest.fn(function () {
        // Simulate the file reading process and trigger the onload event.
        this.onload({ target: { result: new ArrayBuffer(8) } });
      }),
    }));
  });

  // Clean up mocks after each test to ensure test isolation.
  afterEach(() => {
    jest.restoreAllMocks();
  });


  // --- TEST SUITES ---

  describe('Case Lookup Functionality', () => {
    it('should find and render a case when a valid ID is entered', async () => {
      // ARRANGE
      initialize();
      const searchInput = document.getElementById('case-search-input');
      const lookupButton = document.getElementById('case-lookup-button');
      searchInput.value = 'C-123';

      // ACT
      lookupButton.dispatchEvent(new Event('click'));
      await flushPromises();

      // ASSERT
      expect(google.script.run.findCaseByTerm).toHaveBeenCalledWith('C-123');
      expect(document.getElementById('lookup-section').style.display).toBe('none');
      expect(document.getElementById('main-content').style.display).toBe('block');
      expect(document.getElementById('page-header').textContent).toContain('C-123');
      expect(document.getElementById('status-list').textContent).toContain('Passport: missing');
    });

    it('should show an error if no case is found', async () => {
      // ARRANGE
      initialize();
      document.getElementById('case-search-input').value = 'C-999';

      // ACT
      document.getElementById('case-lookup-button').dispatchEvent(new Event('click'));
      await flushPromises();

      // ASSERT
      expect(document.getElementById('message-area').textContent).toBe('No case found with that ID or name.');
      expect(document.getElementById('main-content').style.display).toBe('none');
    });

    it('should show an error if the server call fails during lookup', async () => {
      // ARRANGE
      const mockError = { message: 'Server connection timed out.' };
      google.script.run.findCaseByTerm = jest.fn(function () {
        if (this._failureHandler) this._failureHandler(mockError);
      });
      initialize();
      document.getElementById('case-search-input').value = 'C-123';

      // ACT
      document.getElementById('case-lookup-button').dispatchEvent(new Event('click'));
      await flushPromises();

      // ASSERT
      expect(document.getElementById('message-area').textContent).toBe(mockError.message);
    });

    it('should show a message if the lookup button is clicked with no input', () => {
      // ARRANGE
      initialize();

      // ACT
      document.getElementById('case-lookup-button').dispatchEvent(new Event('click'));

      // ASSERT
      expect(google.script.run.findCaseByTerm).not.toHaveBeenCalled();
      expect(document.getElementById('message-area').textContent).toBe('Please enter a Case ID or name.');
    });
  });

  describe('File Upload Functionality', () => {
    // For this group of tests, first load a case successfully.
    beforeEach(async () => {
      initialize();
      document.getElementById('case-search-input').value = 'C-123';
      document.getElementById('case-lookup-button').dispatchEvent(new Event('click'));
      await flushPromises();
    });

    it('should successfully upload a file and refresh the status', async () => {
      // ARRANGE
      const fileInput = document.getElementById('file-input');
      const mockFile = new File(['mock content'], 'passport.pdf', { type: 'application/pdf' });
      // Mock the files property of the input element
      Object.defineProperty(fileInput, 'files', { value: [mockFile] });

      // The dropdown should be pre-filled with 'Passport' and 'Contract'
      document.getElementById('document-type-select').value = 'Passport';

      // ACT
      document.getElementById('upload-form').dispatchEvent(new Event('submit'));
      await flushPromises();

      // ASSERT
      const expectedFileObject = {
        name: 'passport.pdf',
        mimeType: 'application/pdf',
        bytes: [0, 0, 0, 0, 0, 0, 0, 0]
      };
      expect(google.script.run.handleDocumentUpload).toHaveBeenCalledWith('C-123', 'Passport', expectedFileObject);
      expect(document.getElementById('message-area').textContent).toContain('Document successfully uploaded');
      // Check that the page refresh was triggered
      expect(google.script.run.findCaseByTerm).toHaveBeenCalledWith('C-123');
      expect(google.script.run.findCaseByTerm).toHaveBeenCalledTimes(2); // 1 for lookup, 1 for refresh
    });

    it('should show an error if the upload fails on the server', async () => {
      // ARRANGE
      const mockError = { message: 'Permission denied to upload file.' };

      const mockPdfFile = new File([''], 'contract.pdf', { type: 'application/pdf' });

      google.script.run.handleDocumentUpload = jest.fn(function () {
        if (this._failureHandler) this._failureHandler(mockError);
      });
      const fileInput = document.getElementById('file-input');
      Object.defineProperty(fileInput, 'files', {
        value: [mockPdfFile],
      });
      // ACT
      document.getElementById('upload-form').dispatchEvent(new Event('submit'));
      await flushPromises();

      // ASSERT
      expect(document.getElementById('message-area').textContent).toBe(mockError.message);
    });

    it('should show a message if the form is submitted with no file', () => {
      // ACT
      document.getElementById('upload-form').dispatchEvent(new Event('submit'));

      // ASSERT
      expect(google.script.run.handleDocumentUpload).not.toHaveBeenCalled();
      expect(document.getElementById('message-area').textContent).toBe('Please select a file to upload.');
    });
  });

  describe('Edge Cases', () => {
    it('should disable the form if all documents have been submitted', async () => {
      // ARRANGE: Override the mock to return a case with no submittable documents
      const completeCase = {
        id: 'C-456',
        document_checklist: { "Passport": { status: 'approved' } }
      };
      google.script.run.findCaseByTerm.mockImplementation(function (term) {
        if (this._successHandler) this._successHandler(completeCase);
      });
      initialize();
      document.getElementById('case-search-input').value = 'C-456';

      // ACT
      document.getElementById('case-lookup-button').dispatchEvent(new Event('click'));
      await flushPromises();

      // ASSERT
      const uploadButton = document.querySelector('#upload-form button');
      const docSelect = document.getElementById('document-type-select');
      expect(docSelect.textContent).toBe('All documents have been submitted');
      expect(uploadButton.disabled).toBe(true);
    });
  });

  describe('Escaping of stored values', () => {
    it('renders document names and statuses as text, not HTML', async () => {
      const payload = '<img src=x onerror="window.__xss=1">';
      google.script.run.findCaseByTerm = jest.fn(function () {
        this._successHandler({ id: 'C-123', document_checklist: { [payload]: { status: payload } } });
      });
      initialize();
      document.getElementById('case-search-input').value = 'C-123';
      document.getElementById('case-lookup-button').dispatchEvent(new Event('click'));
      await flushPromises();

      const statusList = document.getElementById('status-list');
      expect(statusList.querySelector('img')).toBeNull();
      expect(statusList.textContent).toBe(`${payload}: ${payload}`);
    });
  });
});
