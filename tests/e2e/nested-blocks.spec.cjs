const fs = require( 'node:fs' );
const { test, expect } = require( '@playwright/test' );

const accordion = 'blockova/accordion';
const tabs = 'blockova/tabs';
const accordionRoot = '.wp-block-blockova-accordion';
const tabsRoot = '.wp-block-blockova-tabs';

async function login( page ) {
	await page.request.get( '/wp-login.php' );
	const response = await page.request.post( '/wp-login.php', {
		form: { log: 'blockova_test', pwd: process.env.BLOCKOVA_E2E_ADMIN_PASSWORD, testcookie: '1' },
		maxRedirects: 0,
	} );
	expect( response.status() ).toBe( 302 );
}

async function editPage( page, id ) {
	await page.goto( `/wp-admin/post.php?post=${ id }&action=edit` );
	await page.waitForFunction( () => window.wp?.data?.select( 'core/editor' )?.getCurrentPostId() );
	const welcome = page.getByRole( 'dialog', { name: /welcome to the (?:block )?editor/i } );
	if ( await welcome.waitFor( { state: 'visible', timeout: 1800 } ).then( () => true, () => false ) ) {
		await welcome.getByRole( 'button', { name: /close/i } ).click();
	}
}

async function insert( page, label, name ) {
	const search = page.getByRole( 'searchbox', { name: /search/i } );
	if ( ! await search.isVisible() ) {
		await page.getByRole( 'button', { name: 'Block Inserter', exact: true } ).click();
	}
	await search.fill( label );
	const itemClass = `.editor-block-list-item-${ name.replace( '/', '-' ) }`;
	await page.getByRole( 'option' ).and( page.locator( itemClass ) ).click();
	await expect.poll( () => page.evaluate( ( type ) => window.wp.data.select( 'core/block-editor' )
		.getBlocks().find( ( item ) => item.name === type )?.innerBlocks.length, name ) ).toBe( 2 );
	const close = page.getByRole( 'button', { name: 'Close Block Inserter', exact: true } );
	if ( await close.isVisible() ) {
		await close.click();
	}
	await expect( search ).toBeHidden();
}

function inspect( page ) {
	return page.evaluate( () => window.wp.data.select( 'core/block-editor' ).getBlocks()
		.filter( ( item ) => [ 'blockova/tabs', 'blockova/accordion' ].includes( item.name ) )
		.map( ( item ) => ( {
			name: item.name,
			id: item.clientId,
			attrs: item.attributes,
			children: item.innerBlocks.map( ( child ) => ( { id: child.clientId, attrs: child.attributes, names: child.innerBlocks.map( ( nested ) => nested.name ) } ) ),
		} ) ) );
}

async function publish( page ) {
	await page.getByRole( 'button', { name: 'Publish', exact: true } ).first().click();
	const confirm = page.locator( '.editor-post-publish-panel' ).getByRole( 'button', { name: 'Publish', exact: true } );
	if ( await confirm.waitFor( { state: 'visible', timeout: 2500 } ).then( () => true, () => false ) ) {
		await confirm.click();
	}
	await expect.poll( () => page.evaluate( () => {
		const editor = window.wp.data.select( 'core/editor' );
		return editor.getCurrentPost().status === 'publish' && ! editor.isSavingPost();
	} ) ).toBe( true );
}

