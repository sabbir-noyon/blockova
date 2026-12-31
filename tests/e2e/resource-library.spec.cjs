const fs = require( 'node:fs' );
const { test, expect } = require( '@playwright/test' );

const family = 'blockova/resource-library';
const selector = '.wp-block-blockova-resource-library';
const title = '.blockova-resource-library__title';
const visibleTitle = title + ' :is(a, span):visible';
const resourceRoute = ( url ) => url.pathname.includes( '/blockova/v1/resources' ) ||
	url.searchParams.get( 'rest_route' ) === '/blockova/v1/resources';
const resourceFixture = () => JSON.parse( process.env.BLOCKOVA_E2E_RESOURCE );
const input = ( root ) => root.getByRole( 'searchbox' ).or( root.getByLabel( /find a resource|search the research collection/i ) ).first();
const topics = ( root ) => root.getByRole( 'combobox', { name: /filter by/i } );
const pageLink = ( root, number ) => root.getByRole( 'link', { name: `Page ${ number }`, exact: true } );

async function insertResource( page ) {
	await page.getByRole( 'button', { name: 'Block Inserter', exact: true } ).click();
	await page.getByRole( 'searchbox', { name: /search/i } ).fill( 'Resource Library' );
	await page.getByRole( 'option' ).and( page.locator( '.editor-block-list-item-blockova-resource-library' ) ).click();
}

test( 'submits native GET forms and isolates repeated Resource Libraries without JavaScript', async ( { browser }, testInfo ) => {
	const fixture = resourceFixture();
	const context = await browser.newContext( { javaScriptEnabled: false } );
	try {
		const page = await context.newPage();
		const landing = new URL( fixture.url );
		landing.searchParams.set( 'utm_source', 'resource-verification' );
		await page.goto( landing.href );
		const first = page.locator( selector ).first();
		const second = page.locator( selector ).nth( 1 );
		await expect( first.locator( visibleTitle ) ).toHaveText( [ 'Alder Handbook', 'Beech Case Study' ] );
		await expect( second.locator( visibleTitle ) ).toHaveText( [ 'Beech Case Study', 'Dogwood Research Note', 'Fir Planning Guide' ] );
		await pageLink( first, 2 ).click();
		expect( new URL( page.url() ).searchParams.get( 'utm_source' ) ).toBe( 'resource-verification' );
		await expect( first.locator( visibleTitle ) ).toHaveText( [ 'Cedar Field Guide', 'Dogwood Research Note' ] );
		await expect( pageLink( first, 2 ) ).toHaveAttribute( 'aria-current', 'page' );
		await input( first ).fill( 'Zebra' );
		await first.getByRole( 'button', { name: 'Apply filters' } ).click();
		await expect( first.locator( visibleTitle ) ).toHaveText( [ 'Zebra Atlas' ] );
		await topics( second ).selectOption( String( fixture.terms[ 0 ] ) );
		await second.getByRole( 'button', { name: 'Apply filters' } ).click();
		await expect( second.locator( visibleTitle ) ).toHaveText( [ 'Alder Handbook', 'Cedar Field Guide', 'Elm Reference' ] );
		await expect( first.locator( visibleTitle ) ).toHaveText( [ 'Zebra Atlas' ] );
		await first.getByRole( 'link', { name: 'Reset filters' } ).click();
		await expect( first.locator( visibleTitle ) ).toHaveText( [ 'Alder Handbook', 'Beech Case Study' ] );
		await expect( topics( second ) ).toHaveValue( String( fixture.terms[ 0 ] ) );

		const name = await input( first ).getAttribute( 'name' );
		const malformed = new URL( fixture.url );
		malformed.searchParams.set( `${ name }[]`, '<b>Untrusted query</b>' );
		malformed.searchParams.set( 'unknown_resource_param', 'keep-me-out' );
		await page.goto( malformed.href );
		await expect( input( first ) ).toHaveValue( '' );
		expect( await pageLink( first, 2 ).getAttribute( 'href' ) ).not.toContain( 'unknown_resource_param' );
		await page.goto( fixture.repeated );
		const repeatedFields = page.locator( `${ selector } input[type="search"]` );
		await expect( repeatedFields ).toHaveCount( 5 );
		const names = () => repeatedFields.evaluateAll( ( fields ) => fields.map( ( field ) => field.name ) );
		const before = await names();
		expect( new Set( before ).size ).toBe( 5 );
		await repeatedFields.nth( 3 ).fill( 'Zebra' );
		await page.locator( selector ).nth( 3 ).getByRole( 'button', { name: 'Apply filters' } ).click();
		expect( await names() ).toEqual( before );
		await expect( page.locator( selector ).nth( 3 ).locator( visibleTitle ) ).toHaveText( [ 'Zebra Atlas' ] );
		await expect( page.locator( selector ).nth( 0 ).locator( visibleTitle ) ).toHaveText( [ 'Alder Handbook', 'Beech Case Study' ] );
		await page.screenshot( { path: testInfo.outputPath( 'resource-no-js-repeated.png' ) } );
	} finally {
		await context.close();
	}
} );

