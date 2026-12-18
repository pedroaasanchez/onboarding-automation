import { el, safeUrl } from './dom.js';

// --- MODULE-LEVEL STATE ---
let currentCaseData = {};
let webAppUrl = '';
let caseId = '';

// --- INITIALIZATION ---

/**
 * The main function to initialize the page.
 * @param {string} idFromScriptlet The case ID provided by the Apps Script template.
 */
export function initialize(idFromScriptlet) {
  caseId = idFromScriptlet;

  // Attach event listeners
  document.getElementById('save-button').addEventListener('click', saveChanges);
  document.getElementById('back-button').addEventListener('click', goBack);
  document.getElementById('documents-list').addEventListener('click', handleDocumentAction);
  document.getElementById('tasks-table-body').addEventListener('click', handleTaskAction);
  document.getElementById('status-select').addEventListener('change', handleStatusSelectChange);

  google.script.run.withSuccessHandler(url => {
    webAppUrl = url;
    document.getElementById('back-button').href = url;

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

// This event listener is the bridge between the browser and the module.
window.addEventListener('load', () => {
  // This scriptlet is replaced by Apps Script when serving the HTML.
  const id = "<?= caseId ?>"; 
  initialize(id);
});


// --- UI RENDERING & HELPERS ---

function renderPage(caseDetails) {
  if (!caseDetails) {
    showError({ message: "Could not find details for the provided Case ID." });
    return;
  }
  currentCaseData = caseDetails;

  document.getElementById('loader').style.display = 'none';
  document.getElementById('main-content').style.display = 'block';

  // Basic info
  document.getElementById('case-id').textContent = caseDetails.id || '-';
  document.getElementById('full-name').textContent = caseDetails.full_name || '-';
  document.getElementById('office-input').value = caseDetails.office || '';
  document.getElementById('supervisor-input').value = caseDetails.supervisor || '';
  
  // Populate the status dropdown
  const statusSelect = document.getElementById('status-select');
  statusSelect.replaceChildren(); // Clear previous options
  const allowedStatuses = ['Initiated', 'Arrival Prep', 'Waiting Arrival', 'In Training', 'On Hold', 'Cancelled', 'Complete'];
  allowedStatuses.forEach(status => {
      const option = document.createElement('option');
      option.value = status;
      option.textContent = status;
      statusSelect.appendChild(option);
  });
  statusSelect.value = caseDetails.status || 'Initiated';


  // Render tasks. Every value is set as text or an attribute, never parsed as HTML.
  const tasksBody = document.getElementById('tasks-table-body');
  tasksBody.replaceChildren();
  if (caseDetails.checklist && caseDetails.checklist.length > 0) {
    caseDetails.checklist.forEach(task => {
      const deadline = task.due_date ? new Date(task.due_date).toLocaleDateString('de-DE') : '-';
      const actionCell = el('td', { className: 'px-4 py-3' });
      if (task.status !== 'Done') {
        actionCell.appendChild(el('button', {
          className: 'text-xs text-green-700 hover:underline',
          attrs: { 'data-task-id': task.id },
          text: 'Mark as Done',
        }));
      }
      tasksBody.appendChild(el('tr', { className: 'text-sm' }, [
        el('td', { className: 'px-4 py-3', text: task.title || '-' }),
        el('td', { className: 'px-4 py-3', text: task.owner || '-' }),
        el('td', { className: 'px-4 py-3', text: deadline }),
        el('td', { className: 'px-4 py-3', text: task.status || '-' }),
        actionCell,
      ]));
    });
  } else {
    tasksBody.replaceChildren(el('tr', {}, [
      el('td', {
        className: 'px-4 py-3 text-center text-gray-500',
        attrs: { colspan: 5 },
        text: 'No tasks found.',
      }),
    ]));
  }

  // Render documents
  const docList = document.getElementById('documents-list');
  docList.replaceChildren();
  const checklist = caseDetails.document_checklist || {};
  const docNames = Object.keys(checklist);
  if (docNames.length > 0) {
    docNames.forEach(name => {
      const doc = checklist[name] || {};
      const fileLink = doc.fileUrl
        ? el('a', {
            className: 'text-red-600 hover:underline',
            attrs: { href: safeUrl(doc.fileUrl), target: '_blank', rel: 'noopener noreferrer' },
            text: 'View File',
          })
        : el('span', { text: 'No file' });
      const actions = el('div', { className: 'flex items-center gap-4' }, [fileLink]);
      if (doc.status === 'submitted_for_review') {
        actions.appendChild(el('div', { className: 'flex gap-2' }, [
          el('button', {
            className: 'text-xs text-green-700 hover:underline',
            attrs: { 'data-action': 'approve', 'data-doc-name': name },
            text: 'Approve',
          }),
          el('button', {
            className: 'text-xs text-red-700 hover:underline',
            attrs: { 'data-action': 'reject', 'data-doc-name': name },
            text: 'Reject',
          }),
        ]));
      }
      docList.appendChild(el('li', { className: 'flex items-center justify-between text-sm' }, [
        el('div', {}, [
          el('p', { className: 'font-medium text-gray-900', text: name }),
          el('p', { className: 'text-gray-500', text: `Status: ${doc.status}` }),
        ]),
        actions,
      ]));
    });
  } else {
    docList.replaceChildren(el('p', { className: 'text-sm text-gray-500', text: 'No documents required or found.' }));
  }

  document.getElementById('notes-textarea').value = caseDetails.notes || '';

  // Set page interactivity based on status
  _setPageInteractivity(caseDetails.status);
}

/**
 * Disables or enables page controls based on the case status.
 * @param {string} status The current status of the case.
 */
function _setPageInteractivity(status) {
    const isReadOnly = ['Complete', 'Cancelled'].includes(status);
    
    const elementsToDisable = [
        document.getElementById('office-input'),
        document.getElementById('supervisor-input'),
        document.getElementById('notes-textarea'),
        document.getElementById('save-button'),
        document.getElementById('status-select'),
    ];

    elementsToDisable.forEach(el => {
        if (el) el.disabled = isReadOnly;
    });

    document.querySelectorAll('[data-action], [data-task-id]').forEach(button => {
        button.disabled = isReadOnly;
        if(isReadOnly) {
            button.classList.add('opacity-50', 'cursor-not-allowed');
        } else {
            button.classList.remove('opacity-50', 'cursor-not-allowed');
        }
    });
}

// --- DATA & EVENT HANDLERS ---

function saveChanges() {
  const saveButton = document.getElementById('save-button');
  saveButton.disabled = true;
  saveButton.textContent = 'Saving...';

  const updates = [];
  // Status is no longer part of this save function.
  const fieldsToUpdate = {
    office: document.getElementById('office-input').value,
    supervisor: document.getElementById('supervisor-input').value,
    notes: document.getElementById('notes-textarea').value
  };

  for (const field in fieldsToUpdate) {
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
      google.script.run.withSuccessHandler(renderPage).getOnboardingDetails(caseId);
    })
    .withFailureHandler(showError)
    .updateMultipleCaseFields(caseId, updates);
}

/**
 * Handles the change event from the status dropdown.
 */
function handleStatusSelectChange(event) {
    const newStatus = event.target.value;
    const originalStatus = currentCaseData.status;

    if (newStatus === originalStatus) {
        return;
    }

    // Completion Logic Check
    if (newStatus === 'Complete') {
        const openTasks = currentCaseData.checklist.some(task => task.status !== 'Done');
        const unapprovedDocs = Object.values(currentCaseData.document_checklist).some(doc => doc.status !== 'approved');

        if (openTasks || unapprovedDocs) {
            let alertMessage = 'Cannot complete this case. The following items still require attention:\n';
            if (openTasks) alertMessage += '\n- There are one or more pending tasks.';
            if (unapprovedDocs) alertMessage += '\n- There are one or more unapproved or missing documents.';
            alert(alertMessage);
            // Revert the dropdown to its original value
            event.target.value = originalStatus;
            return;
        }
    }

    if (!confirm(`Are you sure you want to change the status from "${originalStatus}" to "${newStatus}"?`)) {
        event.target.value = originalStatus;
        return;
    }

    google.script.run
        .withSuccessHandler(() => {
            alert('Status updated successfully!');
            google.script.run.withSuccessHandler(renderPage).getOnboardingDetails(caseId);
        })
        .withFailureHandler(error => {
            showError(error);
            event.target.value = originalStatus;
        })
        .updateOnboardingStatus(caseId, newStatus);
}


function handleDocumentAction(event) {
  if (event.target.tagName !== 'BUTTON') return;
  const action = event.target.dataset.action;
  const docName = event.target.dataset.docName;
  if (!action || !docName) return;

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
  const taskId = event.target.dataset.taskId;
  if (taskId) {
    if (!confirm(`Are you sure you want to mark task ${taskId} as Done?`)) return;
    google.script.run
      .withSuccessHandler(() => {
        alert('Task updated successfully. Refreshing...');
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