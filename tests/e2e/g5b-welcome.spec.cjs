const { test, expect } = require( '@playwright/test' );

const welcomeUrl = '/wp-admin/admin.php?page=blockova';
const welcomeRoot = '#blockova-welcome';
const welcomeStylesheet = 'link#blockova-welcome-css';

async function login( page, username, password ) {
	expect( Boolean( password ), 'The isolated user fixture needs a password in the runner environment.' ).toBe( true );
	await page.request.get( '/wp-login.php' );
	const loginResponse = await page.request.post( '/wp-login.php', {
		form: { log: username, pwd: password, testcookie: '1' },
		maxRedirects: 0,
	} );
	expect( loginResponse.status() ).toBe( 302 );
}

test( 'navigates the native Welcome page and keeps its assets scoped', async ( { page }, testInfo ) => {
	await login( page, 'blockova_test', process.env.BLOCKOVA_E2E_ADMIN_PASSWORD );
	await page.goto( '/wp-admin/' );
	await expect( page.locator( welcomeStylesheet ) ).toHaveCount( 0 );

	const menu = page.locator( '#adminmenu' ).getByRole( 'link', { name: 'Blockova', exact: true } );
	const styleResponse = page.waitForResponse( ( response ) => new URL( response.url() ).pathname.endsWith( '/assets/admin/welcome.css' ) );
	await menu.click();
	await expect( page ).toHaveURL( /\/wp-admin\/admin\.php\?page=blockova$/ );
	expect( ( await styleResponse ).ok() ).toBe( true );

	const screen = page.locator( welcomeRoot );
	await expect( page.locator( welcomeStylesheet ) ).toHaveCount( 1 );
	await expect( screen.getByRole( 'heading', { level: 1 } ) ).toHaveText( 'Build a clearer path through your content.' );
	const wordmark = screen.getByRole( 'img', { name: 'Blockova' } );
	await expect.poll( () => wordmark.evaluate( ( image ) => image.naturalWidth ) ).toBeGreaterThan( 0 );
	await expect( menu.locator( '.wp-menu-image' ) ).toHaveAttribute( 'style', /url\(.+svg\+xml;base64/ );
	// Core can animate admin navigation. Resizing the capture mid-transition clips the snapshot.
	await page.waitForFunction( () => ! CSS.supports( 'selector(:active-view-transition)' ) ||
		! document.documentElement.matches( ':active-view-transition' ) );
	await page.screenshot( { path: testInfo.outputPath( 'welcome-desktop-viewport.png' ), animations: 'disabled' } );
	await page.screenshot( { path: testInfo.outputPath( 'welcome-desktop.png' ), fullPage: true, animations: 'disabled' } );
	await page.emulateMedia( { colorScheme: 'dark' } );
	await page.screenshot( { path: testInfo.outputPath( 'welcome-dark.png' ), fullPage: true } );
	await page.emulateMedia( { colorScheme: 'light' } );

	const navigation = screen.getByRole( 'navigation', { name: 'Blockova documentation' } );
	await navigation.getByRole( 'link', { name: 'Block library' } ).click();
	await expect( page ).toHaveURL( /#blockova-blocks$/ );
	await expect( page.locator( '#blockova-blocks' ) ).toBeFocused();
	await expect( screen.getByRole( 'heading', { level: 4 } ) ).toHaveCount( 5 );
	for ( const heading of [ 'Discover', 'Compose', 'Curate' ] ) {
		await expect( screen.getByRole( 'heading', { name: heading, exact: true } ) ).toBeVisible();
	}
	await navigation.getByRole( 'link', { name: 'Getting started' } ).click();
	await expect( page ).toHaveURL( /#blockova-start$/ );
	await expect( page.locator( '#blockova-start' ) ).toBeFocused();
	await navigation.getByRole( 'link', { name: 'Publishing guidance' } ).click();
	await expect( page ).toHaveURL( /#blockova-publishing$/ );
	await expect( screen.getByRole( 'heading', { name: 'Resource Library fallback' } ) ).toBeVisible();
	await expect( screen.getByText( /registers seven types/ ) ).toBeVisible();
	await screen.getByRole( 'link', { name: 'Back to top' } ).click();
	await expect( page ).toHaveURL( /#blockova-welcome$/ );

	await expect( screen.getByRole( 'link', { name: 'Create a post' } ) ).toHaveAttribute( 'href', /\/wp-admin\/post-new\.php$/ );
	await screen.getByRole( 'link', { name: 'Create a page' } ).click();
	await expect( page ).toHaveURL( /\/wp-admin\/post-new\.php\?post_type=page$/ );
	await page.waitForFunction( () => window.wp?.data?.select( 'core/editor' )?.getCurrentPostType() === 'page' );
	await expect( page.locator( welcomeStylesheet ) ).toHaveCount( 0 );
} );

test( 'keeps the guide readable and keyboard navigable at a narrow viewport', async ( { page }, testInfo ) => {
	await page.setViewportSize( { width: 390, height: 844 } );
	await login( page, 'blockova_test', process.env.BLOCKOVA_E2E_ADMIN_PASSWORD );
	await page.goto( welcomeUrl );
	const screen = page.locator( welcomeRoot );
	await expect( screen ).toBeVisible();
	await page.screenshot( { path: testInfo.outputPath( 'welcome-narrow.png' ), fullPage: true } );
	expect( await screen.evaluate( ( root ) => root.scrollWidth <= root.clientWidth + 1 ) ).toBe( true );
	const firstLink = screen.getByRole( 'link', { name: 'Block library', exact: true } );
	await firstLink.focus();
	await expect( firstLink ).toBeFocused();
	expect( await firstLink.evaluate( ( link ) => window.getComputedStyle( link ).outlineWidth ) ).toBe( '3px' );
	await page.keyboard.press( 'Enter' );
	await expect( page.locator( '#blockova-blocks' ) ).toBeFocused();

	await page.addScriptTag( { path: require.resolve( 'axe-core/axe.min.js' ) } );
	const violations = await page.evaluate( async ( selector ) => {
		const { violations: results } = await window.axe.run( selector, {
			runOnly: { type: 'tag', values: [ 'wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa' ] },
		} );
		return results.map( ( { id, nodes } ) => ( { id, targets: nodes.map( ( node ) => node.target ) } ) );
	}, welcomeRoot );
	expect( violations ).toEqual( [] );
} );

test( 'anonymous direct access redirects to WordPress login', async ( { page } ) => {
	await page.goto( welcomeUrl );
	await expect( page ).toHaveURL( /\/wp-login\.php\?/ );
	await expect( page.locator( welcomeRoot ) ).toHaveCount( 0 );
} );

test( 'a contributor can read documentation with editor links limited by capability', async ( { page } ) => {
	test.skip( ! process.env.BLOCKOVA_E2E_ROLE_PASSWORD, 'The runner did not provision the isolated role fixtures.' );
	await login( page, 'blockova_contributor', process.env.BLOCKOVA_E2E_ROLE_PASSWORD );
	const response = await page.goto( welcomeUrl );
	expect( response.status() ).toBe( 200 );
	const screen = page.locator( welcomeRoot );
	await expect( page.locator( '#adminmenu' ).getByRole( 'link', { name: 'Blockova', exact: true } ) ).toBeVisible();
	await expect( screen.getByRole( 'link', { name: 'Create a post' } ) ).toBeVisible();
	await expect( screen.getByRole( 'link', { name: 'Create a page' } ) ).toHaveCount( 0 );
} );

test( 'a subscriber has no Blockova menu and cannot open the direct URL', async ( { page } ) => {
	test.skip( ! process.env.BLOCKOVA_E2E_ROLE_PASSWORD, 'The runner did not provision the isolated role fixtures.' );
	await login( page, 'blockova_subscriber', process.env.BLOCKOVA_E2E_ROLE_PASSWORD );
	await page.goto( '/wp-admin/' );
	await expect( page.locator( '#adminmenu' ).getByRole( 'link', { name: 'Blockova', exact: true } ) ).toHaveCount( 0 );
	const response = await page.goto( welcomeUrl );
	// Core may withhold an unregistered screen with either a denial or a not-found response.
	expect( [ 403, 404 ] ).toContain( response.status() );
	await expect( page.locator( welcomeRoot ) ).toHaveCount( 0 );
	await expect( page.locator( welcomeStylesheet ) ).toHaveCount( 0 );
} );
