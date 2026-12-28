import { describe, expect, it } from '@jest/globals';
import { accordionLabel } from './label';

describe( 'accordion titles', () => {
	it( 'uses a stable readable label for absent or malformed input', () => {
		expect( accordionLabel( undefined ) ).toBe( 'Accordion item' );
		expect( accordionLabel( '   ' ) ).toBe( 'Accordion item' );
	} );

	it( 'bounds the label without splitting Unicode code points', () => {
		expect( accordionLabel( '🌿'.repeat( 180 ) ) ).toBe( '🌿'.repeat( 160 ) );
	} );

	it( 'preserves authored characters for text serialization', () => {
		expect( accordionLabel( '  <Editorial> & reference  ' ) ).toBe( '<Editorial> & reference' );
	} );
} );
