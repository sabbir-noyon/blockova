import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { ResourceRequest } from './view-request';

const query = ( search: string ) => ( { search, term: '0', page: 1 } );

describe( 'local resource request scheduling', () => {
	afterEach( () => {
		jest.useRealTimers();
	} );

	it( 'debounces typing, flushes a submitted value, and avoids duplicate active requests', () => {
		jest.useFakeTimers();
		const requests = new ResourceRequest();
		const a = jest.fn( async () => {} );
		const b = jest.fn( async () => {} );
		requests.schedule( query( 'tree' ), 300, a );
		requests.schedule( query( 'trees' ), 300, b );
		jest.advanceTimersByTime( 299 );
		expect( a ).not.toHaveBeenCalled();
		expect( b ).not.toHaveBeenCalled();
		requests.schedule( query( 'trees' ), 0, b );
		requests.schedule( query( 'trees' ), 0, b );
		jest.advanceTimersByTime( 1 );
		expect( a ).not.toHaveBeenCalled();
		expect( b ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'discards completion of a superseded response even when its transport ignores abort', async () => {
		const requests = new ResourceRequest();
		const commits: string[] = [];
		let releaseA: () => void = () => {};
		const afterA = new Promise<void>( ( resolve ) => { releaseA = resolve; } );
		let signalA: AbortSignal | undefined;
		requests.schedule( query( 'old' ), 0, async ( signal, latest ) => {
			signalA = signal;
			await afterA;
			if ( latest() ) {
				commits.push( 'old' );
			}
		} );
		requests.schedule( query( 'new' ), 0, async ( signal, latest ) => {
			if ( latest() ) {
				commits.push( 'new' );
			}
		} );
		expect( signalA?.aborted ).toBe( true );
		releaseA();
		await afterA;
		expect( commits ).toEqual( [ 'new' ] );
	} );

	it( 'cancels work on unmount without affecting another library', () => {
		jest.useFakeTimers();
		const first = new ResourceRequest();
		const second = new ResourceRequest();
		const a = jest.fn( async () => {} );
		const b = jest.fn( async () => {} );
		first.schedule( query( 'first' ), 300, a );
		second.schedule( query( 'second' ), 300, b );
		first.cancel();
		jest.advanceTimersByTime( 300 );
		expect( a ).not.toHaveBeenCalled();
		expect( b ).toHaveBeenCalledTimes( 1 );
	} );
} );
