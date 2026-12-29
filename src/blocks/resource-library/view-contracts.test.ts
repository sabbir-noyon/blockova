import { describe, expect, it } from '@jest/globals';

import { decodeResourcePage, normalizeSearch, pageNumbers, resourceHref } from './view-contracts';

const card = {
	id: 1, title: '<strong>Text</strong>', excerpt: 'A public summary', url: 'https://example.com/resource/',
	date: '1 March 2026', dateTime: '2026-03-01T10:00:00+00:00', image: null,
};

describe( 'resource library view contracts', () => {
	it( 'bounds Unicode search and preserves native route and sibling values on local fallback links', () => {
		expect( normalizeSearch( `  alpha\t  beta   ` ) ).toBe( 'alpha beta' );
		expect( normalizeSearch( '🌱'.repeat( 110 ) ) ).toBe( '🌱'.repeat( 100 ) );
		const keys = { nameSearch: 'mine_search', nameTerm: 'mine_term', namePage: 'mine_page', nameRefresh: 'mine_refresh' };
		const base = new URL( 'https://example.com/?page_id=7&sibling_search=manual&mine_page=4' );
		const fallback = new URL( resourceHref( base, keys, { search: 'soil & water', term: '0', page: 1 }, true ) );
		expect( Object.fromEntries( fallback.searchParams ) ).toEqual( {
			page_id: '7', sibling_search: 'manual', mine_search: 'soil & water', mine_term: '0', mine_refresh: '1',
		} );
	} );

	it( 'validates bounded pages, effective page, item uniqueness and safe link schemes', () => {
		const valid = { items: [ card ], page: 100, total: 777, totalPages: 100, accessibleTotal: 600 };
		expect( decodeResourcePage( valid, 6 ) ).toEqual( valid );
		expect( decodeResourcePage( { ...valid, accessibleTotal: 777 }, 6 ) ).toBeNull();
		expect( decodeResourcePage( { ...valid, page: 101 }, 6 ) ).toBeNull();
		expect( decodeResourcePage( { ...valid, items: [ card, card ] }, 6 ) ).toBeNull();
		expect( decodeResourcePage( { ...valid, items: [ { ...card, url: 'javascript:alert(1)' } ] }, 6 ) ).toBeNull();
		expect( decodeResourcePage( { ...valid, items: [ { ...card, url: '/\\other.example/' } ] }, 6 ) ).toBeNull();
		expect( decodeResourcePage( { ...valid, items: [], total: 0, totalPages: 0, accessibleTotal: 0, page: 1 }, 6 ) ).not.toBeNull();
	} );

	it( 'retains safe responsive sources and falls back to the primary image for an unsafe srcset', () => {
		const src = 'https://example.com/image.jpg';
		const srcSet = 'https://example.com/image-300.jpg 300w, https://example.com/image.jpg 600w';
		const image = { src, srcSet, sizes: '100vw', width: 600, height: 400, alt: 'Plants' };
		const valid = { items: [ { ...card, image } ], page: 1, total: 1, totalPages: 1, accessibleTotal: 1 };
		expect( decodeResourcePage( valid, 6 )?.items[ 0 ].image ).toEqual( image );
		const malformed = { ...valid, items: [ { ...card, image: { ...image, srcSet: 'javascript:alert(1) 1x' } } ] };
		expect( decodeResourcePage( malformed, 6 )?.items[ 0 ].image?.srcSet ).toBe( '' );
	} );

	it( 'includes bounded neighboring page choices and both endpoints', () => {
		expect( pageNumbers( 50, 100 ) ).toEqual( [ 1, 48, 49, 50, 51, 52, 100 ] );
		expect( pageNumbers( 1, 3 ) ).toEqual( [ 1, 2, 3 ] );
		expect( pageNumbers( 1, 1 ) ).toEqual( [] );
	} );
} );