test( 'keeps reactive searches local and recovers from request failure and a rotated descriptor', async ( { page }, testInfo ) => {
	const fixture = resourceFixture();
	const errors = [];
	const requests = [];
	page.on( 'pageerror', ( error ) => errors.push( error.message ) );
	page.on( 'request', ( request ) => {
		const url = new URL( request.url() );
		if ( resourceRoute( url ) ) requests.push( url.searchParams.get( 'search' ) || '' );
	} );
	await page.goto( fixture.url );
	const first = page.locator( selector ).first();
	const second = page.locator( selector ).nth( 1 );
	await expect( first.locator( visibleTitle ) ).toHaveText( [ 'Alder Handbook', 'Beech Case Study' ] );
	const currentPage = page.url();
	await pageLink( first, 2 ).focus();
	await page.keyboard.press( 'Enter' );
	await expect( first.locator( visibleTitle ) ).toHaveText( [ 'Cedar Field Guide', 'Dogwood Research Note' ] );
	await expect( first.locator( '[data-blockova-results-heading]' ) ).toBeFocused();
	expect( page.url() ).toBe( currentPage );

	let release;
	const delayed = new Promise( ( resolve ) => { release = resolve; } );
	let malformed = false;
	let forceHttpError = false;
	await page.route( resourceRoute, async ( route ) => {
		const search = new URL( route.request().url() ).searchParams.get( 'search' );
		if ( search === 'Alder' ) {
			const response = await route.fetch();
			await delayed;
			await route.fulfill( { response } ).catch( () => {} );
		} else if ( search === 'Cedar' && malformed ) {
			malformed = false;
			await route.fulfill( { json: { items: [ { url: 'javascript:ignored' } ] } } );
		} else if ( search === 'Elm' && forceHttpError ) {
			forceHttpError = false;
			await route.fulfill( { status: 503, json: { code: 'fixture_unavailable' } } );
		} else {
			await route.continue();
		}
	} );
	await input( first ).fill( 'Alder' );
	await expect.poll( () => requests.includes( 'Alder' ) ).toBe( true );
	await input( first ).fill( 'Zeb' );
	await input( first ).fill( 'Zebra' );
	await expect( first.locator( visibleTitle ) ).toHaveText( [ 'Zebra Atlas' ] );
	release();
	expect( requests.filter( ( query ) => query === 'Zebra' ) ).toHaveLength( 1 );
	expect( requests ).not.toContain( 'Zeb' );
	await expect( input( first ) ).toBeFocused();
	await expect( second.locator( visibleTitle ) ).toHaveText( [ 'Beech Case Study', 'Dogwood Research Note', 'Fir Planning Guide' ] );
	await topics( second ).selectOption( String( fixture.terms[ 0 ] ) );
	await expect( second.locator( visibleTitle ) ).toHaveText( [ 'Alder Handbook', 'Cedar Field Guide', 'Elm Reference' ] );
	await expect( first.locator( visibleTitle ) ).toHaveText( [ 'Zebra Atlas' ] );

	malformed = true;
	await input( first ).fill( 'Cedar' );
	await expect( first.getByRole( 'button', { name: 'Retry' } ) ).toBeVisible();
	await expect( first.locator( visibleTitle ) ).toHaveText( [ 'Zebra Atlas' ] );
	const previousResults = first.getByText( 'The results below are from the last successful search.' );
	const summary = first.locator( '[data-wp-bind--hidden="!state.showSummary"]' );
	const empty = first.locator( '.blockova-resource-library__empty' );
	await expect( previousResults ).toBeVisible();
	await expect( summary ).toBeHidden();
	await expect( empty ).toBeHidden();
	await first.getByRole( 'button', { name: 'Retry' } ).click();
	await expect( first.locator( visibleTitle ) ).toHaveText( [ 'Cedar Field Guide' ] );
	await expect( previousResults ).toBeHidden();
	await expect( summary ).toBeVisible();
	forceHttpError = true;
	await input( first ).fill( 'Elm' );
	await expect( first.getByRole( 'button', { name: 'Retry' } ) ).toBeVisible();
	await expect( first.locator( visibleTitle ) ).toHaveText( [ 'Cedar Field Guide' ] );
	await first.getByRole( 'button', { name: 'Retry' } ).click();
	await expect( first.locator( visibleTitle ) ).toHaveText( [ 'Elm Reference' ] );

	await input( first ).fill( 'no such synthetic resource' );
	await expect( first.locator( visibleTitle ) ).toHaveCount( 0 );
	await expect( empty ).toBeVisible();
	forceHttpError = true;
	await input( first ).fill( 'Elm' );
	await expect( first.getByRole( 'button', { name: 'Retry' } ) ).toBeVisible();
	await expect( empty ).toBeHidden();
	await expect( summary ).toBeHidden();
	await expect( previousResults ).toBeHidden();
	await expect( first.locator( visibleTitle ) ).toHaveCount( 0 );
	await first.getByRole( 'link', { name: 'Reset filters' } ).click();
	await expect( first.locator( visibleTitle ) ).toHaveText( [ 'Alder Handbook', 'Beech Case Study' ] );
	await page.setExtraHTTPHeaders( { 'X-Blockova-Fixture-Salt': 'rotated' } );
	await input( first ).fill( 'Zebra' );
	const fresh = first.getByRole( 'link', { name: 'Load a fresh page' } );
	await expect( fresh ).toBeVisible();
	await expect( fresh ).toHaveAttribute( 'href', /_refresh=1/ );
	await fresh.click();
	await expect( first.locator( visibleTitle ) ).toHaveText( [ 'Zebra Atlas' ] );
	await input( first ).fill( 'Cedar' );
	await expect( first.locator( visibleTitle ) ).toHaveText( [ 'Cedar Field Guide' ] );
	await page.setViewportSize( { width: 390, height: 844 } );
	await page.emulateMedia( { reducedMotion: 'reduce' } );
	await page.evaluate( () => document.documentElement.setAttribute( 'dir', 'rtl' ) );
	await expect.poll( () => page.evaluate( () => document.documentElement.scrollWidth <= innerWidth ) ).toBe( true );
	await page.screenshot( { path: testInfo.outputPath( 'resource-rtl-narrow.png' ) } );
	fs.writeFileSync( testInfo.outputPath( 'resource-request-evidence.json' ), JSON.stringify( { requests, errors }, null, 2 ) );
	expect( errors ).toEqual( [] );
} );