test( 'edits, saves and progressively enhances native nested blocks', async ( { page, browser }, testInfo ) => {
	test.setTimeout( 240_000 );
	const fixture = JSON.parse( process.env.BLOCKOVA_E2E_NESTED );
	const errors = [];
	const messages = [];
	const failures = [];
	function monitor( target ) {
		target.on( 'pageerror', ( error ) => errors.push( error.message ) );
		target.on( 'console', ( message ) => {
			if ( message.type() === 'error' || /block validation|unexpected or invalid content/i.test( message.text() ) ) {
				messages.push( message.text() );
			}
		} );
		target.on( 'response', ( response ) => {
			if ( response.status() >= 400 && /\/plugins\/blockova\//.test( response.url() ) ) failures.push( response.status() );
		} );
	}
	monitor( page );
	const visitor = await browser.newContext();
	const staticVisitor = await browser.newContext( { javaScriptEnabled: false } );
	const touchVisitor = await browser.newContext( { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } } );
	try {
		await login( page );
		await editPage( page, fixture.page );
		await insert( page, 'Accordion', accordion );
		await page.evaluate( () => window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock() );
		await insert( page, 'Tabs', tabs );
		const inserted = await inspect( page );
		const firstAccordion = inserted.find( ( item ) => item.name === accordion );
		const firstTabs = inserted.find( ( item ) => item.name === tabs );
		expect( firstAccordion.name ).toBe( accordion );
		expect( firstTabs.name ).toBe( tabs );
		const listView = page.getByRole( 'button', { name: /document overview|list view/i } ).first();
		await listView.click();
		await expect( page.locator( '.block-editor-list-view-tree' ).first() ).toBeVisible();

		const changed = await page.evaluate( async ( { a, t } ) => {
			const dispatch = window.wp.data.dispatch( 'core/block-editor' );
			const store = window.wp.data.select( 'core/block-editor' );
			const create = window.wp.blocks.createBlock;
			const rich = ( sentence ) => [
				create( 'core/paragraph', { content: sentence } ),
				create( 'core/group', {}, [ create( 'core/heading', { content: 'A nested core heading' } ) ] ),
			];
			await dispatch.updateBlockAttributes( a.children[ 0 ].id, { title: 'First disclosure with a long label to verify wrapping on narrow screens', initiallyOpen: true } );
			await dispatch.updateBlockAttributes( a.children[ 1 ].id, { title: 'Second disclosure', initiallyOpen: false } );
			await dispatch.replaceInnerBlocks( a.children[ 0 ].id, rich( 'Accordion rich content survives.' ), false );
			await dispatch.replaceInnerBlocks( a.children[ 1 ].id, rich( 'Second disclosure content survives.' ), false );
			const extra = create( 'blockova/accordion-item', { title: 'Temporary disclosure' }, rich( 'Temporary item.' ) );
			await dispatch.insertBlocks( [ extra ], 2, a.id );
			const inserted = store.getBlockOrder( a.id ).includes( extra.clientId );
			await dispatch.moveBlocksToPosition( [ extra.clientId ], a.id, a.id, 0 );
			const reordered = store.getBlockOrder( a.id )[ 0 ] === extra.clientId;
			await dispatch.removeBlocks( [ extra.clientId ], false );
			await dispatch.updateBlockAttributes( t.children[ 0 ].id, { label: 'First topic' } );
			await dispatch.updateBlockAttributes( t.children[ 1 ].id, { label: 'Second topic' } );
			await dispatch.replaceInnerBlocks( t.children[ 0 ].id, rich( 'First panel content survives.' ), false );
			await dispatch.replaceInnerBlocks( t.children[ 1 ].id, rich( 'Second panel content survives.' ), false );
			await dispatch.updateBlockAttributes( t.id, { defaultIndex: 1 } );
			const temporary = create( 'blockova/tab-item', { label: 'Temporary topic' }, rich( 'Temporary panel.' ) );
			await dispatch.insertBlocks( [ temporary ], 2, t.id );
			const insertedTab = store.getBlockOrder( t.id ).includes( temporary.clientId );
			await dispatch.moveBlocksToPosition( [ temporary.clientId ], t.id, t.id, 0 );
			const movedTab = store.getBlockOrder( t.id )[ 0 ] === temporary.clientId;
			await dispatch.removeBlocks( [ temporary.clientId ], false );
			await dispatch.selectBlock( t.children[ 1 ].id );
			return { inserted, reordered, insertedTab, movedTab, selected: store.getSelectedBlockClientId(),
				invalid: store.canInsertBlockType( 'blockova/tab-item', a.id ),
				invalidAccordion: store.canInsertBlockType( 'blockova/accordion-item', t.id ) };
		}, { a: firstAccordion, t: firstTabs } );
		expect( changed ).toEqual( { inserted: true, reordered: true, insertedTab: true, movedTab: true,
			selected: firstTabs.children[ 1 ].id, invalid: false, invalidAccordion: false } );
		await expect.poll( async () => ( await inspect( page ) ).find( ( item ) => item.name === tabs ).attrs.defaultIndex ).toBe( 1 );

		const countRoots = await page.evaluate( async ( { a, t } ) => {
			const dispatch = window.wp.data.dispatch( 'core/block-editor' );
			const store = window.wp.data.select( 'core/block-editor' );
			const create = window.wp.blocks.createBlock;
			await dispatch.duplicateBlocks( [ a.id ] );
			const duplicate = store.getBlocks().filter( ( item ) => item.name === a.name )[ 1 ];
			await dispatch.updateBlockAttributes( duplicate.clientId, { exclusive: true } );
			await dispatch.duplicateBlocks( [ t.id ] );
			const serialized = window.wp.blocks.serialize( [ store.getBlock( t.id ) ] );
			const pasted = window.wp.blocks.pasteHandler( { HTML: serialized, plainText: serialized, mode: 'BLOCKS' } );
			if ( ! Array.isArray( pasted ) || pasted[ 0 ]?.name !== t.name || pasted[ 0 ].innerBlocks.length !== 2 ) {
				throw new Error( 'Gutenberg paste handler did not preserve the nested block.' );
			}
			const pattern = await window.wp.apiFetch( { path: '/wp/v2/blocks', method: 'POST',
				data: { title: 'Nested verification synced pattern', status: 'publish', content: serialized } } );
			await dispatch.insertBlocks( [ create( 'core/block', { ref: pattern.id } ), create( 'core/block', { ref: pattern.id } ) ] );
			await dispatch.insertBlocks( [ create( 'core/html', { content: '<span id="blockova-tab-1">Reserved identifier</span><div class="wp-block-blockova-tabs"><section class="wp-block-blockova-tab-item"><p>Malformed panel remains readable.</p></section></div>' } ) ] );
			return store.getBlocks().filter( ( item ) => item.name === 'core/block' ).length;
		}, { a: firstAccordion, t: firstTabs } );
		expect( countRoots ).toBe( 2 );
		const demo = await page.evaluate( () => window.wp.blocks.serialize( window.wp.data.select( 'core/block-editor' ).getBlocks()
			.filter( ( item ) => [ 'blockova/accordion', 'blockova/tabs' ].includes( item.name ) ) ) );
		fs.writeFileSync( testInfo.outputPath( 'nested-example.html' ), demo );
		await page.screenshot( { path: testInfo.outputPath( 'nested-editor.png' ) } );
		await publish( page );
		const saved = await page.evaluate( ( id ) => window.wp.apiFetch( { path: `/wp/v2/pages/${ id }?context=edit` } ), fixture.page );
		expect( saved.content.raw ).toContain( 'First panel content survives.' );
		expect( saved.content.raw ).not.toContain( 'data-blockova-enhanced' );
		await editPage( page, fixture.page );
		await expect.poll( async () => ( await inspect( page ) ).length ).toBe( 4 );
		const reopened = await inspect( page );
		expect( reopened.filter( ( item ) => item.name === tabs ).map( ( item ) => item.attrs.defaultIndex ) ).toEqual( [ 1, 1 ] );

		const live = await visitor.newPage();
		monitor( live );
		await live.goto( saved.link );
		const accordions = live.locator( accordionRoot );
		const instances = live.locator( `${ tabsRoot }[data-blockova-enhanced]` );
		await expect( accordions ).toHaveCount( 2 );
		await expect( instances ).toHaveCount( 4 );
		const scoped = await visitor.newPage();
		await scoped.goto( fixture.defaultAccordion );
		await expect( scoped.getByText( 'Disclosure', { exact: true } ) ).toBeVisible();
		await expect( scoped.locator( 'script[src*="/plugins/blockova/"]' ) ).toHaveCount( 0 );
		await scoped.close();
		const normal = accordions.first().locator( 'details' );
		const exclusive = accordions.nth( 1 ).locator( 'details' );
		await normal.nth( 1 ).locator( 'summary' ).press( 'Space' );
		await expect( normal.first() ).toHaveJSProperty( 'open', true );
		await expect( normal.nth( 1 ) ).toHaveJSProperty( 'open', true );
		await exclusive.nth( 1 ).locator( 'summary' ).click();
		await expect( exclusive.first() ).toHaveJSProperty( 'open', false );
		await expect( exclusive.nth( 1 ) ).toHaveJSProperty( 'open', true );

		const buttons = instances.first().getByRole( 'tab' );
		await expect( buttons.nth( 1 ) ).toHaveAttribute( 'aria-selected', 'true' );
		await expect( buttons.nth( 1 ) ).toHaveAttribute( 'tabindex', '0' );
		await buttons.nth( 1 ).press( 'ArrowRight' );
		await expect( buttons.first() ).toBeFocused();
		await expect( buttons.nth( 1 ) ).toHaveAttribute( 'aria-selected', 'true' );
		await buttons.first().press( 'Enter' );
		await expect( buttons.first() ).toHaveAttribute( 'aria-selected', 'true' );
		await expect( instances.nth( 1 ).getByRole( 'tab' ).nth( 1 ) ).toHaveAttribute( 'aria-selected', 'true' );
		await buttons.first().press( 'End' );
		await expect( buttons.nth( 1 ) ).toBeFocused();
		await buttons.nth( 1 ).press( 'Space' );
		await expect( buttons.nth( 1 ) ).toHaveAttribute( 'aria-selected', 'true' );
		await buttons.nth( 1 ).press( 'Home' );
		await expect( buttons.first() ).toBeFocused();
		await live.evaluate( () => document.documentElement.setAttribute( 'dir', 'rtl' ) );
		await buttons.first().press( 'ArrowLeft' );
		await expect( buttons.nth( 1 ) ).toBeFocused();
		await buttons.first().click();
		await expect( instances.first().getByRole( 'tabpanel' ) ).toContainText( 'First panel content survives.' );
		const relationships = await live.locator( '[role="tab"]' ).evaluateAll( ( controls ) => controls.map( ( control ) => {
			const panel = document.getElementById( control.getAttribute( 'aria-controls' ) );
			return control.id !== 'blockova-tab-1' && document.querySelectorAll( `[id="${ control.id }"]` ).length === 1 &&
				panel?.getAttribute( 'aria-labelledby' ) === control.id && document.querySelectorAll( `[id="${ panel.id }"]` ).length === 1;
		} ) );
		expect( relationships ).toEqual( Array( 8 ).fill( true ) );
		await expect( live.getByText( 'Malformed panel remains readable.' ) ).toBeVisible();
		await live.screenshot( { path: testInfo.outputPath( 'nested-desktop.png' ) } );
		await live.emulateMedia( { reducedMotion: 'reduce' } );
		await live.setViewportSize( { width: 390, height: 844 } );
		await expect.poll( () => live.evaluate( () => document.documentElement.scrollWidth <= innerWidth ) ).toBe( true );
		await live.screenshot( { path: testInfo.outputPath( 'nested-narrow-rtl.png' ) } );
		const touch = await touchVisitor.newPage();
		await touch.goto( saved.link );
		const touchTabs = touch.locator( `${ tabsRoot }[data-blockova-enhanced]` ).first();
		await touchTabs.getByRole( 'tab' ).first().tap();
		await expect( touchTabs.getByRole( 'tabpanel' ) ).toContainText( 'First panel content survives.' );

		const repeated = await visitor.newPage();
		monitor( repeated );
		await repeated.goto( fixture.repeatedTemplate );
		const repeatedTabs = repeated.locator( `${ tabsRoot }[data-blockova-enhanced]` );
		await expect( repeatedTabs ).toHaveCount( 2 );
		const repeatedIds = await repeatedTabs.getByRole( 'tab' ).evaluateAll( ( tabsList ) =>
			tabsList.flatMap( ( tab ) => [ tab.id, tab.getAttribute( 'aria-controls' ) ] )
		);
		expect( new Set( repeatedIds ).size ).toBe( 8 );
		await repeatedTabs.first().getByRole( 'tab' ).first().click();
		await expect( repeatedTabs.first().getByRole( 'tabpanel' ) ).toContainText( 'original emphasis' );
		await expect( repeatedTabs.last().getByRole( 'tabpanel' ) ).toContainText( 'previously selected panel' );
		await repeated.screenshot( { path: testInfo.outputPath( 'nested-template-parts.png' ) } );
		await repeated.close();

		const staticPage = await staticVisitor.newPage();
		await staticPage.goto( saved.link );
		await expect( staticPage.getByRole( 'tablist' ) ).toHaveCount( 0 );
		await expect( staticPage.locator( tabsRoot ).first().getByText( 'First panel content survives.' ) ).toBeVisible();
		await expect( staticPage.locator( tabsRoot ).first().getByText( 'Second panel content survives.' ) ).toBeVisible();
		await staticPage.locator( accordionRoot ).nth( 1 ).locator( 'details' ).nth( 1 ).locator( 'summary' ).press( 'Enter' );
		await expect( staticPage.locator( accordionRoot ).nth( 1 ).locator( 'details[open]' ) ).toHaveCount( 2 );
		await staticPage.screenshot( { path: testInfo.outputPath( 'nested-no-js.png' ) } );

		await page.goto( `/wp-admin/site-editor.php?postType=wp_template&postId=${ encodeURIComponent( fixture.template ) }&canvas=edit` );
		await page.waitForFunction( () => window.wp?.data?.select( 'core/block-editor' )?.getBlocks().length );
		const siteWelcome = page.getByRole( 'dialog', { name: /welcome to the site editor/i } );
		if ( await siteWelcome.waitFor( { state: 'visible', timeout: 2500 } ).then( () => true, () => false ) ) {
			await siteWelcome.getByRole( 'button', { name: 'Get started', exact: true } ).click();
		}
		await insert( page, 'Tabs', tabs );
		await page.evaluate( () => window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock() );
		await insert( page, 'Accordion', accordion );
		await expect.poll( async () => ( await inspect( page ) ).map( ( item ) => item.children.length ) ).toEqual( [ 2, 2 ] );
		await page.screenshot( { path: testInfo.outputPath( 'nested-site-editor.png' ) } );
		expect( errors ).toEqual( [] );
		expect( messages ).toEqual( [] );
		expect( failures ).toEqual( [] );
	} finally {
		fs.writeFileSync( testInfo.outputPath( 'nested-diagnostics.json' ), JSON.stringify( { errors, messages, failures }, null, 2 ) );
		await touchVisitor.close();
		await staticVisitor.close();
		await visitor.close();
	}
} );

