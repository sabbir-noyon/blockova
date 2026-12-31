const { test, expect } = require( '@playwright/test' );

const accordion = 'blockova/accordion';
const tabs = 'blockova/tabs';
const resource = 'blockova/resource-library';
const fixtureParagraph = '<!-- wp:paragraph --><p>Editorial verification fixture.</p><!-- /wp:paragraph -->';

const canvas = ( page ) => page.frameLocator( 'iframe[name="editor-canvas"]' );
const block = ( page, id ) => canvas( page ).locator( `[data-block="${ id }"]` );
const api = ( page, options ) => page.evaluate( ( request ) => window.wp.apiFetch( request ), options );

async function login( page ) {
	await page.request.get( '/wp-login.php' );
	const response = await page.request.post( '/wp-login.php', {
		form: { log: 'blockova_test', pwd: process.env.BLOCKOVA_E2E_ADMIN_PASSWORD, testcookie: '1' },
		maxRedirects: 0,
	} );
	expect( response.status() ).toBe( 302 );
}

async function openPost( page, id ) {
	await page.goto( `/wp-admin/post.php?post=${ id }&action=edit` );
	await page.waitForFunction( () => window.wp?.data?.select( 'core/editor' )?.getCurrentPostId() );
	const welcome = page.getByRole( 'dialog', { name: /welcome to the (?:block )?editor/i } );
	if ( await welcome.waitFor( { state: 'visible', timeout: 1800 } ).then( () => true, () => false ) ) {
		await welcome.getByRole( 'button', { name: /close/i } ).click();
	}
}

async function workspace( page ) {
	await login( page );
	await openPost( page, JSON.parse( process.env.BLOCKOVA_E2E_NESTED ).page );
}

async function editDraft( page, title, withTabs = false ) {
	await workspace( page );
	const tabFixture = withTabs ? await page.evaluate( () => {
		const { createBlock, serialize } = window.wp.blocks;
		const tabs = [ 'First tab', 'Second tab' ].map( ( label ) => createBlock( 'blockova/tab-item', { label }, [ createBlock( 'core/paragraph' ) ] ) );
		return serialize( [ createBlock( 'blockova/tabs', {}, tabs ) ] );
	} ) : '';
	const draft = await api( page, { path: '/wp/v2/pages', method: 'POST', data: { title, content: fixtureParagraph + tabFixture, status: 'draft' } } );
	await openPost( page, draft.id );
	return draft;
}

async function insert( page, label, name ) {
	const previousCount = ( await inspect( page, name ) ).length;
	const search = page.getByRole( 'searchbox', { name: /search/i } );
	if ( ! await search.isVisible() ) {
		await page.getByRole( 'button', { name: 'Block Inserter', exact: true } ).click();
	}
	await search.fill( label );
	await page.getByRole( 'option' ).and( page.locator( `.editor-block-list-item-${ name.replace( '/', '-' ) }` ) ).click();
	await expect.poll( () => inspect( page, name ) ).toHaveLength( previousCount + 1 );
	const close = page.getByRole( 'button', { name: 'Close Block Inserter', exact: true } );
	if ( await close.isVisible() ) await close.click();
	await expect( search ).toBeHidden();
}

function inspect( page, name ) {
	return page.evaluate( ( type ) => {
		function snapshot( entry ) {
			return {
				id: entry.clientId,
				name: entry.name,
				valid: entry.isValid,
				attributes: entry.attributes,
				text: entry.attributes.content?.toString(),
				children: entry.innerBlocks.map( snapshot ),
			};
		}
		return ( window.wp?.data?.select( 'core/block-editor' )?.getBlocks() ?? [] ).filter( ( entry ) => ! type || entry.name === type ).map( snapshot );
	}, name );
}

async function select( page, id ) {
	// Select a precisely identified fixture block. Commands such as Duplicate and Copy still use the native UI.
	await page.evaluate( ( clientId ) => window.wp.data.dispatch( 'core/block-editor' ).selectBlock( clientId ), id );
}

