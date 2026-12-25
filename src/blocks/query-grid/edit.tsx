import apiFetch from '@wordpress/api-fetch';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import type { BlockEditProps } from '@wordpress/blocks';
import {
	Button,
	Notice,
	PanelBody,
	SelectControl,
	Spinner,
	ToggleControl,
} from '@wordpress/components';
import { useEffect, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

import { normalizeAttributes, previewPath } from './contracts';
import type {
	PublicCard,
	QueryGridAttributes,
	QueryGridResponse,
} from './contracts';

const countOptions = Array.from( { length: 12 }, ( _, index ) => {
	const count = String( index + 1 );
	return { value: count, label: count };
} );

type PreviewResult =
	| { path: string; items: PublicCard[]; status: 'ready' }
	| { path: string; status: 'error' };

export default function Edit( {
	attributes,
	setAttributes,
}: BlockEditProps< QueryGridAttributes > ) {
	const blockProps = useBlockProps();
	const settings = normalizeAttributes( attributes );
	const path = previewPath( settings );
	const [ result, setResult ] = useState< PreviewResult | null >( null );
	const [ attempt, setAttempt ] = useState( 0 );
	const currentResult = result?.path === path ? result : null;

	useEffect( () => {
		const controller = new AbortController();
		const timer = setTimeout( () => {
			apiFetch< QueryGridResponse >( { path, signal: controller.signal } )
				.then( ( { items } ) => {
					if ( ! controller.signal.aborted ) {
						setResult( { path, items, status: 'ready' } );
					}
				} )
				.catch( () => {
					if ( ! controller.signal.aborted ) {
						setResult( { path, status: 'error' } );
					}
				} );
		}, 150 );

		return () => {
			clearTimeout( timer );
			controller.abort();
		};
	}, [ path, attempt ] );

	function retry() {
		setResult( null );
		setAttempt( ( previous ) => previous + 1 );
	}

	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'Query', 'blockova' ) }>
					<SelectControl
						__next40pxDefaultSize
						__nextHasNoMarginBottom
						label={ __( 'Posts to show', 'blockova' ) }
						value={ String( settings.perPage ) }
						options={ countOptions }
						onChange={ ( value ) =>
							setAttributes( { perPage: Number( value ) } )
						}
					/>
					<SelectControl
						__next40pxDefaultSize
						__nextHasNoMarginBottom
						label={ __( 'Order by', 'blockova' ) }
						value={ settings.orderBy }
						options={ [
							{ value: 'date', label: __( 'Publication date', 'blockova' ) },
							{ value: 'title', label: __( 'Title', 'blockova' ) },
						] }
						onChange={ ( value ) =>
							setAttributes( { orderBy: value === 'title' ? 'title' : 'date' } )
						}
					/>
					<SelectControl
						__next40pxDefaultSize
						__nextHasNoMarginBottom
						label={ __( 'Sort direction', 'blockova' ) }
						value={ settings.order }
						options={ [
							{ value: 'desc', label: __( 'Descending', 'blockova' ) },
							{ value: 'asc', label: __( 'Ascending', 'blockova' ) },
						] }
						onChange={ ( value ) =>
							setAttributes( { order: value === 'asc' ? 'asc' : 'desc' } )
						}
					/>
				</PanelBody>
				<PanelBody title={ __( 'Display', 'blockova' ) }>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'Show featured image', 'blockova' ) }
						checked={ settings.showImage }
						onChange={ ( showImage ) => setAttributes( { showImage } ) }
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'Show date', 'blockova' ) }
						checked={ settings.showDate }
						onChange={ ( showDate ) => setAttributes( { showDate } ) }
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'Show excerpt', 'blockova' ) }
						checked={ settings.showExcerpt }
						onChange={ ( showExcerpt ) => setAttributes( { showExcerpt } ) }
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				{ ! currentResult && (
					<p className="blockova-query-grid__status" role="status">
						<Spinner />
						{ __( 'Loading posts…', 'blockova' ) }
					</p>
				) }
				{ currentResult?.status === 'error' && (
					<Notice status="error" isDismissible={ false }>
						<p>{ __( 'The preview could not be loaded.', 'blockova' ) }</p>
						<Button variant="secondary" onClick={ retry }>
							{ __( 'Retry preview', 'blockova' ) }
						</Button>
					</Notice>
				) }
				{ currentResult?.status === 'ready' &&
					( currentResult.items.length ? (
						<ul className="blockova-query-grid__items" role="list">
							{ currentResult.items.map( ( item ) => (
								<li className="blockova-query-grid__item" key={ item.id }>
									{ settings.showImage && item.image && (
										<img
											className="blockova-query-grid__image"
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
									<h3 className="blockova-query-grid__title">
										{ item.title }
									</h3>
									{ settings.showDate && item.dateTime && (
										<time
											className="blockova-query-grid__date"
											dateTime={ item.dateTime }
										>
											{ item.date }
										</time>
									) }
									{ settings.showExcerpt && item.excerpt && (
										<p className="blockova-query-grid__excerpt">
											{ item.excerpt }
										</p>
									) }
								</li>
							) ) }
						</ul>
					) : (
						<p className="blockova-query-grid__status" role="status">
							{ __( 'No published posts to display.', 'blockova' ) }
						</p>
					) ) }
			</div>
		</>
	);
}
