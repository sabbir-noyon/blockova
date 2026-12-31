const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { chromium, expect } = require( '@playwright/test' );

const baseURL = process.env.BLOCKOVA_E2E_URL;
const executablePath = process.env.BLOCKOVA_E2E_CHROME;
const password = process.env.BLOCKOVA_E2E_ADMIN_PASSWORD;
const [ archive, output ] = process.argv.slice( 2 );
if ( ! /^http:\/\/127\.0\.0\.1:\d+$/.test( baseURL || '' ) || ! executablePath || ! password ||
	! archive || path.basename( archive ) !== 'blockova.zip' || ! output ) {
	throw new Error( 'Run administration upload only through the isolated WordPress runner.' );
}

async function verify() {
	const browser = await chromium.launch( { executablePath } );
	fs.mkdirSync( output, { recursive: true } );
	try {
		const page = await browser.newPage( { baseURL, viewport: { width: 1440, height: 900 } } );
		await page.request.get( '/wp-login.php' );
		const login = await page.request.post( '/wp-login.php', {
			form: { log: 'blockova_test', pwd: password, testcookie: '1' },
			maxRedirects: 0,
		} );
		expect( login.status() ).toBe( 302 );
		await page.goto( '/wp-admin/plugin-install.php' );
		await page.getByText( 'Upload Plugin', { exact: true } ).click();
		await page.locator( 'input[type="file"][name="pluginzip"]' ).setInputFiles( archive );
		await page.getByRole( 'button', { name: 'Install Now', exact: true } ).click();
		await expect( page.getByText( 'Plugin installed successfully.', { exact: true } ) ).toBeVisible();
		await page.screenshot( { path: path.join( output, 'uploaded.png' ) } );
		await page.getByRole( 'link', { name: 'Activate Plugin', exact: true } ).click();
		await expect( page.locator( 'tr.active[data-plugin="blockova/blockova.php"]' ) ).toBeVisible();
		await page.screenshot( { path: path.join( output, 'active-plugin.png' ) } );
		const welcome = await page.goto( '/wp-admin/admin.php?page=blockova' );
		expect( welcome.status() ).toBe( 200 );
		await expect( page.locator( '#blockova-start' ) ).toBeAttached();
		await page.screenshot( { path: path.join( output, 'welcome-after-upload.png' ) } );
		console.log( 'Uploaded the exact ZIP through WordPress administration, activated it, and opened Welcome.' );
	} finally {
		await browser.close();
	}
}

verify().catch( ( error ) => {
	console.error( error );
	process.exitCode = 1;
} );
