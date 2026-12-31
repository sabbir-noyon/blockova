const { test, expect } = require( '@playwright/test' );

const welcomeUrl = '/wp-admin/admin.php?page=blockova';
const welcomeRoot = '#blockova-welcome';
const welcomeStylesheet = 'link#blockova-welcome-css';
const welcomeScript = 'script#blockova-welcome-js';

async function login( page, username, password ) {
	expect( Boolean( password ), 'The isolated user fixture needs a password in the runner environment.' ).toBe( true );
	await page.request.get( '/wp-login.php' );
	const loginResponse = await page.request.post( '/wp-login.php', {
		form: { log: username, pwd: password, testcookie: '1' },
		maxRedirects: 0,
	} );
	expect( loginResponse.status() ).toBe( 302 );
}

async function expectDestination( page, fragment, headingName ) {
	await expect.poll( () => new URL( page.url() ).hash ).toBe( fragment );
	const heading = page.locator( welcomeRoot ).getByRole( 'heading', { name: headingName, exact: true } );
	await expect( heading ).toBeFocused();
	await expect( heading ).toBeInViewport( { ratio: 0.98 } );
	await expect.poll( () => heading.evaluate( ( element ) => {
		const { top, bottom } = element.getBoundingClientRect();
		const toolbarBottom = document.querySelector( '#wpadminbar' )?.getBoundingClientRect().bottom ?? 0;
		return top >= Math.max( 0, toolbarBottom ) && bottom <= window.innerHeight;
	} ) ).toBe( true );
}

test( 'navigates the native Welcome page and keeps its assets scoped', async ( { page }, testInfo ) => {
	await login( page, 'blockova_test', process.env.BLOCKOVA_E2E_ADMIN_PASSWORD );
	await page.goto( '/wp-admin/' );
	await expect( page.locator( welcomeStylesheet ) ).toHaveCount( 0 );
	await expect( page.locator( welcomeScript ) ).toHaveCount( 0 );

	const menu = page.locator( '#adminmenu' ).getByRole( 'link', { name: 'Blockova', exact: true } );
	const styleResponse = page.waitForResponse( ( response ) => new URL( response.url() ).pathname.endsWith( '/assets/admin/welcome.css' ) );
	await menu.click();
	await expect( page ).toHaveURL( /\/wp-admin\/admin\.php\?page=blockova$/ );
	expect( ( await styleResponse ).ok() ).toBe( true );

	const screen = page.locator( welcomeRoot );
	await expect( page.locator( welcomeStylesheet ) ).toHaveCount( 1 );
	await expect( page.locator( welcomeScript ) ).toHaveCount( 1 );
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

	await expect( screen.getByRole( 'heading', { level: 4 } ) ).toHaveCount( 5 );
	for ( const heading of [ 'Discover', 'Compose', 'Curate' ] ) {
		await expect( screen.getByRole( 'heading', { name: heading, exact: true } ) ).toBeVisible();
	}
	await expect( screen.getByRole( 'heading', { name: 'Resource Library fallback' } ) ).toBeVisible();
	await expect( screen.getByText( /registers seven types/ ) ).toBeVisible();

	await screen.getByRole( 'link', { name: 'Create a post' } ).click();
	await expect( page ).toHaveURL( /\/wp-admin\/post-new\.php$/ );
	await page.waitForFunction( () => window.wp?.data?.select( 'core/editor' )?.getCurrentPostType() === 'post' );
	await expect( page.locator( welcomeStylesheet ) ).toHaveCount( 0 );
	await expect( page.locator( welcomeScript ) ).toHaveCount( 0 );

	await page.goto( welcomeUrl );
	await screen.getByRole( 'link', { name: 'Create a page' } ).click();
	await expect( page ).toHaveURL( /\/wp-admin\/post-new\.php\?post_type=page$/ );
	await page.waitForFunction( () => window.wp?.data?.select( 'core/editor' )?.getCurrentPostType() === 'page' );
	await expect( page.locator( welcomeStylesheet ) ).toHaveCount( 0 );
	await expect( page.locator( welcomeScript ) ).toHaveCount( 0 );
} );

