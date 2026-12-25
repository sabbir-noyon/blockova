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
		const expected = {
			perPage: 6,
			orderBy: 'date',
			order: 'desc',
			showImage: true,
			showDate: true,
			showExcerpt: true,
		};
		expect( normalizeAttributes( {} ) ).toEqual( expected );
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

		expect( previewPath( settings ) ).toBe(
			'/blockova/v1/query-grid-preview?perPage=3&orderBy=title&order=asc'
		);
		expect( previewPath( withHiddenImage ) ).toBe( previewPath( settings ) );
	} );
} );
