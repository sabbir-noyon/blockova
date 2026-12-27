import { describe, expect, it } from '@jest/globals';

import metadata from './block.json';
import { moveSelection, normalizeCollection } from './contracts';

describe( 'Content Collection', () => {
	it( 'matches metadata defaults and saves at most twelve distinct positive IDs', () => {
		const defaults = Object.fromEntries(
			Object.entries( metadata.attributes ).map( ( [ name, value ] ) => [ name, value.default ] )
		);
		expect( normalizeCollection( {} ) ).toEqual( defaults );
		expect( normalizeCollection( { selectedIds: [ 2, -4, '3', 2, 7, ...Array.from( { length: 20 }, ( _, index ) => index + 12 ) ] } ).selectedIds )
			.toEqual( [ 2, 7, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21 ] );
	} );

	it( 'reorders only adjacent items and preserves the input when at a boundary', () => {
		const ids = [ 8, 3, 4 ];
		expect( moveSelection( ids, 2, -1 ) ).toEqual( [ 8, 4, 3 ] );
		expect( moveSelection( ids, 0, -1 ) ).toBe( ids );
		expect( moveSelection( ids, 2, 1 ) ).toBe( ids );
		expect( ids ).toEqual( [ 8, 3, 4 ] );
	} );
} );
