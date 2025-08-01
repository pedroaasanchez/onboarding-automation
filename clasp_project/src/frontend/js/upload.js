let currentCaseData = null;

window.addEventListener('load', function() {
    document.getElementById('case-lookup-button').addEventListener('click', handleCaseLookup);
    document.getElementById('upload-form').addEventListener('submit', handleFormSubmit);
});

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
  const checklist = JSON.parse(currentCaseData.document_checklist || '{}');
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
  
  if (!hasSubmittableDocs) {
    docSelect.innerHTML = '<option disabled>All documents have been submitted</option>';
    document.querySelector('#upload-form button').disabled = true;
  } else {
     document.querySelector('#upload-form button').disabled = false;
  }
}

function handleFormSubmit(event) {
  event.preventDefault();
  const file = document.getElementById('file-input').files[0];
  const documentName = document.getElementById('document-type-select').value;
  if (!file) {
    showMessage('Please select a file to upload.', true);
    return;
  }
  showLoader(true);
  showMessage('');

  const reader = new FileReader();
  reader.onload = function(e) {
    const fileData = e.target.result;
    const fileObject = {
      name: file.name,
      mimeType: file.type,
      bytes: Array.from(new Int8Array(fileData))
    };
    google.script.run
      .withSuccessHandler(uploadSuccess)
      .withFailureHandler(uploadError)
      .uploadDocumentAndLinkToCase(currentCaseData.id, documentName, fileObject);
  };
  reader.readAsArrayBuffer(file);
}

function uploadSuccess(newFileId) {
  showMessage(`Document successfully uploaded. Refreshing status...`);
  google.script.run.withSuccessHandler(renderPage).findCaseByTerm(currentCaseData.id);
}

function uploadError(error) {
    showLoader(false);
    showMessage(error.message, true);
}