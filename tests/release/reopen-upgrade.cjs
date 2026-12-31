const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { chromium, expect } = require( '@playwright/test' );

const baseURL = process.env.BLOCKOVA_E2E_URL;
const executablePath = process.env.BLOCKOVA_E2E_CHROME;
const password = process.env.BLOCKOVA_E2E_ADMIN_PASSWORD;
const casesPath = process.argv[ 2 ];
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
	await page.goto( `/wp-admin/post.php?post=${ id }&action=edit` );
	await page.waitForFunction( ( expected ) => Number( window.wp?.data?.select( 'core/editor' )?.getCurrentPostId() ) === expected, id );
	const welcome = page.getByRole( 'dialog', { name: /welcome to the (?:block )?editor/i } );
	if ( await welcome.waitFor( { state: 'visible', timeout: 1800 } ).then( () => true, () => false ) ) {
		await welcome.getByRole( 'button', { name: /close/i } ).click();
	}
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
				const response = await visitor.goto( `/?page_id=${ id }` );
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
