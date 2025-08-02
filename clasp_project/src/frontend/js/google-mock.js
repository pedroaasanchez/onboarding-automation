// This object simulates the `google.script.run` object for local development.

const mockCases = [
  { id: 'C-123', full_name: 'Jane Doe (Mock)', office: 'Athens', supervisor: 'Anna K.', status: 'Aktiv' },
  { id: 'C-456', full_name: 'John Smith (Mock)', office: 'Berlin', supervisor: 'Max M.', status: 'In Vorbereitung' },
];

const mockApi = {
  withSuccessHandler(callback) {
    callback(this.dataToReturn);
    return this;
  },
  withFailureHandler() {
    return this;
  },
  
  // Mock your server functions
  getOnboardings() {
    this.dataToReturn = mockCases;
  },
  getUserName() {
    this.dataToReturn = 'local.dev.user@example.com';
  },
  getWebAppUrl() {
    this.dataToReturn = '#';
  },
};

export const google = {
  script: {
    run: mockApi
  },
};