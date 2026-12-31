const fs = require( 'node:fs' );
const { test, expect } = require( '@playwright/test' );

const canvas = ( page ) => page.frameLocator( 'iframe[name="editor-canvas"]' );
const api = ( page, request ) => page.evaluate( ( options ) => window.wp.apiFetch( options ), request );
const grid = 'blockova/query-grid';
const resource = 'blockova/resource-library';
const collection = 'blockova/content-collection';

async function openEditor( page, id ) {
	await page.goto( `/wp-admin/post.php?post=${ id }&action=edit` );
	await page.waitForFunction( () => window.wp?.data?.select( 'core/editor' )?.getCurrentPostId() );
	const welcome = page.getByRole( 'dialog', { name: /welcome to the (?:block )?editor/i } );
	if ( await welcome.waitFor( { state: 'visible', timeout: 1800 } ).then( () => true, () => false ) ) {
		await welcome.getByRole( 'button', { name: /close/i } ).click();
	}
}

async function prepare( page ) {
	await page.request.get( '/wp-login.php' );
	const login = await page.request.post( '/wp-login.php', {
		form: { log: 'blockova_test', pwd: process.env.BLOCKOVA_E2E_ADMIN_PASSWORD, testcookie: '1' },
		maxRedirects: 0,
	} );
	expect( login.status() ).toBe( 302 );
	await openEditor( page, JSON.parse( process.env.BLOCKOVA_E2E_EDITORIAL ).page );
}

async function draft( page, title, types ) {
	const content = await page.evaluate( ( names ) => {
		const { createBlock, serialize } = window.wp.blocks;
		const editorial = names.map( ( name ) => createBlock( name, name === 'blockova/content-collection' ? {} : { columnsTablet: 6, columnsMobile: 2 } ) );
		return serialize( [ createBlock( 'core/columns', {}, [
			createBlock( 'core/column', { width: '45%' }, editorial ),
			createBlock( 'core/column', { width: '55%' }, [ createBlock( 'core/paragraph', { content: 'Adjacent editorial column.' } ) ] ),
		] ) ] );
	}, types );
	return api( page, { path: '/wp/v2/pages', method: 'POST', data: { status: 'draft', title, content } } );
}

function currentBlock( page, name ) {
	return page.evaluate( ( type ) => window.wp.data.select( 'core/block-editor' ).getBlocksByName( type )[ 0 ], name );
}

async function attributes( page, name ) {
	const id = await currentBlock( page, name );
	return page.evaluate( ( clientId ) => window.wp.data.select( 'core/block-editor' ).getBlockAttributes( clientId ), id );
}

async function publish( page ) {
	await page.getByRole( 'button', { name: 'Publish', exact: true } ).first().click();
	const confirm = page.locator( '.editor-post-publish-panel' ).getByRole( 'button', { name: 'Publish', exact: true } );
	if ( await confirm.waitFor( { state: 'visible', timeout: 2500 } ).then( () => true, () => false ) ) await confirm.click();
	await expect.poll( () => page.evaluate( () => {
		const editor = window.wp.data.select( 'core/editor' );
		return editor.getCurrentPost().status === 'publish' && ! editor.isSavingPost();
	} ) ).toBe( true );
}

async function setInspector( page, opened ) {
	const close = page.getByRole( 'button', { name: 'Close Settings', exact: true } );
	if ( opened ) {
		if ( ! await close.isVisible() ) await page.getByRole( 'button', { name: 'Settings', exact: true } ).click();
		await expect( close ).toBeVisible();
		return;
	}
	if ( await close.isVisible() ) await close.click();
	await expect( close ).toBeHidden();
}

async function measureCards( preview, type ) {
	const items = preview.locator( `.blockova-${ type.split( '/' )[ 1 ] }__item` );
	await expect.poll( () => items.count() ).toBeGreaterThan( 1 );
	return items.evaluateAll( ( cards ) => {
		const list = cards[ 0 ].parentElement;
		const style = getComputedStyle( list );
		return {
			viewport: list.ownerDocument.defaultView.innerWidth,
			list: list.clientWidth,
			item: cards[ 0 ].getBoundingClientRect().width,
			columns: style.gridTemplateColumns.trim().split( /\s+/ ).map( ( track ) => parseFloat( track ) ),
			gap: parseFloat( style.columnGap ),
			readableMinimum: 14 * parseFloat( getComputedStyle( list.ownerDocument.documentElement ).fontSize ),
			overflow: list.scrollWidth - list.clientWidth,
		};
	} );
}

