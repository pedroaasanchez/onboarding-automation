/**
 * @file Jest test suite for onFormSubmit.
 */

// Import the module to be tested
const Code = require("../../src/backend/Code");

// Mock the Controller module. This replaces the real module with mock definitions.
jest.mock("../../src/backend/Controller", () => ({
    processNewOnboardingCase: jest.fn(),
}), { virtual: true });

// Now, require the mocked module to get a handle on the mock function
const Controller = require("../../src/backend/Controller");

// Mock the global console object to spy on its methods
global.console = {
    log: jest.fn(),
    error: jest.fn(),
};

// Your production code calls `processNewOnboardingCase` as if it's a global function.
// We must simulate that behavior by attaching our mock to the global scope for the tests.
global.processNewOnboardingCase = Controller.processNewOnboardingCase;

describe('onFormSubmit', () => {

  // Before each test, clear the history of all mocks to ensure a clean slate
  beforeEach(() => {
      jest.clearAllMocks();
  });

  /**
   * Helper function to create a mock Google Form event object.
   */
  const createMockEvent = (overrides = {}) => {
    const defaultValues = {
      'First Name': ['John'],
      'Last Name': ['Doe'],
      'Private Email Address': ['john.doe@example.com'],
      'Starting Date': ['2025-08-11'],
      'Office': ['Main Office'],
      'Supervisor': ['Jane Smith'],
    };
    return { namedValues: { ...defaultValues, ...overrides } };
  };

  // ## Green Case: Successful Submission
  it('should parse form data and call processNewOnboardingCase on success', () => {
    // Arrange
    Controller.processNewOnboardingCase.mockReturnValue({ id: 'case-123' });
    const mockEvent = createMockEvent();
    const expectedCaseData = {
      firstName: 'John',
      lastName: 'Doe',
      privateEmail: 'john.doe@example.com',
      internStartingDate: '2025-08-11',
      office: 'Main Office',
      supervisor: 'Jane Smith',
    };

    // Act
    Code.onFormSubmit(mockEvent);

    // Assert
    expect(Controller.processNewOnboardingCase).toHaveBeenCalledWith(expectedCaseData);
    expect(Controller.processNewOnboardingCase).toHaveBeenCalledTimes(1);
    // Assert that the success message was logged to the console.
    expect(console.log).toHaveBeenCalledWith('Successfully created new case: case-123');
    // Ensure no error was logged.
    expect(console.error).not.toHaveBeenCalled();
  });

  // ## Red Case: Error during processing
  it('should log an error if processNewOnboardingCase throws an exception', () => {
    // Arrange
    const error = new Error('Database connection failed');
    Controller.processNewOnboardingCase.mockImplementation(() => {
      throw error;
    });
    const mockEvent = createMockEvent();

    // Act
    Code.onFormSubmit(mockEvent);

    // Assert
    // Check that the function was still called.
    expect(Controller.processNewOnboardingCase).toHaveBeenCalled();
    // Check that the catch block logged the correct error message.
    expect(console.error).toHaveBeenCalledWith('Failed to add case: Database connection failed');
    // Ensure no success message was logged.
    expect(console.log).not.toHaveBeenCalled();
  });
});
