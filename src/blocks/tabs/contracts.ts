export const TAB_ITEM_NAME = 'blockova/tab-item';
export const MAX_DEFAULT_INDEX = 999;
export const MAX_TAB_LABEL = 120;

export interface TabsAttributes {
	defaultIndex: number;
	tabListLabel: string;
}

export function normalizeLabel( value: unknown ): string {
	return typeof value === 'string' ? Array.from( value.trim().replace( /\s+/gu, ' ' ) ).slice( 0, MAX_TAB_LABEL ).join( '' ) : '';
}

export function normalizeDefaultIndex( value: unknown, childCount = MAX_DEFAULT_INDEX + 1 ): number {
	const last = Math.max( 0, Math.min( MAX_DEFAULT_INDEX, childCount - 1 ) );
	return typeof value === 'number' && Number.isSafeInteger( value ) ? Math.max( 0, Math.min( value, last ) ) : 0;
}

export function followDefaultItem( previousOrder: readonly string[], nextOrder: readonly string[], index: unknown ): number {
	const previous = previousOrder[ normalizeDefaultIndex( index, previousOrder.length ) ];
	const nextIndex = previous === undefined ? -1 : nextOrder.indexOf( previous );
	return normalizeDefaultIndex( nextIndex < 0 ? index : nextIndex, nextOrder.length );
}
