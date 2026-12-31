import { getContext, getElement, store, withSyncEvent } from '@wordpress/interactivity';

import { decodeResourcePage, isStaleDescriptor, normalizeSearch, pageNumbers, resourceHref, sameQuery, searchLimit } from './view-contracts';
import type { ResourcePage, VisitKeys, VisitorQuery } from './view-contracts';
import { ResourceRequest } from './view-request';

const namespace = 'blockova/resource-library';
const rootSelector = '[data-wp-interactive="blockova/resource-library"]';
const inputDelay = 300;

type PageLink = {
	number: number;
	label: string;
	ariaLabel: string;
	url: string;
	current: boolean;
	ariaCurrent: 'page' | null;
};

type LibraryContext = ResourcePage & VisitKeys & {
	endpoint: string;
	descriptor: string;
	fallbackUrl: string;
	recoveryUrl: string;
	search: string;
	appliedSearch: string;
	term: string;
	initialTerm: string;
	optionTerm?: string;
	pageLink?: PageLink;
	perPage: number;
	pages: PageLink[];
	countText: string;
	cappedText: string;
	messages: { count: string; capped: string; page: string };
	showPagination: boolean;
	empty: boolean;
	hasPages: boolean;
	loading: boolean;
	error: boolean;
	stale: boolean;
	canRetry: boolean;
	ready: boolean;
};

type Library = {
	root: HTMLElement;
	context: LibraryContext;
	endpoint: URL;
	fallback: URL;
	request: ResourceRequest;
	formatter: Intl.NumberFormat;
	applied: VisitorQuery;
	attempted: VisitorQuery;
};

const instances = new WeakMap<HTMLElement, Library>();

function library(): Library | undefined {
	const root = getElement().ref.closest<HTMLElement>( rootSelector );
	return root ? instances.get( root ) : undefined;
}

function localUrl( value: string ): URL | undefined {
	try {
		const url = new URL( value, window.location.href );
		return url.origin === window.location.origin && ! url.username && ! url.password ? url : undefined;
	} catch {
		return undefined;
	}
}

function formatterFor( document: Document ) {
	try {
		return new Intl.NumberFormat( document.documentElement.lang || undefined );
	} catch {
		return new Intl.NumberFormat();
	}
}

function filters( context: LibraryContext, page = 1 ): VisitorQuery {
	return { search: normalizeSearch( context.search ), term: context.term, page };
}

function setError( context: LibraryContext, stale: boolean ) {
	context.error = true;
	context.stale = stale;
	context.canRetry = ! stale;
}

function formatNumber( message: string, value: number, formatter: Intl.NumberFormat ): string {
	return message.replace( /%(?:1\$)?s/u, () => formatter.format( value ) );
}

function applyPage( instance: Library, query: VisitorQuery, result: ResourcePage, focus: boolean ) {
	const { context, formatter } = instance;
	const applied = { ...query, page: result.page };
	const reachable = context.showPagination ? result.accessibleTotal : Math.min( result.total, context.perPage );
	instance.applied = applied;
	context.items = result.items;
	context.appliedSearch = applied.search;
	context.page = result.page;
	context.total = result.total;
	context.totalPages = context.showPagination ? result.totalPages : Math.min( 1, result.totalPages );
	context.accessibleTotal = reachable;
	context.empty = result.items.length === 0;
	context.hasPages = context.showPagination && result.totalPages > 1;
	context.countText = formatNumber( context.messages.count, result.total, formatter );
	context.cappedText = reachable < result.total
		? formatNumber( context.messages.capped, reachable, formatter )
		: '';
	context.pages = context.hasPages
		? pageNumbers( result.page, result.totalPages ).map( ( number ) => ( {
			number,
			label: formatter.format( number ),
			ariaLabel: formatNumber( context.messages.page, number, formatter ),
			url: resourceHref( instance.fallback, context, { ...applied, page: number } ),
			current: number === result.page,
			ariaCurrent: number === result.page ? 'page' : null,
		} ) )
		: [];
	context.recoveryUrl = resourceHref( instance.fallback, context, applied, true );
	if ( focus ) {
		instance.root.querySelector<HTMLElement>( '[data-blockova-results-heading]' )?.focus();
	}
}

