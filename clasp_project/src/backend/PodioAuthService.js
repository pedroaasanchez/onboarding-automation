/**
 * @fileoverview This file contains the service for authenticating with the Podio API.
 * It handles the OAuth 2.0 flow and uses PropertiesService to store credentials.
 */

import { requireAdmin_ } from './Auth';

// --- Public Functions ---

/**
 * Creates the authorization URL and logs it for the user to copy.
 * This should be run once manually from the Apps Script editor to authorize the script.
 * Admins only.
 */
export function showAuthorizationUrl() {
  requireAdmin_();
  const authUrl = getAuthorizationUrl_();
  console.log('Please visit the following URL to authorize the script:');
  console.log(authUrl);
}

/**
 * A callback function for the OAuth 2.0 flow. This function will be executed
 * when the user authorizes the script. It receives the authorization code
 * and exchanges it for an access token.
 * @param {Object} e The event parameter from the web app trigger.
 * Admins only.
 * @returns {ContentService} A message indicating the result of the authorization.
 */
export function authCallback(e) {
  requireAdmin_();
  const code = e.parameter.code;
  if (code) {
    try {
      exchangeCodeForToken_(code);
      return ContentService.createTextOutput('Authorization successful! You can now close this window.');
    } catch (error) {
      console.error('Error during token exchange:', error);
      return ContentService.createTextOutput('Authorization failed. Please check the logs.');
    }
  } else {
    return ContentService.createTextOutput('Authorization failed. No authorization code was provided.');
  }
}

/**
 * Gets a valid access token for an admin. Server code uses getAccessToken_,
 * which does not check the caller, so that triggers can reach Podio too.
 * @returns {string} The access token.
 */
export function getAccessToken() {
  requireAdmin_();
  return getAccessToken_();
}

/**
 * Gets a valid access token. If the current token is expired, it will be refreshed.
 * @private
 * @returns {string} The access token.
 */
export function getAccessToken_() {
  const properties = PropertiesService.getUserProperties();
  const accessToken = properties.getProperty('podio.accessToken');
  const tokenExpiration = properties.getProperty('podio.tokenExpiration');

  if (!accessToken || !tokenExpiration || new Date().getTime() > Number(tokenExpiration)) {
    console.log('Access token is expired or missing. Refreshing...');
    return refreshAccessToken_();
  }

  console.log('Using existing access token.');
  return accessToken;
}


// --- Private Helper Functions ---

/**
 * Constructs the Podio authorization URL.
 * Replace 'CLIENT_ID' and 'REDIRECT_URI' with the actual
 * Podio client ID and the redirect URI for Apps Script web app.
 * @returns {string} The authorization URL.
 * @private
 */
function getAuthorizationUrl_() {
  const properties = PropertiesService.getUserProperties();
  // --- IMPORTANT ---
  // Store Client ID and Secret in the script properties for security.
  // Can be added by going to "Project Settings" > "Script Properties".
  properties.setProperties({
    'podio.clientId': 'CLIENT_ID',
    'podio.clientSecret': 'CLIENT_SECRET',
  });


  const clientId = properties.getProperty('podio.clientId');
  // --- IMPORTANT ---
  // The redirect URI must match the one configured in Podio developer settings.
  // It will be the URL of the deployed Apps Script web app.
  const redirectUri = ScriptApp.getService().getUrl();

  return `https://podio.com/oauth/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=code`;
}

/**
 * Exchanges the authorization code for an access token and refresh token.
 * @param {string} code The authorization code.
 * @private
 */
function exchangeCodeForToken_(code) {
  const properties = PropertiesService.getUserProperties();
  const clientId = properties.getProperty('podio.clientId');
  const clientSecret = properties.getProperty('podio.clientSecret');
  const redirectUri = ScriptApp.getService().getUrl();

  const url = 'https://api.podio.com/oauth/token';
  const options = {
    method: 'post',
    contentType: 'application/x-www-form-urlencoded',
    payload: {
      grant_type: 'authorization_code',
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      code: code,
    },
  };

  const response = UrlFetchApp.fetch(url, options);
  const result = JSON.parse(response.getContentText());

  storeTokens_(result);
}

/**
 * Refreshes the access token using the refresh token.
 * @returns {string} The new access token.
 * @private
 */
function refreshAccessToken_() {
  const properties = PropertiesService.getUserProperties();
  const clientId = properties.getProperty('podio.clientId');
  const clientSecret = properties.getProperty('podio.clientSecret');
  const refreshToken = properties.getProperty('podio.refreshToken');

  if (!refreshToken) {
    throw new Error('No refresh token found. Please re-authorize the script.');
  }

  const url = 'https://api.podio.com/oauth/token';
  const options = {
    method: 'post',
    contentType: 'application/x-www-form-urlencoded',
    payload: {
      grant_type: 'refresh_token',
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
    },
  };

  const response = UrlFetchApp.fetch(url, options);
  const result = JSON.parse(response.getContentText());

  storeTokens_(result);
  return result.access_token;
}

/**
 * Stores the access token, refresh token, and expiration time in the PropertiesService.
 * @param {Object} tokenData The token data from the Podio API.
 * @private
 */
function storeTokens_(tokenData) {
  const properties = PropertiesService.getUserProperties();
  const expirationTime = new Date().getTime() + (tokenData.expires_in * 1000);

  properties.setProperties({
    'podio.accessToken': tokenData.access_token,
    'podio.refreshToken': tokenData.refresh_token,
    'podio.tokenExpiration': expirationTime.toString(),
  });
  console.log('Tokens stored successfully.');
}
