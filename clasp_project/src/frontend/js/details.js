let currentCaseData = {};
let WEB_APP_URL = '';

window.addEventListener('load', function () {
  google.script.run.withSuccessHandler(function(url) {
    WEB_APP_URL = url;
    document.getElementById('back-button').href = url;

    const caseId = "<?= caseId ?>"; 
    if (caseId) {
      google.script.run
        .withSuccessHandler(renderPage)
        .withFailureHandler(showError)
        .getOnboardingDetails(caseId);
    } else {
      showError({ message: "No Case ID provided in the URL." });
    }
  }).getWebAppUrl();
});

// Make functions globally available so inline `onclick` can call them.
window.saveChanges = saveChanges;
window.goBack = goBack;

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
      tasksBody.innerHTML += `<tr class="text-sm"><td class="px-4 py-3">${task.title || '-'}</td><td class="px-4 py-3">${task.owner || '-'}</td><td class="px-4 py-3">${deadline}</td><td class="px-4 py-3">${task.status || '-'}</td></tr>`;
    });
  } else {
    tasksBody.innerHTML = '<tr><td colspan="4" class="px-4 py-3 text-center text-gray-500">No tasks found.</td></tr>';
  }

  const docList = document.getElementById('documents-list');
  docList.innerHTML = '';
  const checklist = caseDetails.document_checklist || {};
  const docNames = Object.keys(checklist);

  if (docNames.length > 0) {
    docNames.forEach(name => {
      const doc = checklist[name];
      const fileLink = doc.fileUrl ? `<a href="${doc.fileUrl}" target="_blank" class="text-red-600 hover:underline">View File</a>` : '<span>No file</span>';
      docList.innerHTML += `<li class="flex items-center justify-between text-sm"><div><p class="font-medium">${name}</p><p>Status: ${doc.status}</p></div>${fileLink}</li>`;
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

  const caseId = currentCaseData.id;
  const updates = [];
  const fieldsToUpdate = {
      office: document.getElementById('office-input').value,
      supervisor: document.getElementById('supervisor-input').value,
      status: document.getElementById('status-select').value,
      notes: document.getElementById('notes-textarea').value
  };

  for (const field in fieldsToUpdate) {
    if (currentCaseData[field] !== fieldsToUpdate[field]) {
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
    
function goBack() {
  if (WEB_APP_URL) {
    window.location.href = WEB_APP_URL;
  }
}

function showError(error) {
  document.getElementById('loader').style.display = 'none';
  const errorDiv = document.getElementById('error-message');
  errorDiv.style.display = 'block';
  errorDiv.textContent = 'Error: ' + error.message;
}