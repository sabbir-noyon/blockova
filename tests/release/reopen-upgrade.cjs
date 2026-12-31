const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { chromium, expect } = require( '@playwright/test' );

const baseURL = process.env.BLOCKOVA_E2E_URL;
const executablePath = process.env.BLOCKOVA_E2E_CHROME;
const password = process.env.BLOCKOVA_E2E_ADMIN_PASSWORD;
const casesPath = process.argv[ 2 ];
const prepare = process.argv[ 3 ] === '--prepare';
if ( ! /^http:\/\/127\.0\.0\.1:\d+$/.test( baseURL || '' ) || ! executablePath || ! password || ! casesPath ) {
	throw new Error( 'Run upgrade verification only through the isolated WordPress runner.' );
}

const families = {
	query: [ 'query-grid' ],
	collection: [ 'content-collection' ],
	nested: [ 'accordion', 'accordion-item', 'tabs', 'tab-item' ],
	resource: [ 'resource-library' ],
	legacy: [ 'tabs', 'tab-item' ],
};

async function inspectEditor( page, ids ) {
	return page.evaluate( ( names ) => {
		const store = window.wp.data.select( 'core/block-editor' );
		const occurrences = {};
		const invalid = [];
		function inspect( entries ) {
			for ( const block of entries ) {
				if ( block.name.startsWith( 'blockova/' ) ) {
					const name = block.name.slice( 'blockova/'.length );
					if ( ! block.isValid ) {
						invalid.push( name );
					}
					if ( names.includes( name ) ) {
						( occurrences[ name ] ||= [] ).push( block.attributes );
					}
				}
				inspect( block.innerBlocks );
			}
		}
		inspect( store.getBlocks() );
		return { occurrences, invalid };
	}, ids );
}

async function reopen( page, id ) {
	await page.goto( `/wp-admin/post.php?post=${ id }&action=edit`, { waitUntil: 'domcontentloaded' } );
	await page.waitForFunction( ( expected ) => Number( window.wp?.data?.select( 'core/editor' )?.getCurrentPostId() ) === expected, id );
	const welcome = page.getByRole( 'dialog', { name: /welcome to the (?:block )?editor/i } );
	if ( await welcome.waitFor( { state: 'visible', timeout: 1800 } ).then( () => true, () => false ) ) {
		await welcome.getByRole( 'button', { name: /close/i } ).click();
	}
}

async function prepareAcceptedContent( page, cases ) {
	const editorial = JSON.parse( process.env.BLOCKOVA_E2E_EDITORIAL );
	const resource = JSON.parse( process.env.BLOCKOVA_E2E_RESOURCE );
	const selected = [ editorial.posts.Charlie, editorial.posts.Alpha, editorial.posts.Bravo ];
	await reopen( page, cases.query );
	await page.waitForFunction( () => window.wp?.blocks?.getBlockType( 'blockova/tab-item' ) );
	const prepared = await page.evaluate( async ( fixture ) => {
		const { createBlock, serialize, parse } = window.wp.blocks;
		const makeBlock = ( name, attributes, innerBlocks ) => createBlock( `blockova/${ name }`, attributes, innerBlocks );
		const paragraph = ( content ) => createBlock( 'core/paragraph', { content } );
		const rich = ( content ) => [ paragraph( content ), createBlock( 'core/group', {}, [ paragraph( 'Keep this rich nested content.' ) ] ) ];
		const grid = ( attributes = {} ) => makeBlock( 'query-grid', { postType: 'blockova_fixture', perPage: 3, ...attributes } );
		const accordion = ( exclusive ) => makeBlock( 'accordion', { exclusive }, [
			makeBlock( 'accordion-item', { title: 'First disclosure', initiallyOpen: true }, rich( 'Accordion rich content survives.' ) ),
			makeBlock( 'accordion-item', { title: 'Second disclosure' }, rich( 'The second disclosure is preserved.' ) ),
		] );
		const tabs = ( defaultIndex ) => makeBlock( 'tabs', { defaultIndex, tabListLabel: 'Reading routes' }, [
			makeBlock( 'tab-item', { label: 'First panel' }, rich( 'First panel content survives.' ) ),
			makeBlock( 'tab-item', { label: 'Second panel' }, rich( 'Second panel content survives.' ) ),
		] );
		const library = ( searchLabel ) => makeBlock( 'resource-library', {
			postType: 'blockova_resource', taxonomy: 'blockova_resource_topic', termIds: fixture.terms,
			orderBy: 'title', order: 'asc', perPage: 2, searchLabel,
		} );
		const plan = {
			query: [ grid( { columnsDesktop: 3, columnsTablet: 2, columnsMobile: 1, style: {
				color: { text: '#193b30' }, spacing: { padding: { top: '16px' } },
			} } ), grid( { columnsDesktop: 2 } ) ],
			collection: [ grid(), makeBlock( 'content-collection', { selectedIds: fixture.selected, layout: 'list' } ) ],
			nested: [ accordion( false ), tabs( 0 ), accordion( true ), tabs( 1 ) ],
			resource: [ library( 'Find a resource' ), library( 'Search the reading room' ) ],
		};
		const persisted = [];
		const valid = ( blocks ) => blocks.every( ( block ) => block.isValid && valid( block.innerBlocks ) );
		for ( const [ key, blocks ] of Object.entries( plan ) ) {
			const content = serialize( blocks );
			if ( ! valid( parse( content ) ) ) {
				throw new Error( `Accepted Gutenberg runtime generated invalid content for ${ key }.` );
			}
			const saved = await window.wp.apiFetch( {
				path: `/wp/v2/pages/${ fixture.cases[ key ] }?context=edit`,
				method: 'POST',
				data: { status: 'publish', content },
			} );
			if ( saved.status !== 'publish' || saved.content.raw !== content ) {
				throw new Error( `Accepted WordPress runtime did not persist ${ key }.` );
			}
			persisted.push( key );
		}
		return persisted;
	}, { cases, selected, terms: resource.terms.slice( 0, 2 ) } );
	expect( prepared ).toEqual( [ 'query', 'collection', 'nested', 'resource' ] );
	console.log( 'Accepted G5 Gutenberg serialized and published all seven block types through the native REST API.' );
}

