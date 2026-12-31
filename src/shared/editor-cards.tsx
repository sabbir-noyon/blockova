import { Button, Notice, SelectControl, Spinner, ToggleControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { optionValues } from './editor-content';
import type { EditorOption, PublicCard } from './editor-content';

export type CardDisplaySettings = {
	showImage: boolean;
	showTitle: boolean;
	showDate: boolean;
	showExcerpt: boolean;
	showLink: boolean;
};

export function PostTypeControl( { value, options, onChange }: {
	value: string;
	options: EditorOption[];
	onChange: ( value: string ) => void;
} ) {
	return (
		<SelectControl
			__next40pxDefaultSize
			__nextHasNoMarginBottom
			label={ __( 'Post type', 'blockova' ) }
			value={ value }
			options={ optionValues( options ) }
			onChange={ onChange }
		/>
	);
}

export function CardDisplayControls( { settings, onChange, includeDate = true }: {
	settings: CardDisplaySettings;
	onChange: ( settings: Partial<CardDisplaySettings> ) => void;
	includeDate?: boolean;
} ) {
	const controls = [
		[ 'showImage', __( 'Show featured image', 'blockova' ) ],
		[ 'showTitle', __( 'Show title', 'blockova' ) ],
		[ 'showDate', __( 'Show date', 'blockova' ) ],
		[ 'showExcerpt', __( 'Show excerpt', 'blockova' ) ],
		[ 'showLink', __( 'Show links', 'blockova' ) ],
	] as const;

	return controls.filter( ( [ name ] ) => includeDate || name !== 'showDate' ).map( ( [ name, label ] ) => (
		<ToggleControl
			key={ name }
			__nextHasNoMarginBottom
			label={ label }
			checked={ settings[ name ] }
			onChange={ ( value ) => onChange( { [ name ]: value } ) }
		/>
	) );
}

export function EditorCards( { items, settings, prefix }: {
	items: PublicCard[];
	settings: CardDisplaySettings;
	prefix: string;
} ) {
	return (
		<ul className={ `${ prefix }__items` } role="list">
			{ items.map( ( item ) => (
				<li className={ `${ prefix }__item` } key={ item.id }>
					{ settings.showImage && item.image && (
						<img
							className={ `${ prefix }__image` }
							src={ item.image.src }
							srcSet={ item.image.srcSet || undefined }
							sizes={ item.image.sizes || undefined }
							width={ item.image.width }
							height={ item.image.height }
							alt={ item.image.alt }
							loading="lazy"
							decoding="async"
						/>
					) }
					{ settings.showTitle && (
						<h3 className={ `${ prefix }__title` }>{ item.title }</h3>
					) }
					{ settings.showDate && item.dateTime && (
						<time className={ `${ prefix }__date` } dateTime={ item.dateTime }>
							{ item.date }
						</time>
					) }
					{ settings.showExcerpt && item.excerpt && (
						<p className={ `${ prefix }__excerpt` }>{ item.excerpt }</p>
					) }
					{ ! settings.showTitle && settings.showLink && item.url && (
						<span className={ `${ prefix }__link` }>{ __( 'Read more', 'blockova' ) }</span>
					) }
				</li>
			) ) }
		</ul>
	);
}

export function LoadingCards( { prefix, label }: { prefix: string; label: string } ) {
	return (
		<p className={ `${ prefix }__status` } role="status">
			<Spinner />
			{ label }
		</p>
	);
}

export function PreviewError( { retry }: { retry: () => void } ) {
	return (
		<Notice status="error" isDismissible={ false } className="blockova-editor-preview-error">
			<p>{ __( 'The preview could not be loaded.', 'blockova' ) }</p>
			<Button variant="secondary" onClick={ retry }>{ __( 'Retry preview', 'blockova' ) }</Button>
		</Notice>
	);
}
