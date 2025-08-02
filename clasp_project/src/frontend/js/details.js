// --- MODULE-LEVEL STATE ---
// These are scoped to this module, not the global window object.
let currentCaseData = {};
let webAppUrl = '';
let caseId = ''; // We'll store the case ID here for module-wide access.

// --- INITIALIZATION ---

/**
 * The main function to initialize the page. It accepts the case ID as an
 * argument, making it easy to call directly from a test.
 * @param {string} idFromScriptlet The case ID provided by the Apps Script template.
 */
export function initialize(idFromScriptlet) {
  caseId = idFromScriptlet; // Store the ID for other functions to use.

  // Attach event listeners programmatically instead of using inline 'onclick'.
  document.getElementById('save-button').addEventListener('click', saveChanges);
  document.getElementById('back-button').addEventListener('click', goBack);
  document.getElementById('documents-list').addEventListener('click', handleDocumentAction);
  document.getElementById('tasks-table-body').addEventListener('click', handleTaskAction);

  google.script.run.withSuccessHandler(url => {
    webAppUrl = url;
    document.getElementById('back-button').href = url; // Set the href for right-click/new tab functionality.

    if (caseId) {
      google.script.run
        .withSuccessHandler(renderPage)
        .withFailureHandler(showError)
        .getOnboardingDetails(caseId);
    } else {
      showError({ message: "No Case ID provided." });
    }
  }).getWebAppUrl();
}

/**
 * This event listener is the bridge between the browser/Apps Script environment
 * and our testable module. It runs on page load and passes the server-provided
 * case ID into our initialize function.
 */
window.addEventListener('load', () => {
  // This preserves the original functionality of using the scriptlet.
  const id = "<?= caseId ?>";
  initialize(id);
});


// --- HELPER FUNCTIONS ---
// These are now internal to the module.

function renderPage(caseDetails) {
  if (!caseDetails) {
    showError({ message: "Could not find details for the provided Case ID." });
    return;
  }
  currentCaseData = caseDetails;

  document.getElementById('loader').style.display = 'none';
  document.getElementById('main-content').style.display = 'block';

  document.getElementById('case-id').textContent = caseDetails.id || '-';
  document.getElementById('full-name').textContent = caseDetails.full_name || '-';
  document.getElementById('office-input').value = caseDetails.office || '';
  document.getElementById('supervisor-input').value = caseDetails.supervisor || '';
  document.getElementById('status-select').value = caseDetails.status || 'In Vorbereitung';

  const tasksBody = document.getElementById('tasks-table-body');
  tasksBody.innerHTML = '';
  if (caseDetails.checklist && caseDetails.checklist.length > 0) {
    caseDetails.checklist.forEach(task => {
      const deadline = task.due_date ? new Date(task.due_date).toLocaleDateString('de-DE') : '-';
      let actionCell = '';
      if (task.status !== 'Done') {
        actionCell = `<button data-task-id="${task.id}" class="text-xs text-green-700 hover:underline">Mark as Done</button>`;
      }
      tasksBody.innerHTML += `
      <tr class="text-sm">
      <td class="px-4 py-3">${task.title || '-'}</td>
      <td class="px-4 py-3">${task.owner || '-'}</td>
      <td class="px-4 py-3">${deadline}</td>
      <td class="px-4 py-3">${task.status || '-'}</td>
      <td class="px-4 py-3">${actionCell}</td>
      </tr>`;
    });
  } else {
    tasksBody.innerHTML = '<tr><td colspan="5" class="px-4 py-3 text-center text-gray-500">No tasks found.</td></tr>';
  }

  const docList = document.getElementById('documents-list');
  docList.innerHTML = '';
  const checklist = caseDetails.document_checklist || {};
  const docNames = Object.keys(checklist);

  if (docNames.length > 0) {
    docNames.forEach(name => {
      const doc = checklist[name];
      const fileLink = doc.fileUrl ? `<a href="${doc.fileUrl}" target="_blank" class="text-red-600 hover:underline">View File</a>` : '<span>No file</span>';

      let actionButtons = '';
      if (doc.status === 'submitted_for_review') {
        actionButtons = `
          <div class="flex gap-2">
            <button data-action="approve" data-doc-name="${name}" class="text-xs text-green-700 hover:underline">Approve</button>
            <button data-action="reject" data-doc-name="${name}" class="text-xs text-red-700 hover:underline">Reject</button>
          </div>
        `;
      }

      const listItem = `
        <li class="flex items-center justify-between text-sm">
          <div>
            <p class="font-medium text-gray-900">${name}</p>
            <p class="text-gray-500">Status: ${doc.status}</p>
          </div>
          <div class="flex items-center gap-4">
            ${fileLink}
            ${actionButtons}
          </div>
        </li>
      `;
      docList.innerHTML += listItem;
    });
  } else {
    docList.innerHTML = '<p class="text-sm text-gray-500">No documents required or found.</p>';
  }

  document.getElementById('notes-textarea').value = caseDetails.notes || '';
}