test( 'migrates historical tabs and preserves editing history', async ( { page } ) => {
	const id = Number( process.env.BLOCKOVA_E2E_LEGACY );
	const invalid = [];
	page.on( 'console', ( message ) => {
		if ( /block validation|unexpected or invalid content/i.test( message.text() ) ) invalid.push( message.text() );
	} );
	await login( page );
	await editPage( page, id );
	await expect.poll( async () => ( await inspect( page ) )[ 0 ]?.children.map( ( item ) => item.attrs.label ) )
		.toEqual( [ 'Historical overview', 'Historical details' ] );
	const [ original ] = await inspect( page );
	expect( original.attrs.defaultIndex ).toBe( 1 );
	expect( original.children.map( ( item ) => item.names.length ) ).toEqual( [ 2, 1 ] );
	await page.evaluate( ( item ) => window.wp.data.dispatch( 'core/block-editor' ).selectBlock( item ), original.children[ 0 ].id );
	const label = page.frameLocator( 'iframe[name="editor-canvas"]' ).getByLabel( 'Tab label', { exact: true } );
	await label.fill( 'Migrated overview' );
	await label.press( 'Tab' );
	const getLabel = async () => ( await inspect( page ) )[ 0 ]?.children[ 0 ].attrs.label;
	await expect.poll( getLabel ).toBe( 'Migrated overview' );
	await page.getByRole( 'button', { name: 'Undo', exact: true } ).click();
	await expect.poll( getLabel ).toBe( 'Historical overview' );
	await page.getByRole( 'button', { name: 'Redo', exact: true } ).click();
	await expect.poll( getLabel ).toBe( 'Migrated overview' );
	await publish( page );
	const saved = await page.evaluate( ( postId ) => window.wp.apiFetch( { path: `/wp/v2/pages/${ postId }?context=edit` } ), id );
	expect( saved.content.raw ).toContain( '<h3 class="blockova-tab-item__label">Migrated overview</h3>' );
	expect( saved.content.raw ).toContain( 'Legacy panel prose with <strong>original emphasis</strong>.' );
	expect( saved.content.raw.match( /A second paragraph remains in the first panel\./g ) ).toHaveLength( 1 );
	expect( saved.content.raw.match( /The previously selected panel keeps its content\./g ) ).toHaveLength( 1 );
	await editPage( page, id );
	await expect.poll( getLabel ).toBe( 'Migrated overview' );
	expect( invalid ).toEqual( [] );
} );

test( 'reactivated nested content opens without recovery', async ( { page } ) => {
	const fixture = JSON.parse( process.env.BLOCKOVA_E2E_NESTED );
	const invalid = [];
	page.on( 'console', ( message ) => { if ( /block validation|unexpected or invalid content/i.test( message.text() ) ) invalid.push( message.text() ); } );
	await login( page );
	await editPage( page, fixture.page );
	await expect.poll( async () => ( await inspect( page ) ).length ).toBe( 4 );
	for ( const item of await inspect( page ) ) {
		expect( item.children ).toHaveLength( 2 );
		expect( item.children[ 0 ].names ).toEqual( [ 'core/paragraph', 'core/group' ] );
	}
	expect( invalid ).toEqual( [] );
} );
