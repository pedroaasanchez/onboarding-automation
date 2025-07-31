/**
 * @file This file provides global entry points for triggers and the frontend.
 * It acts as a bridge to the bundled code in Code.gs.
 * This file should NOT be part of the Rollup bundle.
 */

// --- Trigger Entry Point ---

function onFormSubmit(e) {
  // This global function calls the real onFormSubmit function inside your bundled code.
  exports.onFormSubmit(e);
}


// --- Frontend (google.script.run) Entry Points ---

function getOnboardingDetails(caseId) {
  return exports.getOnboardingDetails(caseId);
}

function checkAndAssignInventory(caseId) {
  return exports.checkAndAssignInventory(caseId);
}

function getOnboardings(){
  return exports.getOnboardings();
}

// ... create a simple wrapper like this for EVERY function your frontend needs to call.