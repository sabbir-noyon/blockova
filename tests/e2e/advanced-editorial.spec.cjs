const fs = require( 'node:fs' );
const { test, expect } = require( '@playwright/test' );

const collection = 'blockova/content-collection';
const grid = 'blockova/query-grid';
const gridTitles = '.blockova-query-grid__title';
const collectionTitles = '.blockova-content-collection__title';

function canvas( page ) {
	return page.frameLocator( 'iframe[name="editor-canvas"]' );
}

function editUrl( id ) {
	return `/wp-admin/post.php?post=${ id }&action=edit`;
}

function api( page, options ) {
	return page.evaluate( ( request ) => window.wp.apiFetch( request ), options );
}

function blocks( page, name ) {
	return page.evaluate( ( type ) => window.wp.data.select( 'core/block-editor' )
		.getBlocks().filter( ( block ) => block.name === type ).map( ( block ) => block.attributes ), name );
}

async function insert( page, label, name, count ) {
	const search = page.getByRole( 'searchbox', { name: /search/i } );
	if ( ! await search.isVisible() ) {
		await page.getByRole( 'button', { name: 'Block Inserter', exact: true } ).click();
	}
	await search.fill( label );
	await page.getByRole( 'option', { name: new RegExp( label, 'i' ) } ).click();
	await expect.poll( async () => ( await blocks( page, name ) ).length ).toBe( count );
	const close = page.getByRole( 'button', { name: 'Close Block Inserter', exact: true } );
	if ( await close.isVisible() ) {
		await close.click();
	}
}

async function selectSettings( page, control ) {
	if ( ! await control.isVisible() ) {
		const settings = page.getByRole( 'button', { name: 'Settings', exact: true } );
		if ( await settings.getAttribute( 'aria-pressed' ) === 'false' ) {
			await settings.click();
		}
		const tab = page.getByRole( 'tab', { name: 'Block', exact: true } );
		if ( await tab.isVisible() ) {
			await tab.click();
		}
	}
	await expect( control ).toBeVisible();
}

async function reopen( page, id ) {
	await page.goto( editUrl( id ) );
	await page.waitForFunction( () => window.wp?.data?.select( 'core/editor' )?.getCurrentPostId() );
	const welcome = page.getByRole( 'dialog', { name: /welcome to the (?:block )?editor/i } );
	if ( await welcome.waitFor( { state: 'visible', timeout: 1800 } ).then( () => true, () => false ) ) {
		await welcome.getByRole( 'button', { name: /close/i } ).click();
	}
}

test( 'classic theme editing keeps the native inspector and frontend rendering', async ( { page, browser }, testInfo ) => {
	const fixture = JSON.parse( process.env.BLOCKOVA_E2E_EDITORIAL );
	await page.request.get( '/wp-login.php' );
	const login = await page.request.post( '/wp-login.php', {
		form: { log: 'blockova_test', pwd: process.env.BLOCKOVA_E2E_ADMIN_PASSWORD, testcookie: '1' },
		maxRedirects: 0,
	} );
	expect( login.status() ).toBe( 302 );
	await reopen( page, fixture.page );
	const gridBlock = page.frameLocator( 'iframe[name="editor-canvas"]' ).locator( '[data-type="blockova/query-grid"]' ).first();
	const directGrid = page.locator( '[data-type="blockova/query-grid"]' ).first();
	if ( await page.locator( 'iframe[name="editor-canvas"]' ).count() ) {
		await gridBlock.click();
	} else {
		await directGrid.click();
	}
	const date = page.getByLabel( 'Show date', { exact: true } );
	await selectSettings( page, date );
	const initial = ( await blocks( page, grid ) )[ 0 ].showDate;
	await date.click();
	await page.getByRole( 'button', { name: /^(save|update)$/i } ).first().click();
	await expect.poll( () => page.evaluate( () => {
		const editor = window.wp.data.select( 'core/editor' );
		return editor.isSavingPost() || editor.isEditedPostDirty();
	} ) ).toBe( false );
	await page.screenshot( { path: testInfo.outputPath( 'classic-query-grid-inspector.png' ) } );
	await reopen( page, fixture.page );
	await expect.poll( async () => ( await blocks( page, grid ) )[ 0 ]?.showDate ).toBe( ! initial );
	const frontend = await browser.newPage();
	try {
		await frontend.goto( `/?page_id=${ fixture.page }` );
		await expect( frontend.locator( gridTitles ).first() ).toBeVisible();
		const dates = frontend.locator( '.wp-block-blockova-query-grid time' );
		if ( initial ) {
			await expect( dates ).toHaveCount( 0 );
		} else {
			await expect( dates.first() ).toBeVisible();
		}
	} finally {
		await frontend.close();
	}
} );

