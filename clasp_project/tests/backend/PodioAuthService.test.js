/**
 * @file Jest test suite for the PodioAuthService.js file.
 */

// =================================================================
// MOCK SETUP
// =================================================================

// Mock the global Google Apps Script services.

// Mock PropertiesService to simulate a key-value store
let mockUserProperties = {};

const mockUserPropertiesStore = {
    getProperty: jest.fn(key => mockUserProperties[key] || null),
    getProperties: jest.fn(() => mockUserProperties),
    setProperty: jest.fn((key, value) => {
        mockUserProperties[key] = value;
    }),
    setProperties: jest.fn(properties => {
        mockUserProperties = { ...mockUserProperties, ...properties };
    }),
    deleteProperty: jest.fn(key => {
        delete mockUserProperties[key];
    }),
};

let mockScriptProperties = {};
const mockScriptPropertiesStore = {
    getProperty: jest.fn(key => mockScriptProperties[key] || null),
};

global.PropertiesService = {
    getUserProperties: jest.fn(() => mockUserPropertiesStore),
    getScriptProperties: jest.fn(() => mockScriptPropertiesStore),
};

// Mock ScriptApp, including the state token builder used for the OAuth callback
const mockStateTokenBuilder = {
    withMethod: jest.fn(function () { return this; }),
    withTimeout: jest.fn(function () { return this; }),
    createToken: jest.fn(() => 'STATE_TOKEN'),
};
global.ScriptApp = {
    getScriptId: jest.fn(() => 'my-script-id'),
    newStateToken: jest.fn(() => mockStateTokenBuilder),
};

// Mock UrlFetchApp
const mockFetchResponse = {
    getContentText: jest.fn(),
};
global.UrlFetchApp = {
    fetch: jest.fn(() => mockFetchResponse),
};

// Mock ContentService
const mockTextOutput = {
    // Mock for chaining if needed in the future
};
global.ContentService = {
    createTextOutput: jest.fn(() => mockTextOutput),
};

// Mock console
global.console = {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
};

// Mock the Auth module so each test can decide whether the caller is an admin.
jest.mock("../../src/backend/Auth", () => ({
    requireAdmin_: jest.fn(),
}), { virtual: true });
const Auth = require("../../src/backend/Auth");

// Now, require the module-under-test.
const PodioAuth = require("../../src/backend/PodioAuthService");

// =================================================================
// TEST SUITE
// =================================================================

