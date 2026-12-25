const { defineConfig } = require( '@playwright/test' );

const baseURL = process.env.BLOCKOVA_E2E_URL;
const outputDir = process.env.BLOCKOVA_E2E_OUTPUT;
const executablePath = process.env.BLOCKOVA_E2E_CHROME;

if ( ! /^http:\/\/127\.0\.0\.1:\d+$/.test( baseURL || '' ) || ! outputDir || ! executablePath ) {
	throw new Error(
		'Run the browser tests with the isolated WordPress verification runner.'
	);
}

module.exports = defineConfig( {
	testDir: './tests/e2e',
	outputDir,
	workers: 1,
	timeout: 180_000,
	expect: { timeout: 20_000 },
	reporter: 'list',
	use: {
		baseURL,
		browserName: 'chromium',
		launchOptions: { executablePath },
		viewport: { width: 1440, height: 900 },
		actionTimeout: 15_000,
		navigationTimeout: 30_000,
		screenshot: 'only-on-failure',
		trace: 'off',
	},
} );
