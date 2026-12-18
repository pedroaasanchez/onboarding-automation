/**
 * @file Jest test suite for the shared authorization helpers in Auth.js.
 */

jest.mock("../../src/backend/Config", () => ({
    Config: {
        IS_DEVELOPMENT_MODE: false,
        AUTHORIZED_USERS: "onboarding-admins@beispiel-ngo.org",
    }
}), { virtual: true });

const mockUser = { getEmail: jest.fn() };
global.Session = { getActiveUser: jest.fn(() => mockUser) };

const mockGroup = { hasUser: jest.fn() };
global.GroupsApp = { getGroupByEmail: jest.fn(() => mockGroup) };

global.ScriptApp = { getProjectTriggers: jest.fn(() => []) };

global.console = { log: jest.fn(), error: jest.fn(), warn: jest.fn() };

const { Config } = require("../../src/backend/Config");
const Auth = require("../../src/backend/Auth");

const trigger = (id) => ({ getUniqueId: () => id });

describe('Auth', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        Config.IS_DEVELOPMENT_MODE = false;
        Config.AUTHORIZED_USERS = "onboarding-admins@beispiel-ngo.org";
        mockUser.getEmail.mockReturnValue('admin@beispiel-ngo.org');
        mockGroup.hasUser.mockReturnValue(true);
        GroupsApp.getGroupByEmail.mockImplementation(() => mockGroup);
        ScriptApp.getProjectTriggers.mockReturnValue([]);
    });

    describe('isUserAuthorized_', () => {
        it('should accept a member of the admin group', () => {
            expect(Auth.isUserAuthorized_()).toBe(true);
            expect(GroupsApp.getGroupByEmail).toHaveBeenCalledWith('onboarding-admins@beispiel-ngo.org');
        });

        it('should reject a user outside the admin group', () => {
            mockGroup.hasUser.mockReturnValue(false);
            expect(Auth.isUserAuthorized_()).toBe(false);
        });

        it('should reject a caller with no email', () => {
            mockUser.getEmail.mockReturnValue('');
            expect(Auth.isUserAuthorized_()).toBe(false);
            expect(GroupsApp.getGroupByEmail).not.toHaveBeenCalled();
        });

        it('should reject the caller if the group lookup fails', () => {
            GroupsApp.getGroupByEmail.mockImplementation(() => { throw new Error('Group not found'); });
            expect(Auth.isUserAuthorized_()).toBe(false);
        });

        it('should use the list of users in development mode', () => {
            Config.IS_DEVELOPMENT_MODE = true;
            Config.AUTHORIZED_USERS = ['dev@example.com'];
            mockUser.getEmail.mockReturnValue('dev@example.com');
            expect(Auth.isUserAuthorized_()).toBe(true);
            mockUser.getEmail.mockReturnValue('other@example.com');
            expect(Auth.isUserAuthorized_()).toBe(false);
        });
    });

    describe('requireAdmin_', () => {
        it('should pass for an admin', () => {
            expect(() => Auth.requireAdmin_()).not.toThrow();
        });

        it('should throw for anyone else', () => {
            mockGroup.hasUser.mockReturnValue(false);
            expect(() => Auth.requireAdmin_()).toThrow(Auth.ACCESS_DENIED_MESSAGE);
        });
    });

    describe('requireSignedInUser_', () => {
        it('should return the email in lower case', () => {
            mockUser.getEmail.mockReturnValue(' Intern@Example.com ');
            expect(Auth.requireSignedInUser_()).toBe('intern@example.com');
        });

        it('should throw when nobody is signed in', () => {
            mockUser.getEmail.mockReturnValue('');
            expect(() => Auth.requireSignedInUser_()).toThrow(Auth.ACCESS_DENIED_MESSAGE);
        });
    });

    describe('isCaseOwner_', () => {
        const caseRecord = { private_email: 'Jane@Gmail.com', organization_email: 'jane.doe@example.org' };

        it('should match the private email, ignoring case', () => {
            mockUser.getEmail.mockReturnValue('jane@gmail.com');
            expect(Auth.isCaseOwner_(caseRecord)).toBe(true);
        });

        it('should match the organization email', () => {
            mockUser.getEmail.mockReturnValue('jane.doe@example.org');
            expect(Auth.isCaseOwner_(caseRecord)).toBe(true);
        });

        it('should reject anyone else', () => {
            mockUser.getEmail.mockReturnValue('someone@example.org');
            expect(Auth.isCaseOwner_(caseRecord)).toBe(false);
        });

        it('should reject when there is no case or no signed-in user', () => {
            expect(Auth.isCaseOwner_(null)).toBe(false);
            mockUser.getEmail.mockReturnValue('');
            expect(Auth.isCaseOwner_({ private_email: '', organization_email: '' })).toBe(false);
        });
    });

    describe('isProjectTriggerEvent_', () => {
        it('should accept an event that carries the ID of a project trigger', () => {
            ScriptApp.getProjectTriggers.mockReturnValue([trigger('111'), trigger('222')]);
            expect(Auth.isProjectTriggerEvent_({ triggerUid: '222' })).toBe(true);
        });

        it('should reject an event with an unknown trigger ID', () => {
            ScriptApp.getProjectTriggers.mockReturnValue([trigger('111')]);
            expect(Auth.isProjectTriggerEvent_({ triggerUid: '999' })).toBe(false);
        });

        it('should reject a missing event or a missing trigger ID', () => {
            expect(Auth.isProjectTriggerEvent_(undefined)).toBe(false);
            expect(Auth.isProjectTriggerEvent_({ namedValues: {} })).toBe(false);
            expect(ScriptApp.getProjectTriggers).not.toHaveBeenCalled();
        });

        it('should reject the event if the triggers cannot be listed', () => {
            ScriptApp.getProjectTriggers.mockImplementation(() => { throw new Error('No permission'); });
            expect(Auth.isProjectTriggerEvent_({ triggerUid: '111' })).toBe(false);
        });
    });

    describe('requireTriggerOrAdmin_', () => {
        it('should pass for a project trigger, even with no signed-in user', () => {
            mockUser.getEmail.mockReturnValue('');
            ScriptApp.getProjectTriggers.mockReturnValue([trigger('111')]);
            expect(() => Auth.requireTriggerOrAdmin_({ triggerUid: '111' })).not.toThrow();
        });

        it('should pass for an admin without a trigger event', () => {
            expect(() => Auth.requireTriggerOrAdmin_(undefined)).not.toThrow();
        });

        it('should throw for a forged event from someone who is not an admin', () => {
            mockGroup.hasUser.mockReturnValue(false);
            ScriptApp.getProjectTriggers.mockReturnValue([trigger('111')]);
            expect(() => Auth.requireTriggerOrAdmin_({ triggerUid: 'guess', namedValues: {} }))
                .toThrow(Auth.ACCESS_DENIED_MESSAGE);
        });
    });
});