test( 'inserts and persists native Resource Library settings in WordPress', async ( { page }, testInfo ) => {
	const fixture = resourceFixture();
	await page.request.get( '/wp-login.php' );
	const login = await page.request.post( '/wp-login.php', {
		form: { log: 'blockova_test', pwd: process.env.BLOCKOVA_E2E_ADMIN_PASSWORD, testcookie: '1' },
		maxRedirects: 0,
	} );
	expect( login.status() ).toBe( 302 );
	await page.goto( `/wp-admin/post.php?post=${ fixture.page }&action=edit` );
	const welcome = page.getByRole( 'dialog', { name: /welcome to the (?:block )?editor/i } );
	if ( await welcome.waitFor( { state: 'visible', timeout: 1800 } ).then( () => true, () => false ) ) {
		await welcome.getByRole( 'button', { name: /close/i } ).click();
	}
	await insertResource( page );
	const canvas = page.frameLocator( 'iframe[name="editor-canvas"]' );
	const getSaved = () => page.evaluate( ( name ) => window.wp.data.select( 'core/block-editor' )
		.getBlocks().find( ( entry ) => entry.name === name )?.attributes, family );
	await expect.poll( getSaved ).toBeDefined();
	await page.getByLabel( 'Post type', { exact: true } ).selectOption( 'blockova_resource' );
	await page.getByLabel( 'Taxonomy', { exact: true } ).selectOption( 'blockova_resource_topic' );
	await page.getByLabel( 'Included terms', { exact: true } ).selectOption( fixture.terms.slice( 0, 2 ).map( String ) );
	await page.getByLabel( 'Order by', { exact: true } ).selectOption( 'title' );
	await page.getByLabel( 'Sort direction', { exact: true } ).selectOption( 'asc' );
	await expect( canvas.locator( `${ selector } ${ title }` ).first() ).toHaveText( 'Alder Handbook' );
	await page.screenshot( { path: testInfo.outputPath( 'resource-editor.png' ) } );
	await page.getByRole( 'button', { name: 'Publish', exact: true } ).first().click();
	const confirmation = page.locator( '.editor-post-publish-panel' ).getByRole( 'button', { name: 'Publish', exact: true } );
	if ( await confirmation.waitFor( { state: 'visible', timeout: 2500 } ).then( () => true, () => false ) ) {
		await confirmation.click();
	}
	await expect.poll( () => page.evaluate( () => {
		const editor = window.wp.data.select( 'core/editor' );
		return editor.getCurrentPost().status === 'publish' && ! editor.isSavingPost();
	} ) ).toBe( true );
	await page.reload();
	await expect.poll( getSaved ).toMatchObject( { postType: 'blockova_resource', taxonomy: 'blockova_resource_topic', orderBy: 'title', order: 'asc' } );
	await page.evaluate( ( id ) => window.wp.apiFetch( { path: `/wp/v2/blockova_resource/${ id }`, method: 'POST', data: { title: 'Alder Handbook revised' } } ),
		fixture.posts[ 'Alder Handbook' ] );
	const updated = await page.request.get( fixture.url );
	expect( await updated.text() ).toContain( 'Alder Handbook revised' );
	await expect.poll( getSaved ).toMatchObject( { orderBy: 'title', order: 'asc' } );
	await page.goto( `/wp-admin/site-editor.php?postType=wp_template&postId=${ encodeURIComponent( fixture.template ) }&canvas=edit` );
	await page.waitForFunction( () => window.wp?.data?.select( 'core/block-editor' )?.getBlocks().length );
	const siteWelcome = page.getByRole( 'dialog', { name: /welcome to the site editor/i } );
	if ( await siteWelcome.waitFor( { state: 'visible', timeout: 2500 } ).then( () => true, () => false ) ) {
		await siteWelcome.getByRole( 'button', { name: 'Get started', exact: true } ).click();
	}
	await insertResource( page );
	await expect.poll( getSaved ).toBeDefined();
	await expect( canvas.locator( selector ).first() ).toBeVisible();
	await page.screenshot( { path: testInfo.outputPath( 'resource-site-editor.png' ) } );
} );
