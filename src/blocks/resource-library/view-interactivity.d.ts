declare module '@wordpress/interactivity' {
	export function store( namespace: string, definition: object ): unknown;
	export function getContext<T extends object>(): T;
	export function getElement(): { ref: HTMLElement };
	export function withSyncEvent<T extends Event>( action: ( event: T ) => void ): ( event: T ) => void;
}