test( 'curates an ordered collection and renders a contextual Site Editor template', async ( { page, browser }, testInfo ) => {
	const fixture = JSON.parse( process.env.BLOCKOVA_E2E_EDITORIAL );
	const editorErrors = [];
	const badAssets = [];
	page.on( 'pageerror', ( error ) => editorErrors.push( error.message ) );
	page.on( 'console', ( message ) => {
		if ( /block validation|unexpected or invalid content/i.test( message.text() ) ) {
			editorErrors.push( message.text() );
		}
	} );
	page.on( 'response', ( response ) => {
		if ( response.status() >= 400 && /\/wp-json\/blockova\/|\/plugins\/blockova\//.test( response.url() ) ) {
			badAssets.push( { status: response.status(), path: new URL( response.url() ).pathname } );
		}
	} );
	const anonymous = await browser.newContext();
	try {
		await page.request.get( '/wp-login.php' );
		const login = await page.request.post( '/wp-login.php', {
			form: { log: 'blockova_test', pwd: process.env.BLOCKOVA_E2E_ADMIN_PASSWORD, testcookie: '1' },
			maxRedirects: 0,
		} );
		expect( login.status() ).toBe( 302 );
		await reopen( page, fixture.page );
		await insert( page, 'Query Grid', grid, 1 );
		const postType = page.getByLabel( 'Post type', { exact: true } );
		await selectSettings( page, postType );
		await postType.selectOption( 'blockova_fixture' );
		await page.getByLabel( 'Taxonomy', { exact: true } ).selectOption( 'blockova_fixture_topic' );
		await page.getByLabel( 'Filter terms', { exact: true } ).selectOption( { label: 'Research' } );
		await expect( canvas( page ).locator( gridTitles ) ).toHaveText( [
			'Editorial Context', 'Editorial Charlie', 'Editorial Bravo', 'Editorial Alpha',
		] );
		await insert( page, 'Content Collection', collection, 1 );
		const collectionWrappers = canvas( page ).locator( '.wp-block-blockova-content-collection' );
		const first = collectionWrappers.first();
		for ( const title of [ 'Alpha', 'Bravo', 'Charlie' ] ) {
			await first.getByLabel( 'Search published content' ).fill( `Editorial ${ title }` );
			await first.getByRole( 'button', { name: `Add Editorial ${ title }`, exact: true } ).click();
		}
		const move = first.getByRole( 'button', { name: 'Move up: Editorial Charlie', exact: true } );
		await move.focus();
		await move.press( 'Enter' );
		const ordered = [ fixture.posts.Alpha, fixture.posts.Charlie, fixture.posts.Bravo ];
		await expect.poll( () => blocks( page, collection ) ).toEqual( [ expect.objectContaining( { selectedIds: ordered } ) ] );
		await first.getByLabel( 'Search published content' ).fill( 'Editorial Alpha' );
		await expect( first.getByRole( 'button', { name: 'Added: Editorial Alpha', exact: true } ) ).toBeDisabled();
		await insert( page, 'Content Collection', collection, 2 );
		const second = collectionWrappers.nth( 1 );
		const layout = page.getByLabel( 'Collection layout', { exact: true } );
		await selectSettings( page, layout );
		await layout.selectOption( 'list' );
		await second.getByLabel( 'Search published content' ).fill( 'Editorial Context' );
		await second.getByRole( 'button', { name: 'Add Editorial Context', exact: true } ).click();
		await expect.poll( async () => ( await blocks( page, collection ) ).map( ( item ) => item.selectedIds ) )
			.toEqual( [ ordered, [ fixture.posts.Context ] ] );
		await page.screenshot( { path: testInfo.outputPath( 'curation-editor.png' ) } );

		await page.getByRole( 'button', { name: 'Publish', exact: true } ).first().click();
		const confirm = page.locator( '.editor-post-publish-panel' ).getByRole( 'button', { name: 'Publish', exact: true } );
		if ( await confirm.waitFor( { state: 'visible', timeout: 2500 } ).then( () => true, () => false ) ) {
			await confirm.click();
		}
		await expect.poll( () => page.evaluate( () => {
			const editor = window.wp.data.select( 'core/editor' );
			return editor.getCurrentPost().status === 'publish' && ! editor.isSavingPost();
		} ) ).toBe( true );
		const savedPath = `/wp/v2/pages/${ fixture.page }?context=edit`;
		const saved = await api( page, { path: savedPath } );
		await reopen( page, fixture.page );
		await expect.poll( async () => ( await blocks( page, collection ) ).map( ( item ) => item.selectedIds ) )
			.toEqual( [ ordered, [ fixture.posts.Context ] ] );

		const frontend = await anonymous.newPage();
		frontend.on( 'pageerror', ( error ) => editorErrors.push( error.message ) );
		await frontend.goto( saved.link );
		const collections = frontend.locator( '.wp-block-blockova-content-collection' );
		await expect( collections.first().locator( collectionTitles ) ).toHaveText( [ 'Editorial Alpha', 'Editorial Charlie', 'Editorial Bravo' ] );
		await expect( collections.nth( 1 ).locator( collectionTitles ) ).toHaveText( [ 'Editorial Context' ] );
		await expect( collections.nth( 1 ) ).toHaveClass( /is-layout-list/ );
		await expect( frontend.locator( gridTitles ) ).toHaveText( [ 'Editorial Context', 'Editorial Charlie', 'Editorial Bravo', 'Editorial Alpha' ] );
		await frontend.screenshot( { path: testInfo.outputPath( 'editorial-desktop.png' ) } );
		await frontend.setViewportSize( { width: 390, height: 844 } );
		await expect.poll( () => frontend.evaluate( () => document.documentElement.scrollWidth <= innerWidth ) ).toBe( true );
		await frontend.screenshot( { path: testInfo.outputPath( 'editorial-narrow.png' ) } );

		const templateUrl = `/wp-admin/site-editor.php?postType=wp_template&postId=${ encodeURIComponent( fixture.template ) }&canvas=edit`;
		await page.goto( templateUrl );
		await expect.poll( async () => ( await blocks( page, grid ) )[ 0 ]?.queryMode ).toBe( 'related' );
		await expect( canvas( page ).locator( gridTitles ).first() ).toBeVisible();
		await page.screenshot( { path: testInfo.outputPath( 'contextual-site-editor.png' ) } );
		await frontend.setViewportSize( { width: 1280, height: 900 } );
		await frontend.goto( fixture.contextUrl );
		await expect( frontend.locator( gridTitles ) ).toHaveText( [ 'Editorial Charlie', 'Editorial Bravo', 'Editorial Alpha' ] );
		const tracks = () => frontend.locator( '.blockova-query-grid__items' ).evaluate( ( list ) =>
			getComputedStyle( list ).gridTemplateColumns.trim().split( /\s+/ ).length );
		await expect.poll( tracks ).toBe( 3 );
		await frontend.setViewportSize( { width: 390, height: 844 } );
		await expect.poll( tracks ).toBe( 1 );
		await frontend.goto( fixture.fallbackUrl );
		await expect( frontend.locator( gridTitles ) ).toHaveText( [ 'Editorial Context', 'Editorial Charlie', 'Editorial Bravo', 'Editorial Alpha' ] );

		await reopen( page, fixture.page );
		const fixturePath = ( id ) => `/wp/v2/blockova-fixtures/${ id }`;
		await api( page, { path: fixturePath( fixture.posts.Alpha ), method: 'POST', data: { title: 'Editorial Alpha revised' } } );
		await api( page, { path: fixturePath( fixture.posts.Bravo ), method: 'POST', data: { status: 'private' } } );
		await api( page, { path: fixturePath( fixture.posts.Charlie ), method: 'POST', data: { password: 'fixture-only' } } );
		await frontend.goto( saved.link );
		await expect( collections.first().locator( collectionTitles ) ).toHaveText( [ 'Editorial Alpha revised' ] );
		await api( page, { path: `${ fixturePath( fixture.posts.Alpha ) }?force=true`, method: 'DELETE' } );
		await frontend.reload();
		await expect( collections.first().locator( collectionTitles ) ).toHaveCount( 0 );
		expect( ( await api( page, { path: savedPath } ) ).content.raw ).toBe( saved.content.raw );
		await reopen( page, fixture.page );
		await expect( canvas( page ).getByText( 'Unavailable item', { exact: true } ) ).toHaveCount( 3 );
		await canvas( page ).getByRole( 'button', { name: /remove unavailable/i } ).first().click();
		await expect.poll( async () => ( await blocks( page, collection ) )[ 0 ].selectedIds.length ).toBe( 2 );
		expect( editorErrors ).toEqual( [] );
		expect( badAssets ).toEqual( [] );
	} finally {
		fs.writeFileSync( testInfo.outputPath( 'editorial-diagnostics.json' ), JSON.stringify( { editorErrors, badAssets }, null, 2 ) );
		await anonymous.close();
	}
} );
