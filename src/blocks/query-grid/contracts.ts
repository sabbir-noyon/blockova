import { boundedInteger, editorPath, normalizedFlag, normalizeIds } from '../../shared/editor-content';
import type { CardDisplaySettings } from '../../shared/editor-cards';

export type QueryGridAttributes = CardDisplaySettings & {
	perPage: number;
	postType: string;
	taxonomy: string;
	termIds: number[];
	queryMode: 'latest' | 'related';
	orderBy: 'date' | 'title';
	order: 'asc' | 'desc';
	showArchive: boolean;
	excerptLength: number;
	columnsDesktop: number;
	columnsTablet: number;
	columnsMobile: number;
	gridGap: number;
	imageRatio: 'auto' | 'square' | 'landscape' | 'portrait';
};

function keyName( value: unknown, fallback: string ): string {
	return typeof value === 'string' && /^[a-z0-9_-]{1,32}$/.test( value )
		? value
		: fallback;
}

export function normalizeAttributes(
	attributes: Partial< Record< keyof QueryGridAttributes, unknown > >
): QueryGridAttributes {
	const taxonomy = keyName( attributes.taxonomy, '' );
	const { imageRatio } = attributes;

	return {
		perPage: boundedInteger( attributes.perPage, 6, 1, 12 ),
		postType: keyName( attributes.postType, 'post' ),
		taxonomy,
		termIds: taxonomy ? normalizeIds( attributes.termIds ) : [],
		queryMode: attributes.queryMode === 'related' ? 'related' : 'latest',
		orderBy: attributes.orderBy === 'title' ? 'title' : 'date',
		order: attributes.order === 'asc' ? 'asc' : 'desc',
		showImage: normalizedFlag( attributes.showImage ),
		showTitle: normalizedFlag( attributes.showTitle ),
		showDate: normalizedFlag( attributes.showDate ),
		showExcerpt: normalizedFlag( attributes.showExcerpt ),
		showLink: normalizedFlag( attributes.showLink ),
		showArchive: normalizedFlag( attributes.showArchive, false ),
		excerptLength: boundedInteger( attributes.excerptLength, 24, 0, 60 ),
		columnsDesktop: boundedInteger( attributes.columnsDesktop, 0, 0, 6 ),
		columnsTablet: boundedInteger( attributes.columnsTablet, 0, 0, 6 ),
		columnsMobile: boundedInteger( attributes.columnsMobile, 1, 1, 2 ),
		gridGap: boundedInteger( attributes.gridGap, 0, 0, 64 ),
		imageRatio: imageRatio === 'square' || imageRatio === 'landscape' || imageRatio === 'portrait'
			? imageRatio : 'auto',
	};
}

export function previewPath( settings: QueryGridAttributes, contextId?: number ): string {
	const { perPage, orderBy, order, postType, taxonomy, termIds, queryMode, excerptLength } = settings;
	return editorPath( 'query-grid-preview', {
		perPage, orderBy, order, postType, taxonomy, termIds, queryMode, excerptLength,
		...( queryMode === 'related' && contextId ? { contextId } : {} ),
	} );
}