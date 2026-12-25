export type QueryGridAttributes = {
	perPage: number;
	orderBy: 'date' | 'title';
	order: 'asc' | 'desc';
	showImage: boolean;
	showDate: boolean;
	showExcerpt: boolean;
};

interface PublicImage {
	src: string;
	srcSet: string;
	sizes: string;
	width: number;
	height: number;
	alt: string;
}

export interface PublicCard {
	id: number;
	title: string;
	url: string;
	excerpt: string;
	date: string;
	dateTime: string;
	image: PublicImage | null;
}

export interface QueryGridResponse {
	items: PublicCard[];
}

export function normalizeAttributes(
	attributes: Partial< Record< keyof QueryGridAttributes, unknown > >
): QueryGridAttributes {
	const { perPage, orderBy, order, showImage, showDate, showExcerpt } =
		attributes;

	return {
		perPage:
			typeof perPage === 'number' && Number.isInteger( perPage )
				? Math.max( 1, Math.min( 12, perPage ) )
				: 6,
		orderBy: orderBy === 'title' ? 'title' : 'date',
		order: order === 'asc' ? 'asc' : 'desc',
		showImage: typeof showImage === 'boolean' ? showImage : true,
		showDate: typeof showDate === 'boolean' ? showDate : true,
		showExcerpt: typeof showExcerpt === 'boolean' ? showExcerpt : true,
	};
}

export function previewPath( {
	perPage,
	orderBy,
	order,
}: Pick< QueryGridAttributes, 'perPage' | 'orderBy' | 'order' > ): string {
	const query = new URLSearchParams( {
		perPage: String( perPage ),
		orderBy,
		order,
	} );
	return `/blockova/v1/query-grid-preview?${ query.toString() }`;
}
