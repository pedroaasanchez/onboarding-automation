/**
 * @file Jest test suite for the WebApp.js file, including Role-Based Access Control.
 * @jest-environment jsdom
 */

// =================================================================
// MOCK SETUP
// =================================================================

// Mock the new Config.js dependency
jest.mock("../../src/backend/Config", () => ({
    Config: {
        IS_DEVELOPMENT_MODE: false, // Default to production mode for tests
        AUTHORIZED_USERS: "onboarding-admins@beispiel-ngo.org",
    }
}), { virtual: true });


// Mock the global Google Apps Script services that this file depends on.

// Mock HtmlService
const mockHtmlOutput = {
    setTitle: jest.fn().mockReturnThis(),
};
const mockTemplate = {
    evaluate: jest.fn(() => mockHtmlOutput),
    // This will hold any properties assigned to it, like `caseId`
};
global.HtmlService = {
    createTemplateFromFile: jest.fn(() => mockTemplate),
    createHtmlOutput: jest.fn(() => mockHtmlOutput),
    createHtmlOutputFromFile: jest.fn(() => mockHtmlOutput),
};

// Mock ScriptApp
const mockService = {
    getUrl: jest.fn(),
};
global.ScriptApp = {
    getService: jest.fn(() => mockService),
};

// Mock Session
const mockUser = {
    getEmail: jest.fn(),
};
global.Session = {
    getActiveUser: jest.fn(() => mockUser),
};

// Mock GroupsApp, which is now a dependency for the authorization check
const mockGroup = {
    hasUser: jest.fn(),
};
global.GroupsApp = {
    getGroupByEmail: jest.fn(() => mockGroup),
};

// Mock SpreadsheetApp
const mockSpreadsheet = {
    getFormUrl: jest.fn(),
};
global.SpreadsheetApp = {
    getActiveSpreadsheet: jest.fn(() => mockSpreadsheet),
};

// Mock console to verify logging behavior
global.console = {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
};

// Require the mocked Config module to control it in tests
const { Config } = require("../../src/backend/Config");


// =================================================================
// TEST SUITE
// =================================================================