test( 'keeps Query Grid and Resource Library cards readable inside a narrow Gutenberg column', async ( { page }, testInfo ) => {
	await prepare( page );
	const fixture = await draft( page, 'Narrow canvas visual verification', [ grid, resource ] );
	await openEditor( page, fixture.id );
	for ( const name of [ grid, resource ] ) {
		await expect( canvas( page ).locator( `[data-type="${ name }"]` ) ).toBeVisible();
		const id = await currentBlock( page, name );
		await page.evaluate( ( clientId ) => window.wp.data.dispatch( 'core/block-editor' ).selectBlock( clientId ), id );
		await setInspector( page, true );
		const blockSettings = page.getByRole( 'tab', { name: 'Block', exact: true } );
		if ( await blockSettings.isVisible() ) await blockSettings.click();
		await page.getByRole( 'combobox', { name: 'Post type', exact: true } ).selectOption( 'blockova_resource' );
		const columns = page.getByRole( 'slider', { name: 'Desktop columns', exact: true } );
		if ( ! await columns.isVisible() ) await page.getByRole( 'button', { name: 'Layout', exact: true } ).click();
		await columns.press( 'End' );
		await expect.poll( async () => ( await attributes( page, name ) ).columnsDesktop ).toBe( 6 );
	}

	const observations = [];
	for ( const [ device, width, inspector ] of [ [ 'Desktop', 1440, true ], [ 'Desktop', 1440, false ], [ 'Tablet', 768, false ], [ 'Mobile', 390, false ] ] ) {
		await page.setViewportSize( { width, height: 900 } );
		await page.evaluate( ( mode ) => window.wp.data.dispatch( 'core/editor' ).setDeviceType( mode ), device );
		await setInspector( page, inspector );
		for ( const name of [ grid, resource ] ) {
			const preview = canvas( page ).locator( `[data-type="${ name }"]` );
			const measurement = await measureCards( preview, name );
			const details = { name, device, width, inspector, ...measurement };
			await testInfo.attach( `${ name.split( '/' )[ 1 ] }-${ device }-${ inspector }`, { body: JSON.stringify( details ), contentType: 'application/json' } );
			expect( measurement.list ).toBeGreaterThan( 150 );
			if ( device === 'Desktop' ) expect( measurement.list ).toBeLessThan( 500 );
			if ( measurement.list < measurement.readableMinimum * 2 + measurement.gap - 1 ) {
				expect( measurement.columns ).toHaveLength( 1 );
			}
			const minTrack = Math.min( measurement.readableMinimum, measurement.list ) - 1;
			expect( Math.min( ...measurement.columns ) ).toBeGreaterThanOrEqual( minTrack );
			expect( measurement.item ).toBeGreaterThanOrEqual( minTrack );
			expect( measurement.columns.length ).toBeLessThanOrEqual( device === 'Mobile' ? 2 : 6 );
			expect( measurement.overflow ).toBeLessThanOrEqual( 2 );
			observations.push( details );
		}
		await page.screenshot( { path: testInfo.outputPath( `narrow-columns-${ device }-${ inspector }.png` ) } );
	}
	fs.writeFileSync( testInfo.outputPath( 'canvas-widths.json' ), JSON.stringify( observations, null, 2 ) );
	await page.setViewportSize( { width: 1440, height: 900 } );
	await page.evaluate( () => window.wp.data.dispatch( 'core/editor' ).setDeviceType( 'Desktop' ) );
	await publish( page );
	await openEditor( page, fixture.id );
	for ( const name of [ grid, resource ] ) {
		await expect.poll( () => attributes( page, name ) ).toMatchObject( { postType: 'blockova_resource', columnsDesktop: 6, columnsTablet: 6, columnsMobile: 2 } );
	}
} );

test( 'reflows Collection controls for long titles and retains keyboard focus', async ( { page }, testInfo ) => {
	await prepare( page );
	const longTitle = 'Flagship path through a carefully designed public garden with a long editorial title for a narrow editor';
	// Regular posts are intentionally empty for the separate Query Grid loading/empty-state test.
	const post = await api( page, { path: '/wp/v2/blockova-fixtures', method: 'POST', data: { title: longTitle, content: 'Visual verification fixture.', status: 'publish' } } );
	const fixture = await draft( page, 'Collection keyboard and narrow layout visual verification', [ collection ] );
	await openEditor( page, fixture.id );
	await page.setViewportSize( { width: 390, height: 850 } );
	await setInspector( page, false );
	const preview = canvas( page ).locator( `[data-type="${ collection }"]` );
	const search = preview.getByRole( 'textbox', { name: 'Search published content' } );
	await search.fill( 'Flagship path' );
	await preview.getByRole( 'button', { name: `Add ${ longTitle }`, exact: true } ).press( 'Enter' );
	await expect( preview.getByRole( 'button', { name: `Added: ${ longTitle }`, exact: true } ) ).toBeFocused();
	await expect( preview.getByRole( 'button', { name: `Added: ${ longTitle }`, exact: true } ) ).toBeDisabled();
	await expect.poll( async () => ( await attributes( page, collection ) ).selectedIds ).toEqual( [ post.id ] );
	const row = preview.locator( '.blockova-content-collection__selection li' ).first();
	await expect( row ).toContainText( longTitle );
	await expect.poll( () => row.evaluate( ( element ) => element.scrollWidth - element.clientWidth ) ).toBeLessThanOrEqual( 2 );
	await page.screenshot( { path: testInfo.outputPath( 'collection-narrow-controls.png' ), fullPage: true } );
	await preview.getByRole( 'button', { name: `Remove ${ longTitle }`, exact: true } ).press( 'Enter' );
	await expect( search ).toBeFocused();
	await expect.poll( async () => ( await attributes( page, collection ) ).selectedIds ).toEqual( [] );
} );
