import type { PublicCard } from '../../shared/editor-content';

export type VisitorQuery = { search: string; term: string; page: number };

export type ResourcePage = {
	items: PublicCard[];
	page: number;
	total: number;
	totalPages: number;
	accessibleTotal: number;
};

export type VisitKeys = {
	nameSearch: string;
	nameTerm: string;
	namePage: string;
	nameRefresh: string;
};

export const searchLimit = 100;
export const pageLimit = 100;

export function normalizeSearch( input: string ): string {
	return Array.from( input ).slice( 0, searchLimit ).join( '' )
		.replace( /[\p{Cc} ]+/gu, ' ' ).replace( /^ +| +$/gu, '' );
}

export function sameQuery( a: VisitorQuery, b: VisitorQuery ): boolean {
	return a.search === b.search && a.term === b.term && a.page === b.page;
}

export function pageNumbers( page: number, totalPages: number ): number[] {
	if ( totalPages < 2 ) {
		return [];
	}
	const nearby = [];
	for ( let number = Math.max( 2, page - 2 ); number < totalPages && number <= page + 2; ++number ) {
		nearby.push( number );
	}
	return [ 1, ...nearby, totalPages ];
}

export function resourceHref( base: URL, keys: VisitKeys, query: VisitorQuery, fresh = false ): string {
	const url = new URL( base );
	const params = url.searchParams;
	params.delete( keys.nameSearch );
	params.delete( keys.namePage );
	params.delete( keys.nameRefresh );
	if ( query.search ) {
		params.set( keys.nameSearch, query.search );
	}
	params.set( keys.nameTerm, query.term );
	if ( query.page > 1 ) {
		params.set( keys.namePage, String( query.page ) );
	}
	if ( fresh ) {
		params.set( keys.nameRefresh, '1' );
	}
	return url.href;
}

function record( value: unknown ): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && ! Array.isArray( value );
}

function integer( value: unknown, lower: number, upper = Number.MAX_SAFE_INTEGER ): value is number {
	return typeof value === 'number' && Number.isSafeInteger( value ) && value >= lower && value <= upper;
}

function webUrl( value: unknown ): value is string {
	if ( typeof value !== 'string' || ! /^(?:https?:\/\/|\/(?![/\\]))/i.test( value ) ||
		/[\u0000-\u0020\u007f]/u.test( value ) ) {
		return false;
	}
	try {
		const url = new URL( value, 'https://blockova.invalid' );
		return !! url.hostname && ! url.username && ! url.password;
	} catch {
		return false;
	}
}

function decodeImage( value: unknown ): PublicCard['image'] | undefined {
	if ( value === null ) {
		return null;
	}
	if ( ! record( value ) || ! webUrl( value.src ) || typeof value.srcSet !== 'string' ||
		typeof value.sizes !== 'string' || ! integer( value.width, 1 ) || ! integer( value.height, 1 ) ||
		typeof value.alt !== 'string' ) {
		return undefined;
	}
	const { src, srcSet, sizes, width, height, alt } = value;
	// A malformed set can fall back to the approved primary image.
	const safeSet = srcSet.split( ',' ).every( ( candidate ) => {
		const [ url, size, extra ] = candidate.trim().split( /\s+/u );
		return webUrl( url ) && /^(?:[1-9]\d*w|(?:\d+(?:\.\d+)?)x)$/u.test( size ?? '' ) && ! extra;
	} );
	return { src, srcSet: safeSet ? srcSet : '', sizes, width, height, alt };
}

function decodeCard( value: unknown ): PublicCard | undefined {
	if ( ! record( value ) || ! integer( value.id, 1 ) || typeof value.title !== 'string' ||
		( value.url !== '' && ! webUrl( value.url ) ) || typeof value.excerpt !== 'string' ||
		typeof value.date !== 'string' || typeof value.dateTime !== 'string' ) {
		return undefined;
	}
	const image = decodeImage( value.image );
	if ( image === undefined ) {
		return undefined;
	}
	const { id, title, url, excerpt, date, dateTime } = value;
	return { id, title, url, excerpt, date, dateTime, image };
}

export function decodeResourcePage( value: unknown, perPage: number ): ResourcePage | null {
	if ( ! integer( perPage, 1, 12 ) || ! record( value ) || ! Array.isArray( value.items ) || value.items.length > perPage ||
		! integer( value.page, 1, pageLimit ) || ! integer( value.total, 0 ) ||
		! integer( value.totalPages, 0, pageLimit ) || ! integer( value.accessibleTotal, 0, pageLimit * perPage ) ) {
		return null;
	}
	const { page, total, totalPages, accessibleTotal } = value;
	if ( totalPages !== Math.min( pageLimit, Math.ceil( total / perPage ) ) ||
		accessibleTotal !== Math.min( total, perPage * pageLimit ) || page > Math.max( 1, totalPages ) ||
		value.items.length > Math.max( 0, accessibleTotal - ( page - 1 ) * perPage ) ) {
		return null;
	}
	const items: PublicCard[] = [];
	const seen = new Set<number>();
	for ( const input of value.items ) {
		const item = decodeCard( input );
		if ( ! item || seen.has( item.id ) ) {
			return null;
		}
		seen.add( item.id );
		items.push( item );
	}
	return { items, page, total, totalPages, accessibleTotal };
}

export function isStaleDescriptor( value: unknown ): boolean {
	return record( value ) && value.code === 'blockova_invalid_descriptor';
}
