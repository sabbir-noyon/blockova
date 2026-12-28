import { describe, expect, it } from '@jest/globals';

import { followDefaultItem, normalizeDefaultIndex, normalizeLabel } from './contracts';

describe( 'Tabs attributes', () => {
	it( 'bounds the default index and handles an empty block', () => {
		expect( normalizeDefaultIndex( 12, 3 ) ).toBe( 2 );
		expect( normalizeDefaultIndex( 12, 0 ) ).toBe( 0 );
		expect( normalizeDefaultIndex( 1200 ) ).toBe( 999 );
		expect( normalizeDefaultIndex( -7 ) ).toBe( 0 );
		expect( normalizeDefaultIndex( 1.5 ) ).toBe( 0 );
		expect( normalizeDefaultIndex( '1' ) ).toBe( 0 );
	} );

	it( 'follows an existing child and selects the nearest surviving position when it is removed', () => {
		expect( followDefaultItem( [ 'a', 'b', 'c' ], [ 'b', 'c', 'a' ], 1 ) ).toBe( 0 );
		expect( followDefaultItem( [ 'a', 'b', 'c' ], [ 'a', 'c' ], 1 ) ).toBe( 1 );
		expect( followDefaultItem( [ 'a', 'b', 'c' ], [ 'a', 'b' ], 2 ) ).toBe( 1 );
		expect( followDefaultItem( [ 'a' ], [], 0 ) ).toBe( 0 );
	} );

	it( 'trims whitespace and caps text without splitting a Unicode code point', () => {
		expect( normalizeLabel( '  Longer \n  tab text  ' ) ).toBe( 'Longer tab text' );
		expect( normalizeLabel( { label: 'Bad' } ) ).toBe( '' );
		expect( normalizeLabel( 'a'.repeat( 119 ) + '💡b' ) ).toBe( 'a'.repeat( 119 ) + '💡' );
	} );
} );
