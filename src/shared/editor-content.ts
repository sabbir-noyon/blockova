import apiFetch from '@wordpress/api-fetch';
import { useEffect, useState } from '@wordpress/element';

export interface PublicCard {
	id: number;
	title: string;
	url: string;
	excerpt: string;
	date: string;
	dateTime: string;
	image: {
		src: string;
		srcSet: string;
		sizes: string;
		width: number;
		height: number;
		alt: string;
	} | null;
}

export type CardResponse = { items: PublicCard[] };
export type EditorOption = { value: string | number; label: string };
export type EditorOptions = {
	postTypes: EditorOption[];
	taxonomies: EditorOption[];
	terms: EditorOption[];
};

type Result<T> =
	| { status: 'loading' }
	| { status: 'ready'; data: T }
	| { status: 'error' };

export function useEditorRequest<T>( path: string, delay = 150, retainedScope = path ) {
	const [ result, setResult ] = useState< { path: string; scope: string; value: Result<T> } | null >( null );
	const [ attempt, setAttempt ] = useState( 0 );

	useEffect( () => {
		if ( ! path ) {
			return;
		}

		const controller = new AbortController();
		const timer = setTimeout( () => {
			apiFetch<T>( { path, signal: controller.signal } )
				.then( ( data ) => {
					if ( ! controller.signal.aborted ) {
						setResult( { path, scope: retainedScope, value: { status: 'ready', data } } );
					}
				} )
				.catch( () => {
					if ( ! controller.signal.aborted ) {
						setResult( { path, scope: retainedScope, value: { status: 'error' } } );
					}
				} );
		}, delay );

		return () => {
			clearTimeout( timer );
			controller.abort();
		};
	}, [ path, delay, attempt, retainedScope ] );

	return {
		result: result?.path === path ? result.value : { status: 'loading' } as const,
		retained: result?.scope === retainedScope && result.value.status === 'ready' ? result.value.data : null,
		retry: () => {
			setResult( null );
			setAttempt( ( previous ) => previous + 1 );
		},
	};
}

export function editorPath(
	endpoint: string,
	params: Record<string, string | number | readonly number[]>
): string {
	const query = new URLSearchParams();
	for ( const [ name, value ] of Object.entries( params ) ) {
		if ( typeof value === 'string' || typeof value === 'number' ) {
			query.append( name, String( value ) );
		} else {
			for ( const item of value ) {
				query.append( `${ name }[]`, String( item ) );
			}
		}
	}
	return `/blockova/v1/${ endpoint }${ query.size ? `?${ query.toString() }` : '' }`;
}

export function normalizeIds( value: unknown ): number[] {
	return Array.isArray( value )
		? [ ...new Set( value.filter( ( id ): id is number =>
				typeof id === 'number' && Number.isSafeInteger( id ) && id > 0
		  ) ) ].slice( 0, 12 )
		: [];
}

export function boundedInteger( value: unknown, fallback: number, min: number, max: number ): number {
	return typeof value === 'number' && Number.isInteger( value )
		? Math.max( min, Math.min( max, value ) )
		: fallback;
}

export function normalizedFlag( value: unknown, fallback = true ): boolean {
	return typeof value === 'boolean' ? value : fallback;
}

export function optionValues( options: EditorOption[] ) {
	return options.map( ( { value, label } ) => ( { value: String( value ), label } ) );
}
