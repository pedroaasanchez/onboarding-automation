export default {
    testEnvironment: 'jsdom',
    transform: {
        '^.+\\.jsx?$': 'babel-jest',
    },
    collectCoverage: true,
    coverageDirectory: './docs/coverage',
    collectCoverageFrom: [
        'src/**/*.{js,ts}',
        '!src/**/*.d.ts',
        '!src/backend/Triggers.js',
        '!src/backend/Config.js',
        '!src/backend/index.js',
        '!src/frontend/build.js',
        '!src/frontend/vite.config.js',
        '!src/frontend/js/google-mock.js',
    ],
    coverageReporters: ['html', 'text', 'text-summary'],
};