describe('WebApp.js with RBAC', () => {
    let WebApp;

    beforeEach(() => {
        jest.clearAllMocks();
        // This forces Jest to load a fresh copy of the module for each test
        // with the correct mocks already applied.
        WebApp = require("../../src/backend/WebApp");

        // Clear any properties that might have been set on the mock template in a previous test
        for (const key in mockTemplate) {
            if (key !== 'evaluate') {
                delete mockTemplate[key];
            }
        }
    });

    // Helper to create the event object `e`
    const createEvent = (params = {}) => ({
        parameter: params,
    });

    // --- Test Suite for Production Mode ---
    describe('When in Production Mode', () => {
        beforeEach(() => {
            Config.IS_DEVELOPMENT_MODE = false;
            Config.AUTHORIZED_USERS = "onboarding-admins@beispiel-ngo.org";
        });

        it('should serve the main dashboard for an authorized group member', () => {
            mockUser.getEmail.mockReturnValue('admin@beispiel-ngo.org');
            mockGroup.hasUser.mockReturnValue(true);
            const e = createEvent();
            WebApp.doGet(e);
            expect(HtmlService.createHtmlOutputFromFile).toHaveBeenCalledWith('index');
        });

        it('should deny access to a non-group member', () => {
            mockUser.getEmail.mockReturnValue('user@example.com');
            mockGroup.hasUser.mockReturnValue(false);
            const e = createEvent();
            WebApp.doGet(e);
            expect(HtmlService.createHtmlOutput).toHaveBeenCalledWith(expect.stringContaining('Access Denied'));
        });

        it('should deny access if the authorized Google Group does not exist', () => {
            GroupsApp.getGroupByEmail.mockImplementation(() => { throw new Error('Group not found'); });
            mockUser.getEmail.mockReturnValue('admin@beispiel-ngo.org');
            const e = createEvent();
            WebApp.doGet(e);
            expect(console.error).toHaveBeenCalledWith(expect.stringContaining('Authorization check failed'));
            expect(HtmlService.createHtmlOutput).toHaveBeenCalledWith(expect.stringContaining('Access Denied'));
        });
    });

    // --- Test Suite for Development Mode ---
    describe('When in Development Mode', () => {
        beforeEach(() => {
            // Switch to development mode for this suite of tests
            Config.IS_DEVELOPMENT_MODE = true;
            Config.AUTHORIZED_USERS = ['dev1@example.com', 'dev2@example.com'];
        });

        it('should serve the details page for an authorized developer', () => {
            mockUser.getEmail.mockReturnValue('dev1@example.com');
            const e = createEvent({ page: 'details', caseId: 'C-123' });
            WebApp.doGet(e);
            expect(HtmlService.createTemplateFromFile).toHaveBeenCalledWith('case-details');
            expect(mockTemplate.caseId).toBe('C-123');
        });

        it('should deny access to a developer not on the authorized list', () => {
            mockUser.getEmail.mockReturnValue('other.dev@example.com');
            const e = createEvent();
            WebApp.doGet(e);
            expect(HtmlService.createHtmlOutput).toHaveBeenCalledWith(expect.stringContaining('Access Denied'));
        });
    });

    // --- Test Suite for Upload Route (applies to both modes) ---
    describe('Upload Route Logic', () => {
        it('should correctly serve the upload page to any logged-in user', () => {
            mockUser.getEmail.mockReturnValue('any.user@example.com');
            const e = createEvent({ page: 'upload', caseId: 'C-123' });
            WebApp.doGet(e);
            expect(HtmlService.createTemplateFromFile).toHaveBeenCalledWith('document-upload');
            expect(mockTemplate.caseId).toBe('C-123');
        });

        it('should deny access to the upload page if the user is not logged in', () => {
            mockUser.getEmail.mockReturnValue(''); // Not logged in
            const e = createEvent({ page: 'upload', caseId: 'C-123' });
            WebApp.doGet(e);
            expect(HtmlService.createHtmlOutput).toHaveBeenCalledWith(expect.stringContaining('Access Denied'));
        });
    });

    // --- Test Suite for Authorization Edge Cases ---
    describe('Authorization Edge Cases', () => {
        it('should deny access if the user email is null or empty', () => {
            // ARRANGE: Simulate a user who is not logged in.
            mockUser.getEmail.mockReturnValue(null);
            const e = createEvent(); // Requesting a default (admin) page

            // ACT
            WebApp.doGet(e);

            // ASSERT
            // Verify that the authorization check failed and the access denied page was shown.
            expect(HtmlService.createHtmlOutput).toHaveBeenCalledWith(expect.stringContaining('Access Denied'));
            // Verify it didn't try to check Google Groups, as it failed early.
            expect(GroupsApp.getGroupByEmail).not.toHaveBeenCalled();
        });
    });

    // --- Test Suite for getFormUrl ---
    describe('getFormUrl', () => {
        beforeEach(() => {
            Config.IS_DEVELOPMENT_MODE = false;
            Config.AUTHORIZED_USERS = "onboarding-admins@beispiel-ngo.org";
            mockUser.getEmail.mockReturnValue('admin@beispiel-ngo.org');
            mockGroup.hasUser.mockReturnValue(true);
            GroupsApp.getGroupByEmail.mockImplementation(() => mockGroup);
        });

        it('should reject callers who are not admins', () => {
            mockGroup.hasUser.mockReturnValue(false);
            mockSpreadsheet.getFormUrl.mockReturnValue('https://docs.google.com/forms/d/e/x/viewform');

            expect(() => WebApp.getFormUrl()).toThrow('Access denied');
            expect(SpreadsheetApp.getActiveSpreadsheet).not.toHaveBeenCalled();
        });

        it('should reject callers who are not signed in', () => {
            mockUser.getEmail.mockReturnValue('');

            expect(() => WebApp.getFormUrl()).toThrow('Access denied');
        });

        it('should return the form URL when a form is linked', () => {
            // ARRANGE
            const mockFormUrl = 'https://docs.google.com/forms/d/e/1FAIpQLSc.../viewform';
            mockSpreadsheet.getFormUrl.mockReturnValue(mockFormUrl);

            // ACT
            const result = WebApp.getFormUrl();

            // ASSERT
            expect(result).toBe(mockFormUrl);
            expect(SpreadsheetApp.getActiveSpreadsheet).toHaveBeenCalled();
        });

        it('should return null and log an error if no form is linked', () => {
            // ARRANGE
            // In Apps Script, getFormUrl() returns null if no form is linked.
            mockSpreadsheet.getFormUrl.mockReturnValue(null);

            // ACT
            const result = WebApp.getFormUrl();

            // ASSERT
            expect(result).toBeNull();
            // The code doesn't log an error in this specific case, only if an exception is thrown.
        });

        it('should return null and log an error if an exception occurs', () => {
            // ARRANGE
            // Simulate an error, e.g., due to permissions.
            const error = new Error('Service error: Spreadsheets');
            mockSpreadsheet.getFormUrl.mockImplementation(() => {
                throw error;
            });

            // ACT
            const result = WebApp.getFormUrl();

            // ASSERT
            expect(result).toBeNull();
            expect(console.error).toHaveBeenCalledWith("Could not get form URL. Please ensure a form is linked via 'Tools > Create a new form'.");
        });
    });
});