import { boundedInteger, editorPath, normalizedFlag, normalizeIds } from '../../shared/editor-content';
import { normalizeAttributes as normalizeGridAttributes } from '../query-grid/contracts';
import type { QueryGridAttributes } from '../query-grid/contracts';

type QuerySettings = Omit< QueryGridAttributes, 'queryMode' | 'showArchive' >;

export type ResourceLibraryAttributes = QuerySettings & {
	initialTerm: number;
	showSearch: boolean;
	showFilters: boolean;
	showPagination: boolean;
	searchLabel: string;
	searchPlaceholder: string;
};

export const maxLabelLength = 100;

function label( value: unknown ): string {
	return typeof value === 'string'
		? Array.from( value ).slice( 0, maxLabelLength ).join( '' ).replace( /[\u0000-\u0020\u007f]+/g, ' ' ).trim()
		: '';
}

export function initialTermFor( term: unknown, termIds: number[] ): number {
	const normalized = boundedInteger( term, 0, 0, Number.MAX_SAFE_INTEGER );
	return normalized === term && ( ! termIds.length || termIds.includes( normalized ) ) ? normalized : 0;
}

export function normalizeAttributes(
	attributes: Partial< Record< keyof ResourceLibraryAttributes, unknown > >
): ResourceLibraryAttributes {
	const grid = normalizeGridAttributes( attributes );
	const { taxonomy, termIds } = grid;

	return {
		postType: grid.postType.length <= 20 ? grid.postType : 'post',
		taxonomy,
		termIds,
		initialTerm: taxonomy ? initialTermFor( attributes.initialTerm, termIds ) : 0,
		perPage: grid.perPage,
		orderBy: grid.orderBy,
		order: grid.order,
		showImage: grid.showImage,
		showTitle: grid.showTitle,
		showDate: grid.showDate,
		showExcerpt: grid.showExcerpt,
		showLink: grid.showLink,
		columnsDesktop: grid.columnsDesktop,
		columnsTablet: grid.columnsTablet,
		columnsMobile: grid.columnsMobile,
		gridGap: grid.gridGap,
		imageRatio: grid.imageRatio,
		excerptLength: grid.excerptLength,
		showSearch: normalizedFlag( attributes.showSearch ),
		showFilters: normalizedFlag( attributes.showFilters ),
		showPagination: normalizedFlag( attributes.showPagination ),
		searchLabel: label( attributes.searchLabel ),
		searchPlaceholder: label( attributes.searchPlaceholder ),
	};
}

export function previewPath( settings: ResourceLibraryAttributes ): string {
	const { postType, taxonomy, initialTerm, termIds, perPage, orderBy, order, excerptLength } = settings;
	return editorPath( 'query-grid-preview', {
		postType, taxonomy, perPage, orderBy, order, excerptLength,
		termIds: initialTerm ? [ initialTerm ] : termIds,
		queryMode: 'latest',
	} );
}

export function optionsPath( settings: ResourceLibraryAttributes, search: string ): string {
	const { postType, taxonomy, termIds, initialTerm } = settings;
	return editorPath( 'editor-options', {
		postType, taxonomy, search: label( search ), termIds: normalizeIds( [ ...termIds, initialTerm ] ),
	} );
}
