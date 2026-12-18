import { processNewOnboardingCase_ } from './Controller';
import { requireTriggerOrAdmin_ } from './Auth';

/**
 * This function runs when a user submits the Google Form.
 * It parses the form data and passes it to the database function.
 * Because the function is global, the client can call it too, so it only
 * runs for events from this project's own triggers, or for an admin.
 * @param {Object} e The event object from the form submission trigger.
 */
export function onFormSubmit(e) {
  requireTriggerOrAdmin_(e);

  try {
    const caseData = {
      firstName: e.namedValues['First Name'][0],
      lastName: e.namedValues['Last Name'][0],
      privateEmail: e.namedValues['Private Email Address'][0],
      internStartingDate: e.namedValues['Starting Date'][0],
      office: e.namedValues['Office'][0],
      supervisor: e.namedValues['Supervisor'][0],
    };

    // Call the database function with the clean data object.
    const newCase = processNewOnboardingCase_(caseData);

    // Log success
    console.log(`Successfully created new case: ${newCase.id}`);

  } catch (error) {
    /** @type {Error | import('gaxios').GaxiosError} */
    // Log any errors for debugging.
    console.error(`Failed to add case: ${error.message}`);
  }
}