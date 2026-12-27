import { normalizedFlag, normalizeIds } from '../../shared/editor-content';
import type { CardDisplaySettings } from '../../shared/editor-cards';

export type CollectionAttributes = Omit<CardDisplaySettings, 'showDate'> & {
	selectedIds: number[];
	heading: string;
	layout: 'cards' | 'list';
};

export function normalizeCollection(
	attributes: Partial<Record<keyof CollectionAttributes, unknown>>
): CollectionAttributes {
	return {
		selectedIds: normalizeIds( attributes.selectedIds ),
		heading: typeof attributes.heading === 'string' ? attributes.heading.slice( 0, 120 ) : '',
		layout: attributes.layout === 'list' ? 'list' : 'cards',
		showImage: normalizedFlag( attributes.showImage ),
		showTitle: normalizedFlag( attributes.showTitle ),
		showExcerpt: normalizedFlag( attributes.showExcerpt ),
		showLink: normalizedFlag( attributes.showLink ),
	};
}

export function moveSelection( ids: number[], index: number, offset: -1 | 1 ): number[] {
	const next = index + offset;
	if ( index < 0 || index >= ids.length || next < 0 || next >= ids.length ) {
		return ids;
	}

	const reordered = [ ...ids ];
	[ reordered[ index ], reordered[ next ] ] = [ reordered[ next ], reordered[ index ] ];
	return reordered;
}