async function update( instance: Library, query: VisitorQuery, focus: boolean, signal: AbortSignal, isLatest: () => boolean ) {
	const { context, endpoint, root } = instance;
	const url = new URL( endpoint );
	url.searchParams.set( 'descriptor', context.descriptor );
	url.searchParams.set( 'page', String( query.page ) );
	if ( query.search ) {
		url.searchParams.set( 'search', query.search );
	}
	if ( query.term !== '0' ) {
		url.searchParams.set( 'term', query.term );
	}
	const active = () => isLatest() && root.isConnected;
	try {
		const response = await fetch( url, {
			signal, credentials: 'omit', cache: 'no-store', redirect: 'error',
		} );
		const returned: unknown = await response.json();
		if ( ! active() ) {
			return;
		}
		if ( ! response.ok ) {
			setError( context, response.status === 400 && isStaleDescriptor( returned ) );
			return;
		}
		const result = decodeResourcePage( returned, context.perPage );
		if ( ! result ) {
			setError( context, false );
			return;
		}
		applyPage( instance, query, result, focus );
	} catch {
		if ( active() ) {
			setError( context, false );
		}
	} finally {
		if ( active() ) {
			context.loading = false;
		}
	}
}

function request( instance: Library, next: VisitorQuery, delay = 0, focus = false ) {
	const { context } = instance;
	instance.attempted = next;
	context.recoveryUrl = resourceHref( instance.fallback, context, next, true );
	if ( context.stale ) {
		return;
	}
	context.error = false;
	context.canRetry = false;
	if ( sameQuery( instance.applied, next ) ) {
		instance.request.cancel();
		context.loading = false;
		return;
	}
	context.loading = true;
	instance.request.schedule( next, delay, ( signal, latest ) => update( instance, next, focus, signal, latest ) );
}

function plainClick( event: MouseEvent ): boolean {
	return event.button === 0 && ! event.altKey && ! event.ctrlKey && ! event.metaKey && ! event.shiftKey && ! event.defaultPrevented;
}

store( namespace, {
	state: {
		get isSelectedTerm() {
			const { term, optionTerm } = getContext<LibraryContext>();
			return term === optionTerm;
		},
		get ariaBusy() {
			return getContext<LibraryContext>().loading ? 'true' : 'false';
		},
		get showSummary() {
			const { loading, error } = getContext<LibraryContext>();
			return ! loading && ! error;
		},
		get showEmpty() {
			const { empty, loading, error } = getContext<LibraryContext>();
			return empty && ! loading && ! error;
		},
		get showPreviousResults() {
			const { error, items } = getContext<LibraryContext>();
			return error && items.length > 0;
		},
	},
	callbacks: {
		initialize() {
			const root = getElement().ref;
			const context = getContext<LibraryContext>();
			const endpoint = localUrl( context.endpoint );
			const fallback = localUrl( context.fallbackUrl );
			if ( ! endpoint || ! fallback || ! context.descriptor || instances.has( root ) ) {
				return;
			}
			const applied = { search: context.appliedSearch, term: context.term, page: context.page };
			const instance: Library = {
				root, context, endpoint, fallback, formatter: formatterFor( root.ownerDocument ),
				applied, attempted: applied, request: new ResourceRequest(),
			};
			instances.set( root, instance );
			context.ready = true;
			return () => {
				instance.request.cancel();
				instances.delete( root );
			};
		},
	},
	actions: {
		search( event: InputEvent | CompositionEvent ) {
			const instance = library();
			if ( ! instance || ! ( event.target instanceof HTMLInputElement ) ||
				( event instanceof InputEvent && event.isComposing ) ) {
				return;
			}
			const bounded = Array.from( event.target.value ).slice( 0, searchLimit ).join( '' );
			if ( event.target.value !== bounded ) {
				event.target.value = bounded;
			}
			instance.context.search = bounded;
			request( instance, filters( instance.context ), inputDelay );
		},
		filter( event: Event ) {
			const instance = library();
			if ( instance && event.target instanceof HTMLSelectElement ) {
				instance.context.term = event.target.value;
				request( instance, filters( instance.context ) );
			}
		},
		submit: withSyncEvent( ( event: SubmitEvent ) => {
			const instance = library();
			if ( instance && ! instance.context.stale ) {
				event.preventDefault();
				request( instance, filters( instance.context ) );
			}
		} ),
		reset: withSyncEvent( ( event: MouseEvent ) => {
			const instance = library();
			if ( instance && ! instance.context.stale && plainClick( event ) ) {
				event.preventDefault();
				instance.context.search = '';
				instance.context.term = instance.context.initialTerm;
				request( instance, filters( instance.context ) );
			}
		} ),
		paginate: withSyncEvent( ( event: MouseEvent ) => {
			const instance = library();
			const page = getContext<LibraryContext>().pageLink?.number;
			if ( ! instance || ! page || instance.context.stale || ! plainClick( event ) ) {
				return;
			}
			event.preventDefault();
			const next = filters( instance.context, page );
			if ( ! sameQuery( { ...next, page: 1 }, { ...instance.applied, page: 1 } ) ) {
				next.page = 1;
			}
			request( instance, next, 0, true );
		} ),
		retry() {
			const instance = library();
			if ( instance?.context.canRetry ) {
				request( instance, instance.attempted, 0, true );
			}
		},
	},
} );
