/**
 * @file This file provides global entry points for triggers and the frontend.
 * It acts as a bridge to the bundled code in Code.gs.
 * This file should NOT be part of the Rollup bundle.
 */

// --- Trigger Entry Point ---

function onFormSubmit(e) {
  exports.onFormSubmit(e);
}

function dailyOnboardingCheck(e){
  return exports.dailyOnboardingCheck(e);
}

// --- Frontend (google.script.run) Entry Points ---

function getOnboardingDetails(caseId) {
  return exports.getOnboardingDetails(caseId);
}

function getOnboardings(){
  return exports.getOnboardings();
}

function getUserName(){
  return exports.getUserName();
}

function getWebAppUrl(){
  return exports.getWebAppUrl();
}

function updateMultipleCaseFields(caseId, updates){
  return exports.updateMultipleCaseFields(caseId, updates);
}

function findCaseByTerm(searchTerm){
  return exports.findCaseByTerm(searchTerm);
}

function handleDocumentUpload(caseId, documentName, fileObject){
  return exports.handleDocumentUpload(caseId, documentName, fileObject);
}

function updateDocumentStatus(caseId, documentName, isApproved, reason){
  return exports.updateDocumentStatus(caseId, documentName, isApproved, reason);
}

function markTaskAsDone(taskId){
  return exports.markTaskAsDone(taskId);
}

function updateOnboardingStatus(caseId, newStatus){
  return exports.updateOnboardingStatus(caseId, newStatus);
}

function getFormUrl(){
  return exports.getFormUrl();
}
// --- Podio OAuth Entry Points ---

// Run once from the Apps Script editor; logs the Podio authorization URL.
function showAuthorizationUrl(){
  return exports.showAuthorizationUrl();
}

// Called by Apps Script via the /usercallback URL after the state token is validated.
function authCallback(e){
  return exports.authCallback(e);
}
