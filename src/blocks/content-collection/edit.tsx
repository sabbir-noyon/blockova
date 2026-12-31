import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import type { BlockEditProps } from '@wordpress/blocks';
import { Button, Notice, PanelBody, SelectControl, TextControl } from '@wordpress/components';
import { useLayoutEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

import { CardDisplayControls, EditorCards, LoadingCards, PostTypeControl, PreviewError } from '../../shared/editor-cards';
import { editorPath, useEditorRequest } from '../../shared/editor-content';
import type { CardResponse, EditorOptions } from '../../shared/editor-content';
import { moveSelection, normalizeCollection } from './contracts';
import type { CollectionAttributes } from './contracts';

const prefix = 'blockova-content-collection';
const selectionLimit = 12;
type SearchResponse = CardResponse & { page: number; total: number; totalPages: number; accessibleTotal: number };

export default function Edit( { attributes, setAttributes }: BlockEditProps<CollectionAttributes> ) {
	const blockProps = useBlockProps();
	const settings = normalizeCollection( attributes );
	const { selectedIds } = settings;
	const display = { ...settings, showDate: false };
	const [ search, setSearch ] = useState( '' );
	const [ postType, setPostType ] = useState( '' );
	const [ page, setPage ] = useState( 1 );
	const [ announcement, setAnnouncement ] = useState( '' );
	const pendingFocus = useRef( '' );
	const actions = useRef( new Map<string, HTMLButtonElement>() );
	const searchRef = useRef<HTMLInputElement>( null );
	useLayoutEffect( () => {
		if ( pendingFocus.current ) {
			const control = actions.current.get( pendingFocus.current ) ?? searchRef.current;
			pendingFocus.current = '';
			control?.focus();
		}
	}, [ selectedIds ] );

	function actionRef( key: string, button: HTMLButtonElement | null ) {
		if ( button ) {
			actions.current.set( key, button );
		} else {
			actions.current.delete( key );
		}
	}

	const options = useEditorRequest<EditorOptions>( editorPath( 'editor-options', {} ) );
	const selected = useEditorRequest<CardResponse>( selectedIds.length
		? editorPath( 'collection-preview', { selectedIds: [ ...selectedIds ].sort( ( a, b ) => a - b ) } )
		: ''
	);
	const results = useEditorRequest<SearchResponse>(
		editorPath( 'content-search', { postType, search: search.trim(), page } ), 300, `${ postType }:${ search.trim() }`
	);
	const cards = new Map( selected.result.status === 'ready' ? selected.result.data.items.map( ( item ) => [ item.id, item ] ) : [] );
	const orderedCards = selectedIds.flatMap( ( id ) => {
		const card = cards.get( id );
		return card ? [ card ] : [];
	} );
	const full = selectedIds.length >= selectionLimit;
	const pagination = results.result.status === 'ready' ? results.result.data : results.retained;
	const canGoBack = results.result.status === 'ready' && results.result.data.page > 1;
	const canGoForward = results.result.status === 'ready' && results.result.data.page < results.result.data.totalPages;

	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'Collection', 'blockova' ) }>
					<TextControl __next40pxDefaultSize __nextHasNoMarginBottom
						label={ __( 'Collection heading', 'blockova' ) }
						value={ settings.heading } maxLength={ 120 }
						onChange={ ( heading ) => setAttributes( { heading } ) }
					/>
					<SelectControl __next40pxDefaultSize __nextHasNoMarginBottom
						label={ __( 'Collection layout', 'blockova' ) } value={ settings.layout }
						options={ [
							{ value: 'cards', label: __( 'Cards', 'blockova' ) },
							{ value: 'list', label: __( 'List', 'blockova' ) },
						] }
						onChange={ ( value ) => setAttributes( { layout: value === 'list' ? 'list' : 'cards' } ) }
					/>
				</PanelBody>
				<PanelBody title={ __( 'Display', 'blockova' ) }>
					<CardDisplayControls settings={ display } onChange={ setAttributes } includeDate={ false } />
				</PanelBody>
			</InspectorControls>

			<div { ...blockProps } className={ `${ blockProps.className ?? '' } is-layout-${ settings.layout }` }>
				{ settings.heading.trim() && <h2 className="blockova-content-collection__heading">{ settings.heading }</h2> }
				{ selectedIds.length > 0 && selected.result.status === 'loading' && <LoadingCards prefix={ prefix } label={ __( 'Loading selected content…', 'blockova' ) } /> }
				{ selectedIds.length > 0 && selected.result.status === 'error' && <PreviewError retry={ selected.retry } /> }
				{ orderedCards.length > 0 && <EditorCards items={ orderedCards } settings={ display } prefix={ prefix } /> }

				<div className="blockova-content-collection__editor">
					<div className="blockova-content-collection__editor-heading">
						<h3>{ __( 'Selected content', 'blockova' ) }</h3>
						<span>
							{ /* translators: 1: Selected item count. 2: Maximum item count. */ }
							{ sprintf( __( '%1$d of %2$d selected', 'blockova' ), selectedIds.length, selectionLimit ) }
						</span>
					</div>
					<p className="screen-reader-text" role="status">{ announcement }</p>
					{ full && <p className={ `${ prefix }__status` }>{ __( 'Collection limit reached. Remove an item to add another.', 'blockova' ) }</p> }
					{ selectedIds.length === 0 && <p className={ `${ prefix }__status` }>{ __( 'Choose up to 12 published items.', 'blockova' ) }</p> }
					{ selectedIds.length > 0 && <ol className="blockova-content-collection__selection">
						{ selectedIds.map( ( id, index ) => {
							const card = cards.get( id );
							const title = card?.title ?? ( selected.result.status === 'ready' ? __( 'Unavailable item', 'blockova' ) : __( 'Selected item', 'blockova' ) );
							/* translators: 1: Item title or availability label. 2: Position in the collection. */
							const name = card ? title : sprintf( __( '%1$s (position %2$d)', 'blockova' ), title, index + 1 );
							return (
								<li key={ id }>
									<div className="blockova-content-collection__editor-row">
										<span className="blockova-content-collection__editor-title">{ title }</span>
										<span className="blockova-content-collection__actions">
											{ ( [ -1, 1 ] as const ).map( ( offset ) => {
												const ids = moveSelection( selectedIds, index, offset );
												return (
													<Button key={ offset } variant="secondary" size="compact" aria-disabled={ ids === selectedIds }
														ref={ ( button ) => actionRef( `${ id }:${ offset }`, button ) }
														label={ offset === -1
															/* translators: %s: Selected post title or availability label. */
															? sprintf( __( 'Move up: %s', 'blockova' ), name )
															/* translators: %s: Selected post title or availability label. */
															: sprintf( __( 'Move down: %s', 'blockova' ), name )
														}
														onClick={ () => {
															if ( ids !== selectedIds ) {
																pendingFocus.current = `${ id }:${ offset }`;
																setAttributes( { selectedIds: ids } );
																/* translators: 1: Item title. 2: New position in the collection. */
																setAnnouncement( sprintf( __( 'Moved %1$s to position %2$d.', 'blockova' ), title, index + offset + 1 ) );
															}
														} }
													>{ offset === -1 ? __( 'Move up', 'blockova' ) : __( 'Move down', 'blockova' ) }</Button>
												);
											} ) }
											<Button variant="secondary" size="compact"
												ref={ ( button ) => actionRef( `${ id }:remove`, button ) }
												/* translators: %s: Selected post title or availability label. */
												label={ sprintf( __( 'Remove %s', 'blockova' ), name ) }
												onClick={ () => {
													const neighbor = selectedIds[ index + 1 ] ?? selectedIds[ index - 1 ];
													pendingFocus.current = neighbor ? `${ neighbor }:remove` : 'search';
													setAttributes( { selectedIds: selectedIds.filter( ( selectedId ) => selectedId !== id ) } );
													/* translators: %s: Removed post title or availability label. */
													setAnnouncement( sprintf( __( 'Removed %s.', 'blockova' ), title ) );
												} }
											>{ __( 'Remove', 'blockova' ) }</Button>
										</span>
									</div>
								</li>
							);
						} ) }
					</ol> }

					<h3>{ __( 'Add published content', 'blockova' ) }</h3>
					<div className="blockova-content-collection__editor-fields">
						<TextControl __next40pxDefaultSize __nextHasNoMarginBottom
							label={ __( 'Search published content', 'blockova' ) } value={ search } maxLength={ 100 }
							ref={ searchRef }
							onChange={ ( value ) => { setSearch( value ); setPage( 1 ); } }
						/>
						<PostTypeControl value={ postType }
							options={ [
								{ value: '', label: __( 'All post types', 'blockova' ) },
								...( options.result.status === 'ready' ? options.result.data.postTypes : [] ),
							] }
							onChange={ ( value ) => { setPostType( value ); setPage( 1 ); } }
						/>
					</div>
					{ options.result.status === 'error' && <Button variant="secondary" onClick={ options.retry }>{ __( 'Retry post types', 'blockova' ) }</Button> }
					{ results.result.status === 'loading' && <LoadingCards prefix={ prefix } label={ __( 'Searching published content…', 'blockova' ) } /> }
					{ results.result.status === 'error' && (
						<Notice status="error" isDismissible={ false } className="blockova-editor-preview-error">
							<p>{ __( 'Content search could not be loaded.', 'blockova' ) }</p>
							<Button variant="secondary" onClick={ results.retry }>{ __( 'Retry search', 'blockova' ) }</Button>
						</Notice>
					) }
					{ results.result.status === 'ready' && (
						<>
							{ results.result.data.items.length === 0 && <p className={ `${ prefix }__status` } role="status">{ __( 'No published content matched your search.', 'blockova' ) }</p> }
							{ results.result.data.items.length > 0 && <ul className="blockova-content-collection__editor-results" role="list">
								{ results.result.data.items.map( ( item ) => {
									const added = selectedIds.includes( item.id );
									const addLabel = added
										/* translators: %s: Post title selected for this collection. */
										? sprintf( __( 'Added: %s', 'blockova' ), item.title )
										/* translators: %s: Post title to add. */
										: sprintf( __( 'Add %s', 'blockova' ), item.title );
									return (
										<li key={ item.id } className="blockova-content-collection__editor-row">
											<span className="blockova-content-collection__editor-title">{ item.title }</span>
											<Button variant={ added ? 'tertiary' : 'secondary' } size="compact" aria-disabled={ full || added }
												label={ addLabel }
												onClick={ () => {
													if ( full || added ) {
														return;
													}
													setAttributes( { selectedIds: [ ...selectedIds, item.id ] } );
													/* translators: %s: Added post title. */
													setAnnouncement( sprintf( __( 'Added %s.', 'blockova' ), item.title ) );
												} }
											>{ added ? __( 'Added', 'blockova' ) : __( 'Add', 'blockova' ) }</Button>
										</li>
									);
								} ) }
							</ul> }
						</>
					) }
					{ pagination && pagination.totalPages > 1 && (
						<div className="blockova-content-collection__actions" role="group" aria-label={ __( 'Search result pages', 'blockova' ) }>
							<Button variant="secondary" aria-disabled={ ! canGoBack } onClick={ () => {
								if ( canGoBack ) setPage( pagination.page - 1 );
							} }>{ __( 'Previous search results', 'blockova' ) }</Button>
							<span>
								{ /* translators: 1: Current search page. 2: Total search pages. */ }
								{ sprintf( __( 'Page %1$d of %2$d', 'blockova' ), pagination.page, pagination.totalPages ) }
							</span>
							<Button variant="secondary" aria-disabled={ ! canGoForward } onClick={ () => {
								if ( canGoForward ) setPage( pagination.page + 1 );
							} }>{ __( 'Next search results', 'blockova' ) }</Button>
						</div>
					) }
				</div>
			</div>
		</>
	);
}
