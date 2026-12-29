import { expect, it } from '@jest/globals';
import metadata from './block.json';
import { initialTermFor, normalizeAttributes, optionsPath, previewPath } from './editor-contracts';

function query( path: string ): URLSearchParams {
	return new URL( path, 'https://example.test' ).searchParams;
}

it( 'agrees with every default in the registered block metadata', () => {
	const defaults = Object.fromEntries( Object.entries( metadata.attributes ).map( ( [ key, definition ] ) =>
		[ key, definition.default ]
	) );
	expect( normalizeAttributes( {} ) ).toEqual( defaults );
} );

it( 'bounds saved settings and clears terms when their taxonomy is missing', () => {
	const settings = normalizeAttributes( {
		postType: 'a'.repeat( 21 ),
		taxonomy: 'invalid taxonomy',
		termIds: [ 1, 2 ],
		initialTerm: 1,
		perPage: 200,
		showSearch: false,
		showPagination: 'false',
		columnsMobile: -9,
		searchLabel: '📚'.repeat( 110 ),
		searchPlaceholder: '  Find\tguides  ',
	} );
	expect( settings ).toMatchObject( {
		postType: 'post', taxonomy: '', termIds: [], initialTerm: 0, perPage: 12,
		showSearch: false, showPagination: true, columnsMobile: 1,
		searchLabel: '📚'.repeat( 100 ), searchPlaceholder: 'Find guides',
	} );
} );

it( 'previews the configured initial term or the entire fixed term scope', () => {
	const settings = normalizeAttributes( {
		taxonomy: 'category', termIds: [ 3, 5, 5, -1 ], initialTerm: 5,
		showFilters: false, orderBy: 'title', order: 'asc',
	} );
	expect( settings.termIds ).toEqual( [ 3, 5 ] );
	expect( query( previewPath( settings ) ).getAll( 'termIds[]' ) ).toEqual( [ '5' ] );
	expect( query( previewPath( { ...settings, initialTerm: 0 } ) ).getAll( 'termIds[]' ) ).toEqual( [ '3', '5' ] );
	expect( query( previewPath( settings ) ).get( 'queryMode' ) ).toBe( 'latest' );
	expect( query( previewPath( settings ) ).get( 'orderBy' ) ).toBe( 'title' );
	expect( initialTermFor( 9, settings.termIds ) ).toBe( 0 );
	expect( initialTermFor( Number.MAX_SAFE_INTEGER + 1, [] ) ).toBe( 0 );
} );

it( 'retains the initial selection when searching an unrestricted taxonomy', () => {
	const settings = normalizeAttributes( { taxonomy: 'category', initialTerm: 571 } );
	const params = query( optionsPath( settings, '   Guides\tand notes ' ) );
	expect( params.getAll( 'termIds[]' ) ).toEqual( [ '571' ] );
	expect( params.get( 'search' ) ).toBe( 'Guides and notes' );
	expect( params.get( 'postType' ) ).toBe( 'post' );
} );
