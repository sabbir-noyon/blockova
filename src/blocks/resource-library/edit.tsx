import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import type { BlockEditProps } from '@wordpress/blocks';
import { Button, Notice, PanelBody, RangeControl, SelectControl, TextControl, ToggleControl } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import type { CSSProperties } from 'react';

import {
	CardDisplayControls, EditorCards, LoadingCards, PostTypeControl, PreviewError,
} from '../../shared/editor-cards';
import { normalizeIds, optionValues, useEditorRequest } from '../../shared/editor-content';
import type { CardResponse, EditorOptions } from '../../shared/editor-content';
import { initialTermFor, maxLabelLength, normalizeAttributes, optionsPath, previewPath } from './editor-contracts';
import type { ResourceLibraryAttributes } from './editor-contracts';

const prefix = 'blockova-resource-library';
const countOptions = Array.from( { length: 12 }, ( _, index ) => {
	const count = String( index + 1 );
	return { value: count, label: count };
} );
const imageRatios = { auto: undefined, square: '1 / 1', landscape: '3 / 2', portrait: '2 / 3' };

function labelInputValue( value: unknown ): string {
	return typeof value === 'string' ? Array.from( value ).slice( 0, maxLabelLength ).join( '' ) : '';
}

export default function Edit( { attributes, setAttributes }: BlockEditProps<ResourceLibraryAttributes> ) {
	const blockProps = useBlockProps();
	const settings = normalizeAttributes( attributes );
	const [ termSearch, setTermSearch ] = useState( '' );
	const preview = useEditorRequest< CardResponse >( previewPath( settings ) );
	const optionsRequest = useEditorRequest< EditorOptions >(
		optionsPath( settings, termSearch ), 250, `${ settings.postType }:${ settings.taxonomy }`
	);
	const options = optionsRequest.retained;
	const terms = optionValues( options?.terms ?? [] );
	const initialOptions = settings.termIds.length
		? terms.filter( ( term ) => settings.termIds.includes( Number( term.value ) ) )
		: terms;
	const initialVisible = initialOptions.some( ( term ) => Number( term.value ) === settings.initialTerm );
	const canvasStyle = {
		...blockProps.style,
		'--blockova-preview-desktop': settings.columnsDesktop || undefined,
		'--blockova-preview-tablet': settings.columnsTablet || undefined,
		'--blockova-preview-mobile': settings.columnsMobile,
		'--blockova-grid-gap': settings.gridGap ? `${ settings.gridGap }px` : undefined,
		'--blockova-image-ratio': imageRatios[ settings.imageRatio ],
	} as CSSProperties;

	function changeTerms( values: string[] ) {
		const termIds = normalizeIds( values.map( Number ) );
		setAttributes( { termIds, initialTerm: initialTermFor( settings.initialTerm, termIds ) } );
	}

	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'Query', 'blockova' ) }>
					<PostTypeControl
						value={ settings.postType }
						options={ options?.postTypes ?? [] }
						onChange={ ( postType ) => {
							setTermSearch( '' );
							setAttributes( { postType, taxonomy: '', termIds: [], initialTerm: 0 } );
						} }
					/>
					<SelectControl __next40pxDefaultSize __nextHasNoMarginBottom
						label={ __( 'Taxonomy', 'blockova' ) }
						value={ settings.taxonomy }
						options={ [ { value: '', label: __( 'None', 'blockova' ) }, ...optionValues( options?.taxonomies ?? [] ) ] }
						onChange={ ( taxonomy ) => {
							setTermSearch( '' );
							setAttributes( { taxonomy, termIds: [], initialTerm: 0 } );
						} }
					/>
					{ settings.taxonomy && (
						<>
							<TextControl __next40pxDefaultSize __nextHasNoMarginBottom
								label={ __( 'Search terms', 'blockova' ) } value={ termSearch }
								maxLength={ maxLabelLength } onChange={ setTermSearch }
							/>
							<SelectControl __next40pxDefaultSize __nextHasNoMarginBottom multiple
								label={ __( 'Included terms', 'blockova' ) }
								value={ settings.termIds.map( String ) }
								options={ terms }
								help={ __( 'Choose up to 12 terms to restrict the library. Leave the selection empty to include the whole taxonomy.', 'blockova' ) }
								disabled={ ! options }
								onChange={ changeTerms }
							/>
							{ settings.termIds.length > 0 && (
								<Button variant="tertiary" onClick={ () => changeTerms( [] ) }>
									{ __( 'Clear included terms', 'blockova' ) }
								</Button>
							) }
							<SelectControl __next40pxDefaultSize __nextHasNoMarginBottom
								label={ __( 'Initial filter term', 'blockova' ) }
								value={ String( settings.initialTerm ) }
								options={ [
									{ value: '0', label: __( 'All included terms', 'blockova' ) },
									...initialOptions,
									...( settings.initialTerm && ! initialVisible
										? [ { value: String( settings.initialTerm ), label: __( 'Saved filter term', 'blockova' ), disabled: true } ] : [] ),
								] }
								onChange={ ( value ) => setAttributes( { initialTerm: initialTermFor( Number( value ), settings.termIds ) } ) }
							/>
						</>
					) }
					{ optionsRequest.result.status === 'error' && (
						<Notice status="warning" isDismissible={ false }>
							<p>{ __( 'Query options could not be loaded.', 'blockova' ) }</p>
							<Button variant="secondary" onClick={ optionsRequest.retry }>{ __( 'Retry query options', 'blockova' ) }</Button>
							<Button variant="tertiary" onClick={ () => {
								setTermSearch( '' );
								setAttributes( { postType: 'post', taxonomy: '', termIds: [], initialTerm: 0 } );
							} }>
								{ __( 'Reset query source', 'blockova' ) }
							</Button>
						</Notice>
					) }
					<SelectControl __next40pxDefaultSize __nextHasNoMarginBottom
						label={ __( 'Results per page', 'blockova' ) }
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
				<PanelBody title={ __( 'Visitor controls', 'blockova' ) } initialOpen={ false }>
					<ToggleControl __nextHasNoMarginBottom
						label={ __( 'Show search', 'blockova' ) }
						checked={ settings.showSearch }
						onChange={ ( showSearch ) => setAttributes( { showSearch } ) }
					/>
					{ settings.showSearch && (
						<>
							<TextControl __next40pxDefaultSize __nextHasNoMarginBottom
								label={ __( 'Search label', 'blockova' ) } placeholder={ __( 'Search resources', 'blockova' ) }
								value={ labelInputValue( attributes.searchLabel ) }
								onChange={ ( searchLabel ) => setAttributes( { searchLabel: labelInputValue( searchLabel ) } ) }
							/>
							<TextControl __next40pxDefaultSize __nextHasNoMarginBottom
								label={ __( 'Search placeholder', 'blockova' ) }
								value={ labelInputValue( attributes.searchPlaceholder ) }
								onChange={ ( searchPlaceholder ) => setAttributes( { searchPlaceholder: labelInputValue( searchPlaceholder ) } ) }
							/>
						</>
					) }
					<ToggleControl __nextHasNoMarginBottom
						label={ __( 'Show taxonomy filter', 'blockova' ) }
						checked={ settings.showFilters }
						onChange={ ( showFilters ) => setAttributes( { showFilters } ) }
					/>
					<ToggleControl __nextHasNoMarginBottom
						label={ __( 'Show pagination', 'blockova' ) }
						checked={ settings.showPagination }
						onChange={ ( showPagination ) => setAttributes( { showPagination } ) }
					/>
				</PanelBody>
				<PanelBody title={ __( 'Display', 'blockova' ) } initialOpen={ false }>
					<CardDisplayControls settings={ settings } onChange={ setAttributes } />
					{ settings.showExcerpt && (
						<RangeControl __next40pxDefaultSize __nextHasNoMarginBottom
							label={ __( 'Excerpt length', 'blockova' ) } value={ settings.excerptLength } min={ 0 } max={ 60 }
							onChange={ ( excerptLength ) => { if ( excerptLength !== undefined ) setAttributes( { excerptLength } ); } }
						/>
					) }
				</PanelBody>
				<PanelBody title={ __( 'Layout', 'blockova' ) } initialOpen={ false }>
					<p>{ __( 'The editor may show fewer columns to keep cards readable. The published library uses the settings below.', 'blockova' ) }</p>
					{ ( [
						[ 'columnsDesktop', __( 'Desktop columns', 'blockova' ), 0, 6 ],
						[ 'columnsTablet', __( 'Tablet columns', 'blockova' ), 0, 6 ],
						[ 'columnsMobile', __( 'Mobile columns', 'blockova' ), 1, 2 ],
						[ 'gridGap', __( 'Grid gap (px)', 'blockova' ), 0, 64 ],
					] as const ).map( ( [ key, control, min, max ] ) => (
						<RangeControl key={ key } __next40pxDefaultSize __nextHasNoMarginBottom
							label={ control } value={ settings[ key ] } min={ min } max={ max }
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
						onChange={ ( imageRatio: ResourceLibraryAttributes['imageRatio'] ) => setAttributes( { imageRatio } ) }
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps } style={ canvasStyle }>
				{ preview.result.status === 'loading' && <LoadingCards prefix={ prefix } label={ __( 'Loading resources…', 'blockova' ) } /> }
				{ preview.result.status === 'error' && <PreviewError retry={ preview.retry } /> }
				{ preview.result.status === 'ready' && (
					preview.result.data.items.length
						? <EditorCards prefix={ prefix } items={ preview.result.data.items } settings={ settings } />
						: <p className={ `${ prefix }__status` } role="status">{ __( 'No published resources match these settings.', 'blockova' ) }</p>
				) }
			</div>
		</>
	);
}