for ( const viewport of [ { width: 1440, height: 900 }, { width: 768, height: 900 }, { width: 390, height: 844 } ] ) {
	test( `reaches Welcome destinations and restores history at ${ viewport.width }px`, async ( { page }, testInfo ) => {
		await page.setViewportSize( viewport );
		await page.emulateMedia( { reducedMotion: 'reduce' } );
		await login( page, 'blockova_test', process.env.BLOCKOVA_E2E_ADMIN_PASSWORD );
		await page.goto( welcomeUrl );
		const screen = page.locator( welcomeRoot );
		const navigation = screen.getByRole( 'navigation', { name: 'Blockova documentation' } );
		await page.screenshot( { path: testInfo.outputPath( 'welcome-initial.png' ), fullPage: true, animations: 'disabled' } );

		const explore = screen.getByRole( 'link', { name: 'Explore the blocks' } );
		await explore.scrollIntoViewIfNeeded();
		const beforeExplore = await page.evaluate( () => window.scrollY );
		await explore.click();
		await expectDestination( page, '#blockova-blocks', 'Three editorial jobs' );
		expect( await page.evaluate( () => window.scrollY ) ).toBeGreaterThan( beforeExplore + 80 );
		await page.screenshot( { path: testInfo.outputPath( 'welcome-explore.png' ), animations: 'disabled' } );

		const historyLength = await page.evaluate( () => window.history.length );
		const libraryLink = navigation.getByRole( 'link', { name: 'Block library' } );
		await libraryLink.click();
		await expectDestination( page, '#blockova-blocks', 'Three editorial jobs' );
		expect( await page.evaluate( () => window.history.length ) ).toBe( historyLength );
		await page.screenshot( { path: testInfo.outputPath( 'welcome-library.png' ), animations: 'disabled' } );

		const startLink = navigation.getByRole( 'link', { name: 'Getting started' } );
		await startLink.focus();
		await page.keyboard.press( 'Enter' );
		await expectDestination( page, '#blockova-start', 'Your first editorial page' );
		await page.screenshot( { path: testInfo.outputPath( 'welcome-start-keyboard.png' ), animations: 'disabled' } );

		await navigation.getByRole( 'link', { name: 'Publishing guidance' } ).click();
		await expectDestination( page, '#blockova-publishing', 'Build for readers and editors' );
		await page.screenshot( { path: testInfo.outputPath( 'welcome-publishing.png' ), animations: 'disabled' } );

		await page.goBack();
		await expectDestination( page, '#blockova-start', 'Your first editorial page' );
		await page.goForward();
		await expectDestination( page, '#blockova-publishing', 'Build for readers and editors' );

		await screen.getByRole( 'link', { name: 'Back to top' } ).click();
		await expectDestination( page, '#blockova-welcome', 'Build a clearer path through your content.' );
		await expect( screen.getByRole( 'img', { name: 'Blockova' } ) ).toBeInViewport( { ratio: 1 } );

		await page.goto( `${ welcomeUrl }#blockova-start` );
		await expectDestination( page, '#blockova-start', 'Your first editorial page' );
		await page.reload();
		await expectDestination( page, '#blockova-start', 'Your first editorial page' );
	} );
}

test( 'places the native password notice above the Welcome canvas', async ( { page }, testInfo ) => {
	test.skip( process.env.BLOCKOVA_E2E_WELCOME_NOTICE !== '1', 'The runner did not enable the disposable user’s native password notice.' );
	await page.emulateMedia( { reducedMotion: 'reduce' } );
	await login( page, 'blockova_test', process.env.BLOCKOVA_E2E_ADMIN_PASSWORD );
	await page.goto( welcomeUrl );

	const notice = page.locator( '.wp-header-end ~ .default-password-nag' );
	await expect( notice ).toBeVisible();
	await expect( notice.getByRole( 'link', { name: 'Yes, take me to my profile page' } ) ).toHaveAttribute( 'href', /\/wp-admin\/profile\.php#password$/ );
	await expect( page.locator( `${ welcomeRoot } .default-password-nag` ) ).toHaveCount( 0 );
	const screen = page.locator( welcomeRoot );
	const noticeBox = await notice.boundingBox();
	const screenBox = await screen.boundingBox();
	expect( noticeBox.y + noticeBox.height ).toBeLessThanOrEqual( screenBox.y );
	await page.screenshot( { path: testInfo.outputPath( 'welcome-native-notice.png' ), animations: 'disabled' } );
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
	await expectDestination( page, '#blockova-blocks', 'Three editorial jobs' );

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
