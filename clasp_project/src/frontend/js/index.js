// src/frontend/js/index.js
import { el } from './dom.js';

// --- GLOBAL STATE ---
let allCases = [];
let sortState = { column: 'id', direction: 'asc' };
let WEB_APP_URL = '';

// --- INITIALIZATION ---
export function initialize() {
  google.script.run.withSuccessHandler(function(url) {
    WEB_APP_URL = url;
    google.script.run.withSuccessHandler(populateUserName).getUserName();
    google.script.run.withSuccessHandler(initialLoad).withFailureHandler(showError).getOnboardings();
  }).getWebAppUrl();

  document.getElementById('search-bar').addEventListener('input', handleSearch);
  document.querySelectorAll('.sortable-header').forEach(header => {
    header.addEventListener('click', handleSort);
  });

    google.script.run.withSuccessHandler(function(formUrl) {
    const newCaseLink = document.getElementById('new-case-link');
    if (formUrl) {
      // If a URL was found, set the button's href attribute.
      newCaseLink.href = formUrl;
    } else {
      // If no form is linked, hide the button to prevent errors.
      newCaseLink.style.display = 'none';
      console.warn("No Google Form is linked to this spreadsheet, hiding the 'New Case' button.");
    }
  }).getFormUrl();
}

window.addEventListener('load', initialize);

function initialLoad(casesFromServer) {
  allCases = casesFromServer;
  renderTable(allCases);
}

function populateUserName(name) {
  document.getElementById('user-name').textContent = name || 'User';
}

function renderTable(casesToRender) {
  const tableBody = document.getElementById('dashboard-table-body');
  tableBody.innerHTML = '';

  if (!casesToRender || casesToRender.length === 0) {
    tableBody.innerHTML = '<tr><td colspan="5" class="px-6 py-4 text-center text-gray-500">No matching cases found.</td></tr>';
    return;
  }

  casesToRender.forEach(function (c) {
    const detailsUrl = `${WEB_APP_URL}?page=details&caseId=${encodeURIComponent(c.id ?? '')}`;
    const cellClass = 'px-6 py-4 whitespace-nowrap text-sm';
    const row = el('tr', { className: 'hover:bg-gray-50' }, [
      el('td', { className: `${cellClass} font-medium text-gray-900` }, [
        el('a', {
          className: 'text-red-600 hover:text-red-800 hover:underline',
          attrs: { href: detailsUrl },
          text: c.id || 'N/A',
        }),
      ]),
      el('td', { className: `${cellClass} text-gray-700`, text: c.full_name || 'N/A' }),
      el('td', { className: `${cellClass} text-gray-500`, text: c.office || 'N/A' }),
      el('td', { className: `${cellClass} text-gray-500`, text: c.supervisor || 'N/A' }),
      el('td', { className: cellClass }, [getStatusPill(c.status)]),
    ]);
    tableBody.appendChild(row);
  });
}

function getStatusPill(status) {
  let colorClasses = 'bg-gray-100 text-gray-800';
  const lowerStatus = String(status || '').toLowerCase();
  if (lowerStatus === 'in vorbereitung') colorClasses = 'bg-yellow-100 text-yellow-800';
  else if (lowerStatus === 'aktiv' || lowerStatus === 'active') colorClasses = 'bg-green-100 text-green-800';
  else if (lowerStatus === 'abgelehnt' || lowerStatus === 'rejected') colorClasses = 'bg-red-100 text-red-800';
  return el('span', {
    className: `px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${colorClasses}`,
    text: status,
  });
}

function handleSearch(event) {
  const searchTerm = event.target.value.toLowerCase();
  const filteredCases = !searchTerm ? allCases : allCases.filter(c => 
    Object.values(c).some(val => String(val).toLowerCase().includes(searchTerm))
  );
  renderTable(filteredCases);
}

function handleSort(event) {
  const column = event.currentTarget.dataset.sort;
  if (sortState.column === column) {
    sortState.direction = sortState.direction === 'asc' ? 'desc' : 'asc';
  } else {
    sortState.column = column;
    sortState.direction = 'asc';
  }

  const sortedCases = [...allCases].sort((a, b) => {
    const valA = a[sortState.column] || '';
    const valB = b[sortState.column] || '';
    if (valA < valB) return sortState.direction === 'asc' ? -1 : 1;
    if (valA > valB) return sortState.direction === 'asc' ? 1 : -1;
    return 0;
  });
  renderTable(sortedCases);
}

function showError(error) {
  const tableBody = document.getElementById('dashboard-table-body');
  tableBody.replaceChildren(
    el('tr', {}, [
      el('td', {
        className: 'px-6 py-4 text-center text-red-600',
        attrs: { colspan: 5 },
        text: `Error loading data: ${error && error.message}`,
      }),
    ])
  );
}