describe('PodioAuthService', () => {

    beforeEach(() => {
        jest.clearAllMocks();
        // Reset the properties store for each test to ensure isolation
        mockUserProperties = {};
        mockScriptProperties = { 'podio.clientId': 'CLIENT_ID', 'podio.clientSecret': 'CLIENT_SECRET' };
        UrlFetchApp.fetch.mockImplementation(() => mockFetchResponse);
    });

    // --- Test Suite for showAuthorizationUrl ---
    describe('showAuthorizationUrl', () => {
        it('should log an authorization URL with a state token routed to authCallback', () => {
            PodioAuth.showAuthorizationUrl();

            expect(mockStateTokenBuilder.withMethod).toHaveBeenCalledWith('authCallback');
            const redirect = encodeURIComponent('https://script.google.com/macros/d/my-script-id/usercallback');
            const expectedUrl = `https://podio.com/oauth/authorize?client_id=CLIENT_ID&redirect_uri=${redirect}&response_type=code&state=STATE_TOKEN`;
            expect(console.log).toHaveBeenCalledWith('Please visit the following URL to authorize the script:');
            expect(console.log).toHaveBeenCalledWith(expectedUrl);
        });

        it('should not overwrite the stored client credentials', () => {
            PodioAuth.showAuthorizationUrl();
            expect(mockUserPropertiesStore.setProperties).not.toHaveBeenCalled();
        });

        it('should throw if the client credentials are not configured', () => {
            mockScriptProperties = {};
            expect(() => PodioAuth.showAuthorizationUrl()).toThrow('Podio client ID/secret missing');
        });
    });

    // --- Test Suite for authCallback ---
    describe('authCallback', () => {
        it('should exchange the code for a token and return a success message', () => {
            // Arrange
            const mockTokenResponse = {
                access_token: 'new_access_token',
                refresh_token: 'new_refresh_token',
                expires_in: 3600, // 1 hour
            };
            mockFetchResponse.getContentText.mockReturnValue(JSON.stringify(mockTokenResponse));
            const event = { parameter: { code: 'auth_code_123' } };

            // Use fake timers to control the expiration calculation
            jest.useFakeTimers().setSystemTime(new Date('2025-01-01T12:00:00.000Z'));

            // Act
            PodioAuth.authCallback(event);

            // Assert
            // 1. Check that it called the Podio token endpoint correctly
            expect(UrlFetchApp.fetch).toHaveBeenCalledWith('https://api.podio.com/oauth/token', expect.objectContaining({
                payload: expect.objectContaining({
                    grant_type: 'authorization_code',
                    code: 'auth_code_123'
                })
            }));

            // 2. Check that the new tokens were stored correctly
            const expectedExpiration = new Date('2025-01-01T13:00:00.000Z').getTime().toString();
            expect(PropertiesService.getUserProperties().setProperties).toHaveBeenCalledWith({
                'podio.accessToken': 'new_access_token',
                'podio.refreshToken': 'new_refresh_token',
                'podio.tokenExpiration': expectedExpiration,
            });

            // 3. Check that it returned a success message
            expect(ContentService.createTextOutput).toHaveBeenCalledWith('Authorization successful! You can now close this window.');

            // Clean up fake timers
            jest.useRealTimers();
        });

        it('should return a failure message if no code is provided', () => {
            const event = { parameter: {} }; // No code
            PodioAuth.authCallback(event);
            expect(UrlFetchApp.fetch).not.toHaveBeenCalled();
            expect(ContentService.createTextOutput).toHaveBeenCalledWith('Authorization failed. No authorization code was provided.');
        });

        it('should return a failure message and log an error if token exchange fails', () => {
            const error = new Error('API Error');
            UrlFetchApp.fetch.mockImplementation(() => { throw error; });
            const event = { parameter: { code: 'auth_code_123' } };

            PodioAuth.authCallback(event);

            expect(console.error).toHaveBeenCalledWith('Error during token exchange:', error);
            expect(ContentService.createTextOutput).toHaveBeenCalledWith('Authorization failed. Please check the logs.');
        });
    });

    // --- Test Suite for getAccessToken ---
    describe('getAccessToken', () => {
        beforeEach(() => {
            // Set up client ID/secret for refresh calls
            mockUserProperties = {
                'podio.clientId': 'CLIENT_ID',
                'podio.clientSecret': 'CLIENT_SECRET',
                'podio.refreshToken': 'valid_refresh_token'
            };
        });

        it('should return an existing, valid access token', () => {
            // Arrange
            const futureExpiration = new Date().getTime() + 100000; // Expires in the future
            mockUserProperties['podio.accessToken'] = 'valid_access_token';
            mockUserProperties['podio.tokenExpiration'] = futureExpiration.toString();

            // Act
            const token = PodioAuth.getAccessToken();

            // Assert
            expect(token).toBe('valid_access_token');
            expect(console.log).toHaveBeenCalledWith('Using existing access token.');
            expect(UrlFetchApp.fetch).not.toHaveBeenCalled();
        });

        it('should refresh the token if it is expired', () => {
            // Arrange
            const pastExpiration = new Date().getTime() - 100000; // Expired in the past
            mockUserProperties['podio.accessToken'] = 'expired_token';
            mockUserProperties['podio.tokenExpiration'] = pastExpiration.toString();

            const refreshedTokenResponse = { access_token: 'refreshed_token', refresh_token: 'new_refresh_token', expires_in: 3600 };
            mockFetchResponse.getContentText.mockReturnValue(JSON.stringify(refreshedTokenResponse));

            // Act
            const token = PodioAuth.getAccessToken();

            // Assert
            expect(console.log).toHaveBeenCalledWith('Access token is expired or missing. Refreshing...');
            expect(UrlFetchApp.fetch).toHaveBeenCalledWith('https://api.podio.com/oauth/token', expect.objectContaining({
                payload: expect.objectContaining({ grant_type: 'refresh_token' })
            }));
            expect(token).toBe('refreshed_token');
            expect(PropertiesService.getUserProperties().setProperties).toHaveBeenCalled();
        });

        it('should refresh the token if it is missing', () => {
            // Arrange: No accessToken in properties
            const refreshedTokenResponse = { access_token: 'refreshed_token', refresh_token: 'new_refresh_token', expires_in: 3600 };
            mockFetchResponse.getContentText.mockReturnValue(JSON.stringify(refreshedTokenResponse));

            // Act
            const token = PodioAuth.getAccessToken();

            // Assert
            expect(console.log).toHaveBeenCalledWith('Access token is expired or missing. Refreshing...');
            expect(UrlFetchApp.fetch).toHaveBeenCalled();
            expect(token).toBe('refreshed_token');
        });

        it('should throw an error if refresh is needed but no refresh token is found', () => {
            // Arrange: No refresh token in properties
            delete mockUserProperties['podio.refreshToken'];

            // Act & Assert
            expect(() => PodioAuth.getAccessToken()).toThrow('No refresh token found. Please re-authorize the script.');
        });
    });

    // --- Test Suite for authorization ---
    describe('authorization', () => {
        const denyAccess = () => {
            Auth.requireAdmin_.mockImplementation(() => {
                throw new Error('Access denied: you are not authorized to perform this action.');
            });
        };

        afterEach(() => {
            Auth.requireAdmin_.mockReset();
        });

        it.each([
            ['showAuthorizationUrl', () => PodioAuth.showAuthorizationUrl()],
            ['authCallback', () => PodioAuth.authCallback({ parameter: { code: 'abc' } })],
            ['getAccessToken', () => PodioAuth.getAccessToken()],
        ])('%s should reject callers who are not admins', (_name, call) => {
            denyAccess();

            expect(call).toThrow('Access denied');
            expect(UrlFetchApp.fetch).not.toHaveBeenCalled();
            expect(PropertiesService.getUserProperties().setProperties).not.toHaveBeenCalled();
        });

        it('getAccessToken_ should not check the caller, so triggers can reach Podio', () => {
            denyAccess();
            mockUserProperties = {
                'podio.accessToken': 'valid-token',
                'podio.tokenExpiration': (Date.now() + 3600 * 1000).toString(),
            };

            expect(PodioAuth.getAccessToken_()).toBe('valid-token');
            expect(Auth.requireAdmin_).not.toHaveBeenCalled();
        });
    });
});
