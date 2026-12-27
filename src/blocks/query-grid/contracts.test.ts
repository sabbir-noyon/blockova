import { describe, expect, it } from '@jest/globals';

import metadata from './block.json';
import { normalizeAttributes, previewPath } from './contracts';

describe( 'Query Grid attributes', () => {
	it( 'matches the serialized block metadata defaults', () => {
		const defaults = Object.fromEntries(
			Object.entries( metadata.attributes ).map( ( [ key, attribute ] ) => [
				key,
				attribute.default,
			] )
		);
		expect( normalizeAttributes( {} ) ).toEqual( defaults );
	} );

	it( 'uses metadata defaults for absent or malformed values', () => {
		const expected = normalizeAttributes( {} );
		expect(
			normalizeAttributes( {
				perPage: '2',
				orderBy: 'meta_value',
				order: 'ASC',
				showImage: 0,
				showDate: false,
				showExcerpt: null,
			} )
		).toEqual( { ...expected, showDate: false } );
	} );

	it( 'clamps integer counts and defaults non-integer counts', () => {
		expect( normalizeAttributes( { perPage: -1 } ).perPage ).toBe( 1 );
		expect( normalizeAttributes( { perPage: 13 } ).perPage ).toBe( 12 );
		expect( normalizeAttributes( { perPage: 3.5 } ).perPage ).toBe( 6 );
	} );

	it( 'keys preview requests by query settings only', () => {
		const settings = normalizeAttributes( {
			perPage: 3,
			orderBy: 'title',
			order: 'asc',
		} );
		const withHiddenImage = { ...settings, showImage: false };

		const query = new URL( previewPath( settings ), 'https://example.test' ).searchParams;
		expect( Object.fromEntries( query ) ).toMatchObject( {
			perPage: '3',
			orderBy: 'title',
			order: 'asc',
			postType: 'post',
			queryMode: 'latest',
		} );
		expect( previewPath( withHiddenImage ) ).toBe( previewPath( settings ) );
	} );

	it( 'sends distinct terms and a current post only for related mode', () => {
		const settings = normalizeAttributes( { taxonomy: 'category', termIds: [ 1, -2, 7, 1 ], queryMode: 'related' } );
		const query = new URL( previewPath( settings, 22 ), 'https://example.test' ).searchParams;
		expect( query.getAll( 'termIds[]' ) ).toEqual( [ '1', '7' ] );
		expect( query.get( 'contextId' ) ).toBe( '22' );
		expect( previewPath( { ...settings, queryMode: 'latest' }, 22 ) ).not.toContain( 'contextId' );
	} );
} );
