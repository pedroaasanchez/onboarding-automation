/**
 * This function runs when a user submits the Google Form.
 * It parses the form data and passes it to the database function.
 * @param {Object} e The event object from the form submission trigger.
 */
export function onFormSubmit(e) {
  try {
    // e.namedValues is an object like: {'First Name': ['John'], 'Last Name': ['Doe']}
    const caseData = {
      firstName: e.namedValues['First Name'][0],
      lastName: e.namedValues['Last Name'][0],
      privateEmail: e.namedValues['Private Email Address'][0],
      internStartingDate: e.namedValues['Starting Date'][0],
      office: e.namedValues['Office'][0],
      supervisor: e.namedValues['Supervisor'][0], 
    };
    
    // Call the database function with the clean data object.
    const newCase = processNewOnboardingCase(caseData);
    
    // Optional: Log success or send a confirmation email.
    console.log(`Successfully created new case: ${newCase.id}`);

  } catch (error) {
    // Optional: Log any errors for debugging.
    console.error(`Failed to add case: ${error.message}`);
  }
}