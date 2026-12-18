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
 * A callback function for the OAuth 2.0 flow. Podio redirects to the
 * script's /usercallback URL; Apps Script validates the state token created
 * in getAuthorizationUrl_ and only then calls this function, which exchanges
 * the authorization code for an access token.
 * @param {Object} e The callback request, with the code in e.parameter.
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
 * Reads the Podio client credentials from the Script Properties.
 * Set `podio.clientId` and `podio.clientSecret` under
 * Project Settings > Script Properties before authorizing.
 * @returns {{clientId: string, clientSecret: string}}
 * @private
 */
function getClientCredentials_() {
  const properties = PropertiesService.getScriptProperties();
  const clientId = properties.getProperty('podio.clientId');
  const clientSecret = properties.getProperty('podio.clientSecret');
  if (!clientId || !clientSecret) {
    throw new Error('Podio client ID/secret missing. Set podio.clientId and podio.clientSecret in the Script Properties.');
  }
  return { clientId, clientSecret };
}

/**
 * The OAuth redirect URI. Apps Script routes requests to this URL to the
 * function named in the state token, so it must be registered in the
 * Podio app settings as the redirect URI.
 * @returns {string}
 * @private
 */
function getRedirectUri_() {
  return `https://script.google.com/macros/d/${ScriptApp.getScriptId()}/usercallback`;
}

/**
 * Constructs the Podio authorization URL. The state parameter is an Apps
 * Script state token: Apps Script checks it on the way back (CSRF
 * protection) and routes the callback to authCallback.
 * @returns {string} The authorization URL.
 * @private
 */
function getAuthorizationUrl_() {
  const { clientId } = getClientCredentials_();
  const state = ScriptApp.newStateToken()
    .withMethod('authCallback')
    .withTimeout(600)
    .createToken();

  return 'https://podio.com/oauth/authorize'
    + `?client_id=${encodeURIComponent(clientId)}`
    + `&redirect_uri=${encodeURIComponent(getRedirectUri_())}`
    + '&response_type=code'
    + `&state=${encodeURIComponent(state)}`;
}

/**
 * Exchanges the authorization code for an access token and refresh token.
 * @param {string} code The authorization code.
 * @private
 */
function exchangeCodeForToken_(code) {
  const { clientId, clientSecret } = getClientCredentials_();
  const redirectUri = getRedirectUri_();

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
  const { clientId, clientSecret } = getClientCredentials_();
  const refreshToken = PropertiesService.getUserProperties().getProperty('podio.refreshToken');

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
