import { InnerBlocks, InspectorControls, useBlockProps } from '@wordpress/block-editor';
import { registerBlockType } from '@wordpress/blocks';
import type { BlockEditProps } from '@wordpress/blocks';
import { PanelBody, TextControl, ToggleControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';

import { accordionItemIcon } from '../../shared/block-icons';
import metadata from './block.json';
import { accordionLabel } from './label';

type Attributes = { title: string; initiallyOpen: boolean };
const template: [ string, Record<string, unknown> ][] = [ [ 'core/paragraph', {} ] ];

function Edit( { attributes, setAttributes }: BlockEditProps<Attributes> ) {
	const blockProps = useBlockProps();
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'Accordion item settings', 'blockova' ) }>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'Initially open', 'blockova' ) }
						help={ __( 'Controls the published page. All sections stay open for editing.', 'blockova' ) }
						checked={ attributes.initiallyOpen === true }
						onChange={ ( initiallyOpen ) => setAttributes( { initiallyOpen } ) }
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				<div className="blockova-accordion-item__editor-title">
					<TextControl
						__next40pxDefaultSize
						__nextHasNoMarginBottom
						label={ __( 'Item title', 'blockova' ) }
						placeholder={ __( 'Accordion item', 'blockova' ) }
						value={ typeof attributes.title === 'string' ? attributes.title : '' }
						maxLength={ 160 }
						onChange={ ( title ) => setAttributes( { title } ) }
					/>
				</div>
				<div className="blockova-accordion-item__editor-content">
					<InnerBlocks allowedBlocks={ metadata.allowedBlocks } template={ template } templateLock={ false } />
				</div>
			</div>
		</>
	);
}

function Save( { attributes }: { attributes: Attributes } ) {
	const blockProps = useBlockProps.save();
	return (
		<details { ...blockProps } open={ attributes.initiallyOpen === true || undefined }>
			<summary className="blockova-accordion-item__title">{ accordionLabel( attributes.title ) }</summary>
			<div className="blockova-accordion-item__content"><InnerBlocks.Content /></div>
		</details>
	);
}

registerBlockType<Attributes>( metadata.name, { icon: accordionItemIcon, edit: Edit, save: Save } );