async function editorControl( page, role, options ) {
	const main = page.getByRole( role, options ).filter( { visible: true } );
	const framed = canvas( page ).getByRole( role, options ).filter( { visible: true } );
	await expect.poll( async () => await main.count() + await framed.count() ).toBeGreaterThan( 0 );
	return await main.count() ? main.first() : framed.first();
}

async function menuAction( page, command ) {
	const main = page.locator( '.block-editor-block-settings-menu' ).getByRole( 'button', { name: 'Options', exact: true } );
	const framed = canvas( page ).locator( '.block-editor-block-settings-menu' ).getByRole( 'button', { name: 'Options', exact: true } );
	await expect.poll( async () => Number( await main.first().isVisible() ) + Number( await framed.first().isVisible() ) ).toBeGreaterThan( 0 );
	await ( await main.first().isVisible() ? main.first() : framed.first() ).click();
	await ( await editorControl( page, 'menuitem', { name: new RegExp( `^${ command }(?:\\s|$)` ) } ) ).click();
}

async function inspector( page, control ) {
	if ( ! await control.isVisible() ) {
		const settings = page.getByRole( 'button', { name: 'Settings', exact: true } );
		if ( await settings.getAttribute( 'aria-pressed' ) === 'false' ) await settings.click();
		const tab = page.getByRole( 'tab', { name: 'Block', exact: true } );
		if ( await tab.isVisible() ) await tab.click();
	}
	await expect( control ).toBeVisible();
}

test( 'persists native Resource Library edits through the Site Editor and renders the assigned template', async ( { page, browser }, testInfo ) => {
	await workspace( page );
	const fixture = JSON.parse( process.env.BLOCKOVA_E2E_RESOURCE );
	const templateSlug = 'resource-library-editor-verification';
	const template = await api( page, { path: '/wp/v2/templates', method: 'POST', data: {
		slug: templateSlug,
		title: 'Resource Library template verification',
		content: `${ fixtureParagraph }<!-- wp:post-content /-->`,
		status: 'publish',
	} } );
	const destination = await api( page, { path: '/wp/v2/pages', method: 'POST', data: {
		title: 'Resource Library template result', content: '<!-- wp:paragraph --><p>Assigned post content.</p><!-- /wp:paragraph -->',
		status: 'publish', template: templateSlug,
	} } );
	const location = `/wp-admin/site-editor.php?postType=wp_template&postId=${ encodeURIComponent( template.id ) }&canvas=edit`;
	await page.goto( location );
	await page.waitForFunction( () => window.wp?.data?.select( 'core/block-editor' )?.getBlocks().length );
	const welcome = page.getByRole( 'dialog', { name: /welcome to the site editor/i } );
	if ( await welcome.waitFor( { state: 'visible', timeout: 2500 } ).then( () => true, () => false ) ) {
		await welcome.getByRole( 'button', { name: 'Get started', exact: true } ).click();
	}
	await insert( page, 'Resource Library', resource );
	const settings = async () => ( await inspect( page, resource ) )[ 0 ]?.attributes;
	await expect.poll( settings ).toBeDefined();
	const postType = page.getByLabel( 'Post type', { exact: true } );
	await inspector( page, postType );
	await postType.selectOption( 'blockova_resource' );
	await page.getByLabel( 'Taxonomy', { exact: true } ).selectOption( 'blockova_resource_topic' );
	await page.getByLabel( 'Included terms', { exact: true } ).selectOption( fixture.terms.slice( 0, 2 ).map( String ) );
	await page.getByLabel( 'Order by', { exact: true } ).selectOption( 'title' );
	await page.getByLabel( 'Sort direction', { exact: true } ).selectOption( 'asc' );
	await page.getByLabel( 'Results per page', { exact: true } ).selectOption( '2' );
	await page.getByRole( 'button', { name: 'Visitor controls', exact: true } ).click();
	await page.getByLabel( 'Search label', { exact: true } ).fill( 'Find a template resource' );
	const expected = { postType: 'blockova_resource', taxonomy: 'blockova_resource_topic', orderBy: 'title', order: 'asc', perPage: 2, searchLabel: 'Find a template resource' };
	await expect.poll( settings ).toMatchObject( expected );

	const save = page.getByRole( 'button', { name: 'Save', exact: true } );
	await save.first().click();
	const confirm = page.locator( '.editor-entities-saved-states__panel' ).getByRole( 'button', { name: 'Save', exact: true } );
	if ( await confirm.waitFor( { state: 'visible', timeout: 5000 } ).then( () => true, () => false ) ) await confirm.click();
	const savedPath = `/wp/v2/templates/${ template.id }?context=edit`;
	await expect.poll( async () => ( await api( page, { path: savedPath } ) ).content.raw ).toContain( 'Find a template resource' );
	await page.goto( location );
	await expect.poll( settings ).toMatchObject( expected );
	await page.screenshot( { path: testInfo.outputPath( 'resource-template-reopened.png' ) } );

	const visitor = await browser.newContext();
	try {
		const front = await visitor.newPage();
		await front.goto( destination.link );
		await expect( front.getByText( 'Assigned post content.', { exact: true } ) ).toBeVisible();
		const library = front.locator( '.wp-block-blockova-resource-library' );
		await expect( library ).toHaveCount( 1 );
		await expect( library.locator( '.blockova-resource-library__item' ) ).toHaveCount( 2 );
		const search = library.getByRole( 'searchbox', { name: expected.searchLabel } );
		await search.fill( 'Alder' );
		await expect( library.locator( '.blockova-resource-library__title a:visible' ) ).toHaveText( [ /Alder Handbook/ ] );
		await expect( search ).toBeFocused();
	} finally {
		await visitor.close();
	}
} );

