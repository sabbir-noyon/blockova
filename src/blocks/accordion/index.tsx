import { InnerBlocks, InspectorControls, useBlockProps } from '@wordpress/block-editor';
import { registerBlockType } from '@wordpress/blocks';
import type { BlockEditProps } from '@wordpress/blocks';
import { PanelBody, ToggleControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';

import { accordionIcon } from '../../shared/block-icons';
import metadata from './block.json';
import './style.scss';
import './editor.scss';

type Attributes = { exclusive: boolean };

const item = 'blockova/accordion-item';
const template: [ string, Record<string, unknown> ][] = [
	[ item, { title: __( 'First item', 'blockova' ), initiallyOpen: true } ],
	[ item, { title: __( 'Second item', 'blockova' ) } ],
];

function Edit( { attributes, setAttributes }: BlockEditProps<Attributes> ) {
	const blockProps = useBlockProps();
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'Accordion settings', 'blockova' ) }>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'Exclusive opening', 'blockova' ) }
						help={ __( 'Keep one section open at a time when the page is enhanced.', 'blockova' ) }
						checked={ attributes.exclusive === true }
						onChange={ ( exclusive ) => setAttributes( { exclusive } ) }
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				<InnerBlocks
					allowedBlocks={ metadata.allowedBlocks }
					template={ template }
					templateLock={ false }
					renderAppender={ InnerBlocks.ButtonBlockAppender }
				/>
			</div>
		</>
	);
}

function Save( { attributes }: { attributes: Attributes } ) {
	const blockProps = useBlockProps.save();
	return (
		<div { ...blockProps } data-mode={ attributes.exclusive === true ? 'exclusive' : undefined }>
			<InnerBlocks.Content />
		</div>
	);
}

registerBlockType<Attributes>( metadata.name, { icon: accordionIcon, edit: Edit, save: Save } );
