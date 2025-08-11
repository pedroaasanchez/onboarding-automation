/**
 * @file This file contains all global configuration settings for the application.
 * It serves as the single source of truth for environment-specific variables.
 */

// Import the PropertiesService. In the live GAS environment, this is globally available.
const SCRIPT_PROPERTIES = PropertiesService.getScriptProperties();

// --- Environment Switch ---
// Set to 'true' for development/testing to use test emails and bypass group checks.
// Set to 'false' for production to use real Google Group emails.
const IS_DEVELOPMENT_MODE = SCRIPT_PROPERTIES.getProperty('DEVELOPMENT_MODE') === 'true';

// --- User & Group Configuration ---
const PRODUCTION_GROUPS = {
    ADMINS: 'onboarding-admins@beispiel-ngo.org',
    PAYROLL: 'payroll-team@beispiel-ngo.org',
    IT_ADMIN: 'it-support@beispiel-ngo.org',
    BERLIN_ADMIN: 'berlin-admin@beispiel-ngo.org',
    GREECE_ADMIN: 'greece-admin@beispiel-ngo.org',
    getSupervisorGroup: (office) => `supervisors-${office.toLowerCase()}@beispiel-ngo.org`,
};

const TEST_USER_EMAIL = SCRIPT_PROPERTIES.getProperty('ADMIN_EMAIL');

const DEVELOPMENT_GROUPS = {
    ADMINS: TEST_USER_EMAIL,
    PAYROLL: TEST_USER_EMAIL,
    IT_ADMIN: TEST_USER_EMAIL,
    BERLIN_ADMIN: TEST_USER_EMAIL,
    GREECE_ADMIN: TEST_USER_EMAIL,
    getSupervisorGroup: () => TEST_USER_EMAIL,
};

// --- Exported Configuration Object ---
// The rest of the application will import and use this object.
export const Config = {
    IS_DEVELOPMENT_MODE: IS_DEVELOPMENT_MODE,
    
    // Selects the correct set of users/groups based on the mode.
    AUTHORIZED_USERS: IS_DEVELOPMENT_MODE ? [TEST_USER_EMAIL] : PRODUCTION_GROUPS.ADMINS,
    
    // Selects the correct email map based on the mode.
    GROUP_EMAILS: IS_DEVELOPMENT_MODE ? DEVELOPMENT_GROUPS : PRODUCTION_GROUPS,
};
