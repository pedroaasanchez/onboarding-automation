/**
 * @file Jest test suite for onFormSubmit.
 */

// Import the module to be tested
const Code = require("../../src/backend/Code");

// Mock the Controller module. This replaces the real module with mock definitions.
jest.mock("../../src/backend/Controller", () => ({
    processNewOnboardingCase_: jest.fn(),
}), { virtual: true });

// Mock the Auth module so each test can decide whether the caller passes.
jest.mock("../../src/backend/Auth", () => ({
    requireTriggerOrAdmin_: jest.fn(),
}), { virtual: true });
const Auth = require("../../src/backend/Auth");

// Now, require the mocked module to get a handle on the mock function
const Controller = require("../../src/backend/Controller");

// Mock the global console object to spy on its methods
global.console = {
    log: jest.fn(),
    error: jest.fn(),
};

global.processNewOnboardingCase_ = Controller.processNewOnboardingCase_;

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
  it('should parse form data and call processNewOnboardingCase_ on success', () => {
    // Arrange
    Controller.processNewOnboardingCase_.mockReturnValue({ id: 'case-123' });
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
    expect(Controller.processNewOnboardingCase_).toHaveBeenCalledWith(expectedCaseData);
    expect(Controller.processNewOnboardingCase_).toHaveBeenCalledTimes(1);
    // Assert that the success message was logged to the console.
    expect(console.log).toHaveBeenCalledWith('Successfully created new case: case-123');
    // Ensure no error was logged.
    expect(console.error).not.toHaveBeenCalled();
  });

  // ## Red Case: Error during processing
  it('should log an error if processNewOnboardingCase_ throws an exception', () => {
    // Arrange
    const error = new Error('Database connection failed');
    Controller.processNewOnboardingCase_.mockImplementation(() => {
      throw error;
    });
    const mockEvent = createMockEvent();

    // Act
    Code.onFormSubmit(mockEvent);

    // Assert
    // Check that the function was still called.
    expect(Controller.processNewOnboardingCase_).toHaveBeenCalled();
    // Check that the catch block logged the correct error message.
    expect(console.error).toHaveBeenCalledWith('Failed to add case: Database connection failed');
    // Ensure no success message was logged.
    expect(console.log).not.toHaveBeenCalled();
  });

  // ## Authorization
  it('should check the caller with the trigger event before doing anything', () => {
    const mockEvent = { ...createMockEvent(), triggerUid: '12345' };
    Controller.processNewOnboardingCase_.mockReturnValue({ id: 'case-123' });

    Code.onFormSubmit(mockEvent);

    expect(Auth.requireTriggerOrAdmin_).toHaveBeenCalledWith(mockEvent);
  });

  it('should reject a call that is neither a project trigger nor an admin', () => {
    Auth.requireTriggerOrAdmin_.mockImplementationOnce(() => {
      throw new Error('Access denied: you are not authorized to perform this action.');
    });

    expect(() => Code.onFormSubmit(createMockEvent())).toThrow('Access denied');
    expect(Controller.processNewOnboardingCase_).not.toHaveBeenCalled();
  });
});
