/**
 * IMPORTANT: BLOCK "module.exports = ..." MUST BE COMMENTED OUT BEFORE RUNNING FILE IN GAS
 */

/**
 * This function runs when a user submits the Google Form.
 * It parses the form data and passes it to the database function.
 * @param {Object} e The event object from the form submission trigger.
 */
function onFormSubmit(e) {
  try {
    //TODO debug
    // e.namedValues is an object like: {'First Name': ['John'], 'Last Name': ['Doe']}
    // We extract the first value from each array to create a clean object.
    const caseData = {
      firstName: e.namedValues['First Name'][0],
      lastName: e.namedValues['Last Name'][0],
      privateEmail: e.namedValues['Private Email'][0],
      internStartingDate: e.namedValues['Intern Starting Date'][0],
      // Add any other optional fields from your form here
      // supervisor: e.namedValues['Supervisor'][0], 
    };
    
    // Call the database function with the clean data object.
    const newCase = addCase(caseData);
    
    // Optional: Log success or send a confirmation email.
    console.log(`Successfully created new case: ${newCase.id}`);

  } catch (error) {
    // Optional: Log any errors for debugging.
    console.error(`Failed to add case: ${error.message}`);
  }
}