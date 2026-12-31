import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import type { BlockEditProps } from '@wordpress/blocks';
import { Button, Notice, PanelBody, RangeControl, SelectControl, TextControl, ToggleControl } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import type { CSSProperties } from 'react';

import {
	CardDisplayControls, EditorCards, LoadingCards, PostTypeControl, PreviewError,
} from '../../shared/editor-cards';
import { editorPath, normalizeIds, optionValues, useEditorRequest } from '../../shared/editor-content';
import type { CardResponse, EditorOptions } from '../../shared/editor-content';
import { normalizeAttributes, previewPath } from './contracts';
import type { QueryGridAttributes } from './contracts';

const prefix = 'blockova-query-grid';
const countOptions = Array.from( { length: 12 }, ( _, index ) => {
	const count = String( index + 1 );
	return { value: count, label: count };
} );

export default function Edit( { attributes, context, setAttributes }: BlockEditProps<QueryGridAttributes> ) {
	const blockProps = useBlockProps();
	const settings = normalizeAttributes( attributes );
	const [ termSearch, setTermSearch ] = useState( '' );
	const hasPostContext = context?.postType !== 'wp_template' && context?.postType !== 'wp_template_part';
	const contextId = hasPostContext ? normalizeIds( [ context?.postId ] )[ 0 ] : undefined;
	const preview = useEditorRequest<CardResponse>( previewPath( settings, contextId ) );
	const optionsRequest = useEditorRequest<EditorOptions>(
		editorPath( 'editor-options', {
			postType: settings.postType, taxonomy: settings.taxonomy,
			termIds: settings.termIds, search: termSearch.trim(),
		} ), 250, `${ settings.postType }:${ settings.taxonomy }`
	);
	const options = optionsRequest.retained;
	const postTypes = options?.postTypes ?? [];
	const taxonomies = options?.taxonomies ?? [];
	const terms = options?.terms ?? [];
	const ratios = { auto: undefined, square: '1 / 1', landscape: '3 / 2', portrait: '2 / 3' };
	const style = {
		...blockProps.style,
		'--blockova-preview-desktop': settings.columnsDesktop || undefined,
		'--blockova-preview-tablet': settings.columnsTablet || undefined,
		'--blockova-preview-mobile': settings.columnsMobile,
		'--blockova-grid-gap': settings.gridGap ? `${ settings.gridGap }px` : undefined,
		'--blockova-image-ratio': ratios[ settings.imageRatio ],
	} as CSSProperties;

	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'Query', 'blockova' ) }>
					<PostTypeControl
						value={ settings.postType }
						options={ postTypes }
						onChange={ ( postType ) => {
							setTermSearch( '' );
							setAttributes( { postType, taxonomy: '', termIds: [] } );
						} }
					/>
					<SelectControl __next40pxDefaultSize __nextHasNoMarginBottom
						label={ __( 'Query mode', 'blockova' ) }
						value={ settings.queryMode }
						options={ [
							{ value: 'latest', label: __( 'Latest posts', 'blockova' ) },
							{ value: 'related', label: __( 'Related posts', 'blockova' ) },
						] }
						onChange={ ( value ) => setAttributes( { queryMode: value === 'related' ? 'related' : 'latest' } ) }
					/>
					<SelectControl __next40pxDefaultSize __nextHasNoMarginBottom
						label={ __( 'Taxonomy', 'blockova' ) }
						value={ settings.taxonomy }
						options={ [
							{ value: '', label: settings.queryMode === 'related' ? __( 'Automatic', 'blockova' ) : __( 'None', 'blockova' ) },
							...optionValues( taxonomies ),
						] }
						onChange={ ( taxonomy ) => {
							setTermSearch( '' );
							setAttributes( { taxonomy, termIds: [] } );
						} }
					/>
					{ settings.taxonomy && (
						<>
							<TextControl __next40pxDefaultSize __nextHasNoMarginBottom
								label={ __( 'Search terms', 'blockova' ) } value={ termSearch } maxLength={ 100 } onChange={ setTermSearch }
							/>
							<SelectControl __next40pxDefaultSize __nextHasNoMarginBottom multiple
								label={ __( 'Filter terms', 'blockova' ) }
								value={ settings.termIds.map( String ) }
								options={ optionValues( terms ) }
								help={ __( 'Select up to 12 terms.', 'blockova' ) }
								disabled={ ! options }
								onChange={ ( ids ) => setAttributes( { termIds: normalizeIds( ids.map( Number ) ) } ) }
							/>
							{ settings.termIds.length > 0 && (
								<Button variant="tertiary" onClick={ () => setAttributes( { termIds: [] } ) }>
									{ __( 'Clear selected terms', 'blockova' ) }
								</Button>
							) }
						</>
					) }
					{ optionsRequest.result.status === 'error' && (
						<Notice status="warning" isDismissible={ false }>
							<p>{ __( 'Query options could not be loaded.', 'blockova' ) }</p>
							<Button variant="secondary" onClick={ optionsRequest.retry }>{ __( 'Retry query options', 'blockova' ) }</Button>
							<Button variant="tertiary" onClick={ () => setAttributes( { postType: 'post', taxonomy: '', termIds: [] } ) }>
								{ __( 'Reset query source', 'blockova' ) }
							</Button>
						</Notice>
					) }
					<SelectControl __next40pxDefaultSize __nextHasNoMarginBottom
						label={ __( 'Posts to show', 'blockova' ) }
						value={ String( settings.perPage ) }
						options={ countOptions }
						onChange={ ( value ) => setAttributes( { perPage: Number( value ) } ) }
					/>
					<SelectControl __next40pxDefaultSize __nextHasNoMarginBottom
						label={ __( 'Order by', 'blockova' ) }
						value={ settings.orderBy }
						options={ [
							{ value: 'date', label: __( 'Publication date', 'blockova' ) },
							{ value: 'title', label: __( 'Title', 'blockova' ) },
						] }
						onChange={ ( value ) => setAttributes( { orderBy: value === 'title' ? 'title' : 'date' } ) }
					/>
					<SelectControl __next40pxDefaultSize __nextHasNoMarginBottom
						label={ __( 'Sort direction', 'blockova' ) }
						value={ settings.order }
						options={ [
							{ value: 'desc', label: __( 'Descending', 'blockova' ) },
							{ value: 'asc', label: __( 'Ascending', 'blockova' ) },
						] }
						onChange={ ( value ) => setAttributes( { order: value === 'asc' ? 'asc' : 'desc' } ) }
					/>
				</PanelBody>
				<PanelBody title={ __( 'Display', 'blockova' ) }>
					<CardDisplayControls settings={ settings } onChange={ setAttributes } />
					<ToggleControl __nextHasNoMarginBottom label={ __( 'Show archive link', 'blockova' ) }
						checked={ settings.showArchive } onChange={ ( showArchive ) => setAttributes( { showArchive } ) }
						help={ __( 'The link appears on the published page when this post type has an archive.', 'blockova' ) }
					/>
					{ settings.showExcerpt && (
						<RangeControl __next40pxDefaultSize __nextHasNoMarginBottom label={ __( 'Excerpt length', 'blockova' ) }
							value={ settings.excerptLength } min={ 0 } max={ 60 }
							onChange={ ( excerptLength ) => { if ( excerptLength !== undefined ) setAttributes( { excerptLength } ); } }
						/>
					) }
				</PanelBody>
				<PanelBody title={ __( 'Layout', 'blockova' ) } initialOpen={ false }>
					<p>{ __( 'The editor may show fewer columns to keep cards readable. The published grid uses the settings below.', 'blockova' ) }</p>
					{ ( [
						[ 'columnsDesktop', __( 'Desktop columns', 'blockova' ), 0, 6 ],
						[ 'columnsTablet', __( 'Tablet columns', 'blockova' ), 0, 6 ],
						[ 'columnsMobile', __( 'Mobile columns', 'blockova' ), 1, 2 ],
						[ 'gridGap', __( 'Grid gap (px)', 'blockova' ), 0, 64 ],
					] as const ).map( ( [ key, label, min, max ] ) => (
						<RangeControl key={ key } __next40pxDefaultSize __nextHasNoMarginBottom label={ label }
							value={ settings[ key ] } min={ min } max={ max }
							help={ min === 0 ? __( 'Use 0 for the default.', 'blockova' ) : undefined }
							onChange={ ( value ) => { if ( value !== undefined ) setAttributes( { [ key ]: value } ); } }
						/>
					) ) }
					<SelectControl __next40pxDefaultSize __nextHasNoMarginBottom
						label={ __( 'Featured image ratio', 'blockova' ) }
						value={ settings.imageRatio }
						options={ [
							{ value: 'auto', label: __( 'Original', 'blockova' ) },
							{ value: 'square', label: __( 'Square', 'blockova' ) },
							{ value: 'landscape', label: __( 'Landscape', 'blockova' ) },
							{ value: 'portrait', label: __( 'Portrait', 'blockova' ) },
						] }
						onChange={ ( imageRatio: QueryGridAttributes['imageRatio'] ) => setAttributes( { imageRatio } ) }
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps } style={ style }>
				{ settings.queryMode === 'related' && ! contextId && (
					<p role="status">{ __( 'No current post is available in this preview. Published templates use the current post when its context is available.', 'blockova' ) }</p>
				) }
				{ preview.result.status === 'loading' && <LoadingCards prefix={ prefix } label={ __( 'Loading posts…', 'blockova' ) } /> }
				{ preview.result.status === 'error' && <PreviewError retry={ preview.retry } /> }
				{ preview.result.status === 'ready' && (
					preview.result.data.items.length
						? <EditorCards prefix={ prefix } items={ preview.result.data.items } settings={ settings } />
						: <p className="blockova-query-grid__status" role="status">{ __( 'No published posts to display.', 'blockova' ) }</p>
				) }
			</div>
		</>
	);
}