test( 'duplicates nested items, preserves their configuration, and pastes an Accordion from the browser clipboard', async ( { page, browser }, testInfo ) => {
	const invalid = [];
	page.on( 'console', ( message ) => {
		if ( /block validation|unexpected or invalid content/i.test( message.text() ) ) invalid.push( message.text() );
	} );
	const draft = await editDraft( page, 'Nested duplication and clipboard verification', true );
	await page.context().grantPermissions( [ 'clipboard-read', 'clipboard-write' ], { origin: process.env.BLOCKOVA_E2E_URL } );
	await insert( page, 'Accordion', accordion );
	const children = async ( name ) => ( await inspect( page, name ) )[ 0 ]?.children ?? [];
	await expect.poll( () => children( accordion ) ).toHaveLength( 2 );
	await expect.poll( () => children( tabs ) ).toHaveLength( 2 );

	for ( const [ name, label, original, duplicate, body ] of [
		[ accordion, 'Item title', 'First disclosure', 'Duplicated disclosure', 'Body preserved in both disclosures.' ],
		[ tabs, 'Tab label', 'First panel', 'Duplicated panel', 'Body preserved in both panels.' ],
	] ) {
		const [ first, second ] = await children( name );
		await select( page, first.id );
		await block( page, first.id ).getByRole( 'textbox', { name: label, exact: true } ).fill( original );
		await block( page, first.children[ 0 ].id ).fill( body );
		await select( page, first.id );
		await menuAction( page, 'Duplicate' );
		await expect.poll( () => children( name ) ).toHaveLength( 3 );
		const [ originalItem, duplicatedItem, last ] = await children( name );
		expect( [ originalItem.id, last.id ] ).toEqual( [ first.id, second.id ] );
		expect( new Set( ( await children( name ) ).map( ( item ) => item.id ) ).size ).toBe( 3 );
		expect( duplicatedItem.children[ 0 ].id ).not.toBe( originalItem.children[ 0 ].id );
		expect( duplicatedItem.children[ 0 ].text ).toBe( body );
		await select( page, duplicatedItem.id );
		await block( page, duplicatedItem.id ).getByRole( 'textbox', { name: label, exact: true } ).fill( duplicate );
		const key = name === accordion ? 'title' : 'label';
		await expect.poll( async () => ( await children( name ) ).slice( 0, 2 ).map( ( item ) => item.attributes[ key ] ) ).toEqual( [ original, duplicate ] );
	}

	const [ source ] = await inspect( page, accordion );
	await select( page, source.id );
	await menuAction( page, 'Copy' );
	await expect.poll( () => page.evaluate( () => navigator.clipboard.readText() ) ).toContain( '<!-- wp:blockova/accordion' );
	const paragraphs = () => inspect( page, 'core/paragraph' );
	const [ intro ] = await paragraphs();
	const introBlock = block( page, intro.id );
	await introBlock.press( 'End' );
	await introBlock.press( 'Enter' );
	await expect.poll( paragraphs ).toHaveLength( 2 );
	const [ , destination ] = await paragraphs();
	await block( page, destination.id ).press( 'Control+v' );
	await expect.poll( () => inspect( page, accordion ) ).toHaveLength( 2 );
	const pasted = ( await inspect( page, accordion ) ).find( ( item ) => item.id !== source.id );
	expect( pasted.children.map( ( item ) => item.attributes.title ) ).toEqual( source.children.map( ( item ) => item.attributes.title ) );
	expect( pasted.children.slice( 0, 2 ).map( ( item ) => item.children[ 0 ].text ) ).toEqual( Array( 2 ).fill( 'Body preserved in both disclosures.' ) );
	expect( new Set( [ ...source.children, ...pasted.children ].map( ( item ) => item.id ) ).size ).toBe( 6 );

	await page.getByRole( 'button', { name: 'Publish', exact: true } ).first().click();
	const confirm = page.locator( '.editor-post-publish-panel' ).getByRole( 'button', { name: 'Publish', exact: true } );
	if ( await confirm.waitFor( { state: 'visible', timeout: 2500 } ).then( () => true, () => false ) ) await confirm.click();
	const saved = () => api( page, { path: `/wp/v2/pages/${ draft.id }?context=edit` } );
	await expect.poll( async () => ( await saved() ).status ).toBe( 'publish' );
	const published = await saved();
	await openPost( page, draft.id );
	await expect.poll( async () => ( await inspect( page, accordion ) ).map( ( entry ) => entry.children.length ) ).toEqual( [ 3, 3 ] );
	await expect.poll( async () => ( await children( tabs ) ).map( ( item ) => item.attributes.label ) ).toEqual( [ 'First panel', 'Duplicated panel', 'Second tab' ] );
	const nested = [ ...await inspect( page, accordion ), ...await inspect( page, tabs ) ];
	expect( nested.every( ( root ) => root.valid && root.children.every( ( item ) => item.valid ) ) ).toBe( true );
	expect( invalid ).toEqual( [] );
	await page.screenshot( { path: testInfo.outputPath( 'nested-duplication-reopened.png' ) } );

	const viewer = await browser.newContext();
	try {
		const front = await viewer.newPage();
		await front.goto( published.link );
		await expect( front.locator( '.wp-block-blockova-accordion > details' ) ).toHaveCount( 6 );
		await expect( front.getByRole( 'tab' ) ).toHaveCount( 3 );
		const relationships = await front.getByRole( 'tab' ).evaluateAll( ( items ) => items.map( ( tab ) => ( {
			id: tab.id,
			panel: tab.getAttribute( 'aria-controls' ),
			labelledBy: document.getElementById( tab.getAttribute( 'aria-controls' ) )?.getAttribute( 'aria-labelledby' ),
		} ) ) );
		expect( new Set( relationships.flatMap( ( item ) => [ item.id, item.panel ] ) ).size ).toBe( 6 );
		expect( relationships.every( ( item ) => item.panel && item.id && item.labelledBy === item.id ) ).toBe( true );
	} finally {
		await viewer.close();
	}
} );

