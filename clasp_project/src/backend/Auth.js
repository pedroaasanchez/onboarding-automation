/**
 * @file Authorization helpers shared by every server function that the
 * frontend can reach through `google.script.run`.
 *
 * In Apps Script, every global function whose name does not end in an
 * underscore can be called from the client, not only the ones the HTML pages
 * use. The bundle publishes every export as a global, so each exported
 * function without a trailing underscore must check its caller itself.
 */

import { Config } from './Config';

/** Message thrown to clients that fail an authorization check. */
export const ACCESS_DENIED_MESSAGE = 'Access denied: you are not authorized to perform this action.';

/**
 * Returns the email of the active user, normalized to lower case.
 * @private
 * @returns {string} The email, or an empty string if it is unknown.
 */
export function getActiveUserEmail_() {
  const email = Session.getActiveUser().getEmail();
  return email ? String(email).trim().toLowerCase() : '';
}

/**
 * Checks if the active user is authorized based on the central config.
 * @private
 * @returns {boolean} True if the user is an admin, false otherwise.
 */
export function isUserAuthorized_() {
  const userEmail = Session.getActiveUser().getEmail();
  if (!userEmail) {
    return false;
  }

  if (Config.IS_DEVELOPMENT_MODE) {
    console.log(`DEV MODE: Checking authorization for ${userEmail}`);
    return Config.AUTHORIZED_USERS.includes(userEmail);
  } else {
    try {
      // In production, Config.AUTHORIZED_USERS is the admin group email string.
      const group = GroupsApp.getGroupByEmail(Config.AUTHORIZED_USERS);
      return group.hasUser(userEmail);
    } catch (e) {
      console.error(`Authorization check failed for group "${Config.AUTHORIZED_USERS}". Error: ${e.message}`);
      return false;
    }
  }
}

/**
 * Throws unless the active user is an admin.
 * @private
 * @throws {Error} If the active user is not an admin.
 */
export function requireAdmin_() {
  if (!isUserAuthorized_()) {
    throw new Error(ACCESS_DENIED_MESSAGE);
  }
}

/**
 * Throws unless a user is signed in.
 * @private
 * @returns {string} The signed-in user's email, in lower case.
 * @throws {Error} If no user is signed in.
 */
export function requireSignedInUser_() {
  const email = getActiveUserEmail_();
  if (!email) {
    throw new Error(ACCESS_DENIED_MESSAGE);
  }
  return email;
}

/**
 * Checks if the active user is the intern of a case, matched by the
 * private or organization email stored on the case.
 * @private
 * @param {Object|null} caseRecord The case row.
 * @returns {boolean} True if the active user owns the case.
 */
export function isCaseOwner_(caseRecord) {
  const email = getActiveUserEmail_();
  if (!email || !caseRecord) return false;
  return [caseRecord.private_email, caseRecord.organization_email]
    .filter(Boolean)
    .some(caseEmail => String(caseEmail).trim().toLowerCase() === email);
}

/**
 * Checks if an event object comes from one of this project's installable
 * triggers. The client cannot know a trigger's unique ID, so a forged event
 * sent through `google.script.run` fails this check.
 * @private
 * @param {Object} e The event object passed to the handler.
 * @returns {boolean} True if the event carries the ID of a project trigger.
 */
export function isProjectTriggerEvent_(e) {
  if (!e || e.triggerUid === undefined || e.triggerUid === null || e.triggerUid === '') {
    return false;
  }
  try {
    const uid = String(e.triggerUid);
    return ScriptApp.getProjectTriggers().some(trigger => String(trigger.getUniqueId()) === uid);
  } catch (err) {
    console.error(`Could not verify trigger event: ${err.message}`);
    return false;
  }
}

/**
 * Throws unless the call comes from a project trigger or from an admin.
 * @private
 * @param {Object} e The event object passed to the handler.
 * @throws {Error} If neither check passes.
 */
export function requireTriggerOrAdmin_(e) {
  if (!isProjectTriggerEvent_(e) && !isUserAuthorized_()) {
    throw new Error(ACCESS_DENIED_MESSAGE);
  }
}
