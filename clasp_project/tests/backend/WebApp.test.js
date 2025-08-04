/**
 * @file Jest test suite for the WebApp.js file, which handles serving the UI.
 */

// =================================================================
// MOCK SETUP
// =================================================================

// Mock the global Google Apps Script services that this file depends on.

// Mock HtmlService
const mockHtmlOutput = {
    setTitle: jest.fn().mockReturnThis(),
};
const mockTemplate = {
    evaluate: jest.fn(() => mockHtmlOutput),
};
global.HtmlService = {
    createTemplateFromFile: jest.fn(() => mockTemplate),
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

// Now, require the module-under-test
const WebApp = require("../../src/backend/WebApp");

// =================================================================
// TEST SUITE
// =================================================================

describe('WebApp.js', () => {

    beforeEach(() => {
        jest.clearAllMocks();
        // Clear any properties that might have been set on the mock template in a previous test
        for (const key in mockTemplate) {
            if (key !== 'evaluate') {
                delete mockTemplate[key];
            }
        }
    });

    // --- Test Suite for doGet ---
    describe('doGet', () => {
        // Helper to create the event object `e`
        const createEvent = (params = {}) => ({
            parameter: params,
        });

        it('should serve the main dashboard by default', () => {
            const e = createEvent(); // No parameters
            WebApp.doGet(e);
            expect(HtmlService.createTemplateFromFile).toHaveBeenCalledWith('index');
            expect(mockHtmlOutput.setTitle).toHaveBeenCalledWith('Onboarding Dashboard');
        });

        it('should serve the main dashboard for an unknown page parameter', () => {
            const e = createEvent({ page: 'unknown' });
            WebApp.doGet(e);
            expect(HtmlService.createTemplateFromFile).toHaveBeenCalledWith('index');
            expect(mockHtmlOutput.setTitle).toHaveBeenCalledWith('Onboarding Dashboard');
        });

        it('should serve the details page when page=details and caseId is provided', () => {
            const e = createEvent({ page: 'details', caseId: 'C-123' });
            WebApp.doGet(e);
            expect(HtmlService.createTemplateFromFile).toHaveBeenCalledWith('case-details');
            // Check that the caseId was correctly passed to the template
            expect(mockTemplate.caseId).toBe('C-123');
            expect(mockHtmlOutput.setTitle).toHaveBeenCalledWith('Onboarding Case Details');
        });

        it('should serve the upload page when page=upload', () => {
            const e = createEvent({ page: 'upload' });
            WebApp.doGet(e);
            expect(HtmlService.createTemplateFromFile).toHaveBeenCalledWith('document-upload');
            expect(mockHtmlOutput.setTitle).toHaveBeenCalledWith('Upload Documents to Case');
        });

        // Edge Case: The details page is requested without a caseId
        it('should fall back to the main dashboard if page=details but caseId is missing', () => {
            const e = createEvent({ page: 'details' }); // No caseId
            WebApp.doGet(e);
            // It should not try to render the details page, but the index page instead.
            expect(HtmlService.createTemplateFromFile).toHaveBeenCalledWith('index');
            expect(mockHtmlOutput.setTitle).toHaveBeenCalledWith('Onboarding Dashboard');
        });
    });

    // --- Test Suite for getWebAppUrl ---
    describe('getWebAppUrl', () => {
        it('should return the URL from ScriptApp service', () => {
            const mockUrl = 'https://script.google.com/macros/s/your-id/exec';
            // Configure the stable mock object
            mockService.getUrl.mockReturnValue(mockUrl);
            
            const result = WebApp.getWebAppUrl();
            
            expect(result).toBe(mockUrl);
            expect(ScriptApp.getService).toHaveBeenCalled();
        });
    });

    // --- Test Suite for getUserName ---
    describe('getUserName', () => {
        it('should return the email of the active user', () => {
            const mockEmail = 'test.user@example.com';
            // Configure the stable mock object
            mockUser.getEmail.mockReturnValue(mockEmail);

            const result = WebApp.getUserName();

            expect(result).toBe(mockEmail);
            expect(Session.getActiveUser).toHaveBeenCalled();
        });
    });
});
