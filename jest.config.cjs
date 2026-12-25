module.exports = {
	preset: '@wordpress/jest-preset-default',
	testEnvironment: 'node',
	testMatch: [ '<rootDir>/src/**/*.test.ts' ],
	transform: { '^.+\\.tsx?$': '<rootDir>/scripts/jest-transform.cjs' },
};