test( 'undoes and redoes Accordion edits and reaches nested controls at tablet and mobile widths', async ( { page }, testInfo ) => {
	await editDraft( page, 'Accordion history and narrow editor verification' );
	await insert( page, 'Accordion', accordion );
	const parent = async () => ( await inspect( page, accordion ) )[ 0 ];
	const items = async () => ( await parent() )?.children ?? [];
	await expect.poll( items ).toHaveLength( 2 );
	const [ first, second ] = await items();
	const title = block( page, first.id ).getByRole( 'textbox', { name: 'Item title', exact: true } );
	const body = block( page, first.children[ 0 ].id );
	const firstTitle = async () => ( await items() )[ 0 ]?.attributes.title;
	const firstText = async () => ( await items() )[ 0 ]?.children[ 0 ]?.text ?? '';
	const itemOrder = async () => ( await items() ).map( ( item ) => item.id );
	const undoRedo = async ( inspectChange, before, after ) => {
		await expect.poll( inspectChange ).toEqual( after );
		await page.getByRole( 'button', { name: 'Undo', exact: true } ).click();
		await expect.poll( inspectChange ).toEqual( before );
		await page.getByRole( 'button', { name: 'Redo', exact: true } ).click();
		await expect.poll( inspectChange ).toEqual( after );
	};

	await title.fill( 'Revised disclosure' );
	await undoRedo( firstTitle, first.attributes.title, 'Revised disclosure' );
	await body.fill( 'A real nested paragraph.' );
	await undoRedo( firstText, '', 'A real nested paragraph.' );

	await select( page, first.id );
	await menuAction( page, 'Duplicate' );
	await expect.poll( items ).toHaveLength( 3 );
	const expanded = await itemOrder();
	await undoRedo( itemOrder, [ first.id, second.id ], expanded );
	await select( page, expanded[ 1 ] );
	await menuAction( page, 'Delete' );
	await undoRedo( itemOrder, expanded, [ first.id, second.id ] );

	await select( page, second.id );
	await ( await editorControl( page, 'button', { name: 'Move up', exact: true } ) ).click();
	await undoRedo( itemOrder, [ first.id, second.id ], [ second.id, first.id ] );

	await select( page, ( await parent() ).id );
	const exclusive = page.getByLabel( 'Exclusive opening', { exact: true } );
	await inspector( page, exclusive );
	await exclusive.click();
	await undoRedo( async () => ( await parent() ).attributes.exclusive, false, true );

	for ( const width of [ 768, 390 ] ) {
		await page.setViewportSize( { width, height: 850 } );
		const closeSettings = page.getByRole( 'button', { name: 'Close Settings', exact: true } );
		if ( await closeSettings.isVisible() ) await closeSettings.click();
		await title.click();
		await title.fill( `Disclosure edited at ${ width } pixels` );
		await expect( title ).toBeFocused();
		await expect.poll( async () => ( await items() )[ 1 ].attributes.title ).toBe( `Disclosure edited at ${ width } pixels` );
		await body.fill( `Nested text edited at ${ width } pixels.` );
		await expect.poll( async () => ( await items() )[ 1 ].children[ 0 ].text ).toBe( `Nested text edited at ${ width } pixels.` );
		await title.click();
		const opens = page.getByLabel( 'Initially open', { exact: true } );
		await inspector( page, opens );
		await expect( opens ).toBeEnabled();
		await opens.click();
		await expect.poll( async () => ( await items() )[ 1 ].attributes.initiallyOpen ).toBe( width === 390 );
		await page.screenshot( { path: testInfo.outputPath( `nested-editor-${ width }px.png` ) } );
	}
} );
