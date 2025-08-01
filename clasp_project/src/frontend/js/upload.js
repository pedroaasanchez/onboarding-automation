// --- MODULE-LEVEL STATE ---
// This variable is now scoped to this module, not the global window object.
let currentCaseData = null;

// --- INITIALIZATION ---

/**
 * The main function to initialize the upload page. It attaches the necessary
 * event listeners to the buttons and forms.
 * It is exported so our tests can call it directly.
 */
export function initialize() {
  document.getElementById('case-lookup-button').addEventListener('click', handleCaseLookup);
  document.getElementById('upload-form').addEventListener('submit', handleFormSubmit);
}

/**
 * This event listener is the bridge between the browser environment and our
 * testable module. It ensures our initialize function runs automatically on page load.
 */
window.addEventListener('load', initialize);


// --- HELPER FUNCTIONS ---
// All logic functions are now private to this module.

function showLoader(isLoading) {
  document.getElementById('loader').style.display = isLoading ? 'flex' : 'none';
}

function showMessage(text, isError = false) {
  const messageArea = document.getElementById('message-area');
  messageArea.textContent = text;
  messageArea.className = isError ? 'mt-4 text-center text-red-600' : 'mt-4 text-center text-green-600';
}

function handleCaseLookup() {
  const searchTerm = document.getElementById('case-search-input').value;
  if (!searchTerm) {
    showMessage('Please enter a Case ID or name.', true);
    return;
  }
  showLoader(true);
  google.script.run
    .withSuccessHandler(renderPage)
    .withFailureHandler(err => {
      showLoader(false);
      showMessage(err.message, true);
    })
    .findCaseByTerm(searchTerm);
}

function renderPage(caseDetails) {
  showLoader(false);
  if (!caseDetails) {
    showMessage('No case found with that ID or name.', true);
    document.getElementById('main-content').style.display = 'none';
    return;
  }
  currentCaseData = caseDetails;
  document.getElementById('lookup-section').style.display = 'none';
  document.getElementById('main-content').style.display = 'block';
  document.getElementById('page-header').textContent = `Add Documents to Case Nr. ${caseDetails.id}`;

  const statusList = document.getElementById('status-list');
  statusList.innerHTML = '';
  // The original code used JSON.parse, but Apps Script often returns objects directly.
  // We'll check if it's a string first for safety.
  const checklist = typeof caseDetails.document_checklist === 'string'
    ? JSON.parse(caseDetails.document_checklist || '{}')
    : (caseDetails.document_checklist || {});

  for (const docName in checklist) {
    const doc = checklist[docName];
    statusList.innerHTML += `<div class="text-sm">${docName}: <span class="font-medium">${doc.status}</span></div>`;
  }

  const docSelect = document.getElementById('document-type-select');
  docSelect.innerHTML = '';
  let hasSubmittableDocs = false;
  for (const docName in checklist) {
    const doc = checklist[docName];
    if (doc.status === 'missing' || doc.status === 'rejected') {
      const option = document.createElement('option');
      option.value = docName;
      option.textContent = docName;
      docSelect.appendChild(option);
      hasSubmittableDocs = true;
    }
  }

  const uploadButton = document.querySelector('#upload-form button');
  if (!hasSubmittableDocs) {
    docSelect.innerHTML = '<option disabled>All documents have been submitted</option>';
    if (uploadButton) uploadButton.disabled = true;
  } else {
    if (uploadButton) uploadButton.disabled = false;
  }
}

function handleFormSubmit(event) {
  event.preventDefault();
  const fileInput = document.getElementById('file-input');
  const file = fileInput ? fileInput.files[0] : null;
  const documentName = document.getElementById('document-type-select').value;

  if (!file) {
    showMessage('Please select a file to upload.', true);
    return;
  }

  if (file.type !== 'application/pdf') {
    showMessage('Invalid file type. Please upload a PDF.', true);
    return;
  }

  showLoader(true);
  showMessage('');

  const reader = new FileReader();
  reader.onload = function (e) {
    const fileData = e.target.result;
    const fileObject = {
      name: file.name,
      mimeType: file.type,
      // Convert ArrayBuffer to a regular array of bytes for Apps Script
      bytes: Array.from(new Uint8Array(fileData))
    };
    google.script.run
      .withSuccessHandler(uploadSuccess)
      .withFailureHandler(uploadError)
      .handleDocumentUpload(currentCaseData.id, documentName, fileObject);
  };
  reader.readAsArrayBuffer(file);
}

function uploadSuccess(newFileId) {
  showMessage(`Document successfully uploaded. Refreshing status...`);
  // Re-fetch the case details to show the updated status list
  google.script.run.withSuccessHandler(renderPage).findCaseByTerm(currentCaseData.id);
}

function uploadError(error) {
  showLoader(false);
  showMessage(error.message, true);
}
