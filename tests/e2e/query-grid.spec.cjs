const { test, expect } = require( '@playwright/test' );
const { writeFile } = require( 'node:fs/promises' );

const blockName = 'blockova/query-grid';
const grid = '.wp-block-blockova-query-grid';
const titles = '.blockova-query-grid__title';
const previewPath = '/blockova/v1/query-grid-preview';

function isPreview( urlString ) {
	const url = new URL( urlString );
	return (
		url.pathname.endsWith( previewPath ) ||
		url.searchParams.get( 'rest_route' ) === previewPath
	);
}

function editorCanvas( page ) {
	return page.frameLocator( 'iframe[name="editor-canvas"]' );
}

async function getAttributes( page ) {
	return page.evaluate( ( name ) => {
		return window.wp.data
			.select( 'core/block-editor' )
			.getBlocks()
			.filter( ( block ) => block.name === name )
			.map( ( block ) => block.attributes );
	}, blockName );
}

async function enterEditor( page, id ) {
	await page.goto( '/wp-admin/post.php?post=' + id + '&action=edit' );
	await page.waitForFunction(
		() => !! window.wp?.data?.select( 'core/editor' )?.getCurrentPostId()
	);
	const welcome = page.getByRole( 'dialog', {
		name: /welcome to the (?:block )?editor/i,
	} );
	// WordPress shows this on a fresh user's first editor visit.
	const guideOpened = await welcome
		.waitFor( { state: 'visible', timeout: 1600 } )
		.then( () => true, () => false );
	if ( guideOpened ) {
		await welcome.getByRole( 'button', { name: /close/i } ).click();
	}
}

async function insertGrid( page, count ) {
	const inserter = page.getByRole( 'button', {
		name: 'Block Inserter',
		exact: true,
	} );
	const search = page.getByRole( 'searchbox', { name: /search/i } );
	if ( ! ( await search.isVisible() ) ) {
		await inserter.click();
	}
	await search.fill( 'Query Grid' );
	await page
		.getByRole( 'option', { name: /query grid/i } )
		.click();
	await expect.poll( async () => ( await getAttributes( page ) ).length ).toBe(
		count
	);
	const closeInserter = page.getByRole( 'button', {
		name: 'Close Block Inserter',
		exact: true,
	} );
	if ( await closeInserter.isVisible() ) {
		await closeInserter.click();
	}
}

async function ensureInspector( page ) {
	const count = page.getByLabel( 'Posts to show', { exact: true } );
	if ( ! ( await count.isVisible() ) ) {
		const settings = page.getByRole( 'button', {
			name: 'Settings',
			exact: true,
		} );
		if ( ( await settings.getAttribute( 'aria-pressed' ) ) === 'false' ) {
			await settings.click();
		}
		const blockSettings = page.getByRole( 'tab', { name: 'Block', exact: true } );
		if ( await blockSettings.isVisible() ) {
			await blockSettings.click();
		}
	}
	await expect( count ).toBeVisible();
	return count;
}

async function apiFetch( page, request ) {
	return page.evaluate( ( options ) => window.wp.apiFetch( options ), request );
}

async function createPost( page, title, status, date, password = '' ) {
	return apiFetch( page, {
		path: '/wp/v2/posts',
		method: 'POST',
		data: {
			title,
			status,
			date,
			password,
			content: '<!-- wp:paragraph --><p>Visible content excerpt.</p><!-- /wp:paragraph -->',
		},
	} );
}

