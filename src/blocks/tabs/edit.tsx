import { BlockControls, InnerBlocks, InspectorControls, store as blockEditorStore, useBlockProps } from '@wordpress/block-editor';
import type { BlockEditProps } from '@wordpress/blocks';
import { Button, PanelBody, SelectControl, TextControl, ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useEffect, useRef } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

import { followDefaultItem, MAX_DEFAULT_INDEX, MAX_TAB_LABEL, normalizeDefaultIndex, normalizeLabel, TAB_ITEM_NAME } from './contracts';
import type { TabsAttributes } from './contracts';

const allowedBlocks = [ TAB_ITEM_NAME ];

export default function Edit( { attributes, clientId, setAttributes }: BlockEditProps< TabsAttributes > ) {
	const blockProps = useBlockProps();
	const { blocks, editingItem } = useSelect( ( select ) => {
		const editor = select( blockEditorStore );
		const selected = editor.getSelectedBlockClientId();
		const selectionPath = selected ? [ ...editor.getBlockParents( selected ), selected ] : [];
		const parentIndex = selectionPath.indexOf( clientId );
		return {
			blocks: editor.getBlocks( clientId ),
			editingItem: parentIndex === -1 ? undefined : selectionPath[ parentIndex + 1 ],
		};
	}, [ clientId ] );
	const items = blocks.filter( ( item ) => item.name === TAB_ITEM_NAME );
	const signature = items.map( ( item ) => item.clientId ).join( '\n' );
	const previous = useRef< { signature: string; index: number } >();
	const activeIndex = normalizeDefaultIndex( attributes.defaultIndex, items.length );
	const { selectBlock } = useDispatch( blockEditorStore );

	useEffect( () => {
		const previousState = previous.current;
		const order = signature ? signature.split( '\n' ) : [];
		const nextIndex = previousState && previousState.index === attributes.defaultIndex && previousState.signature !== signature
			? followDefaultItem( previousState.signature ? previousState.signature.split( '\n' ) : [], order, attributes.defaultIndex )
			: normalizeDefaultIndex( attributes.defaultIndex, order.length );
		previous.current = { signature, index: nextIndex };
		if ( nextIndex !== attributes.defaultIndex ) setAttributes( { defaultIndex: nextIndex } );
	}, [ attributes.defaultIndex, setAttributes, signature ] );

	const labels = items.map( ( item, index ) => {
		const label = normalizeLabel( item.attributes.label );
		/* translators: %d: Tab position. */
		return label || sprintf( __( 'Tab %d', 'blockova' ), index + 1 );
	} );
	const selectItem = ( client: string ) => { void selectBlock( client ); };

	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'Tabs settings', 'blockova' ) }>
					<TextControl __next40pxDefaultSize __nextHasNoMarginBottom maxLength={ MAX_TAB_LABEL }
						label={ __( 'Tab list label', 'blockova' ) }
						help={ __( 'Optional accessible name for this tab list.', 'blockova' ) }
						value={ attributes.tabListLabel } onChange={ ( tabListLabel ) => setAttributes( { tabListLabel } ) }
					/>
					<SelectControl __next40pxDefaultSize __nextHasNoMarginBottom
						label={ __( 'Default active tab', 'blockova' ) }
						help={ __( 'The tab visitors see first. The panel you edit can be different.', 'blockova' ) }
						value={ String( activeIndex ) } disabled={ items.length === 0 }
						options={ labels.slice( 0, MAX_DEFAULT_INDEX + 1 ).map( ( label, index ) => ( { label, value: String( index ) } ) ) }
						onChange={ ( value ) => setAttributes( { defaultIndex: normalizeDefaultIndex( Number( value ), items.length ) } ) }
					/>
				</PanelBody>
			</InspectorControls>
			{ items.length > 0 && (
				<BlockControls>
					<ToolbarGroup>
						<ToolbarButton onClick={ () => selectItem( items[ activeIndex ].clientId ) }>
							{ __( 'Edit default tab', 'blockova' ) }
						</ToolbarButton>
					</ToolbarGroup>
				</BlockControls>
			) }
			<div { ...blockProps }>
				{ items.length > 0 && (
					<div className="blockova-tabs__editor-navigation" role="group" aria-label={ __( 'Edit tab panels', 'blockova' ) }>
						{ items.map( ( item, index ) => (
							<Button key={ item.clientId } variant="secondary"
								aria-current={ item.clientId === editingItem ? 'true' : undefined }
								onClick={ () => selectItem( item.clientId ) }>
								{ labels[ index ] }
							</Button>
						) ) }
					</div>
				) }
				<InnerBlocks allowedBlocks={ allowedBlocks }
					template={ [
						[ TAB_ITEM_NAME, { label: __( 'First tab', 'blockova' ) } ],
						[ TAB_ITEM_NAME, { label: __( 'Second tab', 'blockova' ) } ],
					] }
					templateLock={ false } renderAppender={ InnerBlocks.ButtonBlockAppender }
				/>
			</div>
		</>
	);
}
