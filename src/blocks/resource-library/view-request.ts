import { sameQuery } from './view-contracts';
import type { VisitorQuery } from './view-contracts';

type Work = ( signal: AbortSignal, isLatest: () => boolean ) => Promise<void>;

type Pending = {
	query: VisitorQuery;
	timer?: ReturnType<typeof setTimeout>;
	start: () => void;
	controller: AbortController;
};

/** A separate queue owns the debounce and request generation of each mounted library. */
export class ResourceRequest {
	private pending?: Pending;
	private generation = 0;

	schedule( query: VisitorQuery, delay: number, run: Work ) {
		const previous = this.pending;
		if ( previous && sameQuery( previous.query, query ) ) {
			if ( delay === 0 && previous.timer !== undefined ) {
				clearTimeout( previous.timer );
				previous.start();
			}
			return;
		}

		this.cancel();
		const generation = this.generation;
		const controller = new AbortController();
		const isLatest = () => generation === this.generation && ! controller.signal.aborted;
		const request: Pending = {
			query,
			controller,
			start: () => {
				request.timer = undefined;
				void run( controller.signal, isLatest ).finally( () => {
					if ( isLatest() ) {
						this.pending = undefined;
					}
				} );
			},
		};
		this.pending = request;
		if ( delay ) {
			request.timer = setTimeout( request.start, delay );
		} else {
			request.start();
		}
	}

	cancel() {
		++this.generation;
		if ( this.pending?.timer !== undefined ) {
			clearTimeout( this.pending.timer );
		}
		this.pending?.controller.abort();
		this.pending = undefined;
	}
}