test( 'edits and publishes independent public Query Grids', async ( { page, browser }, testInfo ) => {
	const pageId = Number( process.env.BLOCKOVA_E2E_POST_ID );
	const password = process.env.BLOCKOVA_E2E_ADMIN_PASSWORD;
	expect( pageId ).toBeGreaterThan( 0 );
	expect( Boolean( password ) ).toBe( true );
	const pageErrors = [];
	const validationMessages = [];
	const consoleErrors = [];
	const intentionalConsoleErrors = [];
	const networkErrors = [];
	const abortedRequests = [];
	const previewResponses = [];
	const origin = process.env.BLOCKOVA_E2E_URL;
	function observe( observedPage ) {
		observedPage.on( 'pageerror', ( error ) => pageErrors.push( error.message ) );
		observedPage.on( 'console', ( message ) => {
			const text = message.text();
			if ( /block validation|unexpected or invalid content/i.test( text ) ) {
				validationMessages.push( text );
			}
			if ( message.type() === 'error' ) {
				const source = message.location().url;
				if (
					/^Failed to load resource:.*\b503\b/.test( text ) &&
					( ! source || isPreview( source ) )
				) {
					intentionalConsoleErrors.push( text );
				} else {
					consoleErrors.push( text );
				}
			}
		} );
		observedPage.on( 'response', ( response ) => {
			const url = new URL( response.url() );
			const status = response.status();
			const preview = isPreview( url.href );
			if ( preview ) {
				previewResponses.push( status );
			}
			if ( url.origin === origin && status >= 400 && ! ( preview && status === 503 ) ) {
				networkErrors.push( [ status, url.pathname ] );
			}
		} );
		observedPage.on( 'requestfailed', ( request ) => {
			const url = new URL( request.url() );
			const reason = request.failure()?.errorText;
			if ( url.origin === origin ) {
				if ( reason === 'net::ERR_ABORTED' ) {
					abortedRequests.push( url.pathname );
				} else {
					networkErrors.push( [ reason, url.pathname ] );
				}
			}
		} );
	}
	observe( page );

	await test.step( 'Open a real editor and discover the block', async () => {
		await page.request.get( '/wp-login.php' );
		const login = await page.request.post( '/wp-login.php', {
			form: { log: 'blockova_test', pwd: password, testcookie: '1' },
			maxRedirects: 0,
		} );
		expect( login.status() ).toBe( 302 );
		await enterEditor( page, pageId );
		expect(
			await page.evaluate(
				( name ) => window.wp.blocks.getBlockType( name ).category,
				blockName
			)
		).toBe( 'blockova' );
		let releasePreview;
		const loading = new Promise( ( resolve ) => {
			releasePreview = resolve;
		} );
		await page.route(
			( url ) => isPreview( url.href ),
			async ( route ) => {
				await loading;
				await route.continue();
			},
			{ times: 1 }
		);
		try {
			await insertGrid( page, 1 );
			await expect(
				editorCanvas( page ).getByText( 'Loading posts…', { exact: true } )
			).toBeVisible();
		} finally {
			releasePreview();
		}
		await expect(
			editorCanvas( page ).getByText( 'No published posts to display.', {
				exact: true,
			} )
		).toBeVisible();
	} );

	let publishedAlpha;
	await test.step( 'Recover from a failed preview and omit hidden fixtures', async () => {
		publishedAlpha = await createPost( page, 'QA Alpha', 'publish', '2025-05-10T12:00:00' );
		await createPost( page, 'QA Bravo', 'publish', '2025-05-11T12:00:00' );
		await createPost( page, 'QA Charlie', 'publish', '2025-05-12T12:00:00' );
		await createPost( page, 'QA Draft', 'draft', '2025-05-15T12:00:00' );
		await createPost( page, 'QA Private', 'private', '2025-05-15T12:00:00' );
		await createPost( page, 'QA Protected', 'publish', '2025-05-15T12:00:00', 'fixture-only' );

		const count = await ensureInspector( page );
		await page.route(
			( url ) => isPreview( url.href ),
			( route ) => route.fulfill( {
				status: 503,
				json: { code: 'test_unavailable', message: 'Injected recoverable error' },
			} ),
			{ times: 1 }
		);
		await count.selectOption( '2' );
		const canvas = editorCanvas( page );
		await expect(
			canvas.getByText( 'The preview could not be loaded.', { exact: true } )
		).toBeVisible();
		await canvas.getByRole( 'button', { name: 'Retry preview' } ).click();
		await expect( canvas.locator( grid ).first().locator( titles ) ).toHaveText( [
			'QA Charlie',
			'QA Bravo',
		] );
		expect( previewResponses ).toContain( 503 );

		await page.getByLabel( 'Order by', { exact: true } ).selectOption( 'title' );
		await page.getByLabel( 'Sort direction', { exact: true } ).selectOption( 'asc' );
		await page.getByLabel( 'Show date', { exact: true } ).click();
		await expect( canvas.locator( grid ).first().locator( titles ) ).toHaveText( [
			'QA Alpha',
			'QA Bravo',
		] );
		await expect( canvas.locator( grid ).first().locator( 'time' ) ).toHaveCount( 0 );
		await page.screenshot( { path: testInfo.outputPath( 'editor-preview.png' ) } );
	} );

	let publicUrl;
	let savedContent;
	await test.step( 'Save two grids with different settings and reopen', async () => {
		await insertGrid( page, 2 );
		await expect.poll( () => getAttributes( page ) ).toEqual( [
			expect.objectContaining( {
				perPage: 2,
				orderBy: 'title',
				order: 'asc',
				showDate: false,
			} ),
			expect.objectContaining( {
				perPage: 6,
				orderBy: 'date',
				order: 'desc',
				showDate: true,
			} ),
		] );
		const publish = page.getByRole( 'button', { name: 'Publish', exact: true } );
		await publish.first().click();
		const confirm = page
			.locator( '.editor-post-publish-panel' )
			.getByRole( 'button', { name: 'Publish', exact: true } );
		const confirmationOpened = await confirm
			.waitFor( { state: 'visible', timeout: 2500 } )
			.then( () => true, () => false );
		if ( confirmationOpened ) {
			await confirm.click();
		}
		await expect.poll( () => page.evaluate(
			() => {
				const editor = window.wp.data.select( 'core/editor' );
				return editor.getCurrentPost().status === 'publish' && ! editor.isSavingPost();
			}
		) ).toBe( true );
		const saved = await apiFetch( page, {
			path: '/wp/v2/pages/' + pageId + '?context=edit',
		} );
		publicUrl = saved.link;
		expect( new URL( publicUrl ).origin ).toBe( process.env.BLOCKOVA_E2E_URL );
		savedContent = saved.content.raw;
		expect( savedContent.match( /<!-- wp:blockova\/query-grid\b/g ) ).toHaveLength( 2 );
		await enterEditor( page, pageId );
		const grids = editorCanvas( page ).locator( grid );
		await expect( grids.nth( 0 ).locator( titles ) ).toHaveText( [ 'QA Alpha', 'QA Bravo' ] );
		await expect( grids.nth( 1 ).locator( titles ) ).toHaveText( [
			'QA Charlie',
			'QA Bravo',
			'QA Alpha',
		] );
		await grids.first().click();
		await expect( await ensureInspector( page ) ).toHaveValue( '2' );
	} );

	await test.step( 'Render live public data on frontend, including narrow view', async () => {
		const anonymous = await browser.newContext();
		try {
			const frontend = await anonymous.newPage();
			observe( frontend );
			await frontend.goto( publicUrl );
			const grids = frontend.locator( grid );
			await expect( grids ).toHaveCount( 2 );
			await expect( grids.nth( 0 ).locator( titles ) ).toHaveText( [ 'QA Alpha', 'QA Bravo' ] );
			await expect( grids.nth( 1 ).locator( titles ) ).toHaveText( [
				'QA Charlie',
				'QA Bravo',
				'QA Alpha',
			] );
			await expect( grids.first().locator( 'time' ) ).toHaveCount( 0 );
			await expect( grids.last().locator( 'time' ) ).toHaveCount( 3 );
			const sourceAssets = await frontend.evaluate( () => performance
				.getEntriesByType( 'resource' )
				.map( ( entry ) => new URL( entry.name ).pathname )
				.filter( ( path ) => path.includes( '/wp-content/plugins/blockova/' ) ) );
			const inlineStyle = frontend.locator( 'style[id^="blockova-query-grid-view-style"]' );
			const hasLinkedStyle = sourceAssets.some( ( path ) => path.endsWith( '.css' ) );
			expect( hasLinkedStyle || ( await inlineStyle.count() ) > 0 ).toBe( true );
			expect( sourceAssets.some( ( path ) => path.endsWith( '.js' ) ) ).toBe( false );
			await expect( grids.first().locator( 'ul' ) ).toHaveCSS( 'display', 'grid' );

			await apiFetch( page, {
				path: '/wp/v2/posts/' + publishedAlpha.id,
				method: 'POST',
				data: { title: 'QA Alpha revised' },
			} );
			await frontend.reload();
			await expect( grids.first().locator( titles ) ).toHaveText( [ 'QA Alpha revised', 'QA Bravo' ] );
			expect( ( await apiFetch( page, {
				path: '/wp/v2/pages/' + pageId + '?context=edit',
			} ) ).content.raw ).toBe( savedContent );
			const columns = () => grids.last().locator( 'ul' ).evaluate( ( list ) =>
				getComputedStyle( list ).gridTemplateColumns.trim().split( /\s+/ ).length
			);
			const desktopColumns = await columns();
			await frontend.screenshot( { path: testInfo.outputPath( 'published-desktop.png' ) } );
			await frontend.setViewportSize( { width: 390, height: 844 } );
			await expect.poll( () => frontend.evaluate(
				() => document.documentElement.scrollWidth <= window.innerWidth
			) ).toBe( true );
			await expect.poll( columns ).toBeLessThan( desktopColumns );
			await frontend.screenshot( { path: testInfo.outputPath( 'published-narrow.png' ) } );
			const response = await anonymous.request.get(
				new URL( '/wp-json' + previewPath, publicUrl ).href
			);
			expect( [ 401, 403 ] ).toContain( response.status() );
			await frontend.goto( new URL( '/', publicUrl ).href );
			await expect( frontend.locator( grid ) ).toHaveCount( 0 );
			const bareAssets = await frontend.evaluate( () => performance
				.getEntriesByType( 'resource' )
				.map( ( entry ) => new URL( entry.name ).pathname )
				.filter( ( path ) => path.includes( '/wp-content/plugins/blockova/' ) ) );
			expect( bareAssets ).toEqual( [] );
			await expect( inlineStyle ).toHaveCount( 0 );
		} finally {
			await anonymous.close();
		}
	} );

	const diagnostics = {
		browser: browser.version(),
		pageErrors,
		consoleErrors,
		intentionalConsoleErrors,
		validationMessages,
		networkErrors,
		abortedRequests,
		previewResponses,
	};
	const diagnosticsPath = testInfo.outputPath( 'browser-diagnostics.json' );
	await writeFile( diagnosticsPath, JSON.stringify( diagnostics, null, 2 ) + '\n' );
	await testInfo.attach( 'browser-diagnostics', {
		path: diagnosticsPath,
		contentType: 'application/json',
	} );
	console.log( JSON.stringify( diagnostics ) );
	expect( networkErrors ).toEqual( [] );
	expect( pageErrors ).toEqual( [] );
	expect( consoleErrors ).toEqual( [] );
	expect( validationMessages ).toEqual( [] );
	expect( previewResponses.filter( ( status ) => status >= 400 ) ).toEqual( [ 503 ] );
} );