async function verify() {
	const cases = JSON.parse( fs.readFileSync( casesPath, 'utf8' ) );
	const browser = await chromium.launch( { executablePath } );
	try {
		const editor = await browser.newPage( { baseURL, viewport: { width: 1440, height: 900 } } );
		const visitor = await browser.newPage( { baseURL } );
		const validationMessages = [];
		editor.on( 'console', ( message ) => {
			if ( /block validation|unexpected or invalid content/i.test( message.text() ) ) {
				validationMessages.push( message.text() );
			}
		} );
		await editor.request.get( '/wp-login.php' );
		const login = await editor.request.post( '/wp-login.php', {
			form: { log: 'blockova_test', pwd: password, testcookie: '1' },
			maxRedirects: 0,
		} );
		expect( login.status() ).toBe( 302 );
		if ( prepare ) {
			await prepareAcceptedContent( editor, cases );
			return;
		}
		for ( const [ key, names ] of Object.entries( families ) ) {
			const id = cases[ key ];
			expect( Number.isSafeInteger( id ) && id > 0 ).toBe( true );
			await reopen( editor, id );
			await expect.poll( async () => Object.keys( ( await inspectEditor( editor, names ) ).occurrences ).sort() ).toEqual( names.toSorted() );
			const before = await inspectEditor( editor, names );
			expect( before.invalid ).toEqual( [] );
			if ( key === 'query' ) {
				expect( before.occurrences[ 'query-grid' ].length ).toBeGreaterThan( 1 );
			}
			if ( key === 'legacy' ) {
				expect( before.occurrences.tabs[ 0 ].defaultIndex ).toBe( 1 );
				expect( before.occurrences[ 'tab-item' ].map( ( child ) => child.label ) ).toEqual( [ 'Historical overview', 'Historical details' ] );
			}
			const input = editor.frameLocator( 'iframe[name="editor-canvas"]' ).locator( '.editor-post-title__input' );
			const checkedTitle = `Upgrade checked: ${ key }`;
			await input.fill( checkedTitle );
			await expect.poll( () => editor.evaluate( () => window.wp.data.select( 'core/editor' ).getEditedPostAttribute( 'title' ) ) ).toBe( checkedTitle );
			const save = editor.getByRole( 'button', { name: /^(save|update|save draft)$/i } ).first();
			await save.click();
			await expect.poll( () => editor.evaluate( () => {
				const store = window.wp.data.select( 'core/editor' );
				return store.isSavingPost() || store.isEditedPostDirty();
			} ) ).toBe( false );
			await reopen( editor, id );
			await expect( input ).toHaveText( checkedTitle );
			expect( await inspectEditor( editor, names ) ).toEqual( before );
			await editor.screenshot( { path: path.join( path.dirname( casesPath ), `${ key }-reopened.png` ) } );
			if ( key !== 'legacy' ) {
				const response = await visitor.goto( `/?page_id=${ id }`, { waitUntil: 'domcontentloaded' } );
				expect( response.status() ).toBe( 200 );
				for ( const name of names ) {
					await expect( visitor.locator( `.wp-block-blockova-${ name }` ).first() ).toBeAttached();
				}
				await expect( visitor.getByRole( 'heading', { name: checkedTitle } ).first() ).toBeVisible();
				await visitor.screenshot( { path: path.join( path.dirname( casesPath ), `${ key }-frontend.png` ) } );
			}
			console.log( `Verified upgrade, native resave and reopen for ${ key }.` );
		}
		expect( validationMessages ).toEqual( [] );
	} finally {
		await browser.close();
	}
}

verify().catch( ( error ) => {
	console.error( error );
	process.exitCode = 1;
} );