function saveChanges() {
  const saveButton = document.getElementById('save-button');
  saveButton.disabled = true;
  saveButton.textContent = 'Saving...';

  const updates = [];
  const fieldsToUpdate = {
    office: document.getElementById('office-input').value,
    supervisor: document.getElementById('supervisor-input').value,
    status: document.getElementById('status-select').value,
    notes: document.getElementById('notes-textarea').value
  };

  for (const field in fieldsToUpdate) {
    // Ensure we are comparing with the same types and handle null/undefined cases
    if (String(currentCaseData[field] || '') !== String(fieldsToUpdate[field])) {
      updates.push({ fieldName: field, newValue: fieldsToUpdate[field] });
    }
  }

  if (updates.length === 0) {
    alert("No changes to save.");
    saveButton.disabled = false;
    saveButton.textContent = 'Save Changes';
    return;
  }

  google.script.run
    .withSuccessHandler(() => {
      alert('Changes saved successfully!');
      saveButton.disabled = false;
      saveButton.textContent = 'Save Changes';
      // Re-fetch details to ensure the UI reflects the saved state
      google.script.run.withSuccessHandler(renderPage).getOnboardingDetails(caseId);
    })
    .withFailureHandler(showError)
    .updateMultipleCaseFields(caseId, updates);
}

function handleDocumentAction(event) {
  // Check if a button was clicked
  if (event.target.tagName !== 'BUTTON') return;

  const action = event.target.dataset.action;
  const docName = event.target.dataset.docName;
  const caseId = currentCaseData.id;

  if (action === 'approve') {
    handleApprove(caseId, docName);
  } else if (action === 'reject') {
    handleReject(caseId, docName);
  }
}

function handleApprove(caseId, documentName) {
  if (!confirm(`Are you sure you want to approve "${documentName}"?`)) return;

  google.script.run
    .withSuccessHandler(() => {
      alert('Document approved successfully. Refreshing...');
      google.script.run.withSuccessHandler(renderPage).getOnboardingDetails(caseId);
    })
    .withFailureHandler(showError)
    .updateDocumentStatus(caseId, documentName, true, 'Approved by Admin');
}

function handleReject(caseId, documentName) {
  const reason = prompt(`Please provide a reason for rejecting "${documentName}":`);
  if (reason) {
    google.script.run
      .withSuccessHandler(() => {
        alert('Document rejected successfully. Refreshing...');
        google.script.run.withSuccessHandler(renderPage).getOnboardingDetails(caseId);
      })
      .withFailureHandler(showError)
      .updateDocumentStatus(caseId, documentName, false, reason);
  }
}

function handleTaskAction(event) {
  // Use event delegation to check if a "Mark as Done" button was clicked.
  const taskId = event.target.dataset.taskId;
  if (taskId) {
    if (!confirm(`Are you sure you want to mark task ${taskId} as Done?`)) return;

    google.script.run
      .withSuccessHandler(() => {
        alert('Task updated successfully. Refreshing...');
        // Refresh the page data to show the new status
        google.script.run.withSuccessHandler(renderPage).getOnboardingDetails(caseId);
      })
      .withFailureHandler(showError)
      .markTaskAsDone(taskId);
  }
}

function goBack() {
  if (webAppUrl) {
    window.location.href = webAppUrl;
  }
}

function showError(error) {
  document.getElementById('loader').style.display = 'none';
  const errorDiv = document.getElementById('error-message');
  errorDiv.style.display = 'block';
  errorDiv.textContent = 'Error: ' + error.message;
}