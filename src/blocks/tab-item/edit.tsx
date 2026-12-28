import { InnerBlocks, useBlockProps } from '@wordpress/block-editor';
import type { BlockEditProps } from '@wordpress/blocks';
import { TextControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';

import { MAX_TAB_LABEL, normalizeLabel } from '../tabs/contracts';
import metadata from './block.json';
import type { TabItemAttributes } from './save';

const template: [ string ][] = [ [ 'core/paragraph' ] ];

export default function Edit( { attributes, isSelected, setAttributes }: BlockEditProps< TabItemAttributes > ) {
	const blockProps = useBlockProps();
	return (
		<section { ...blockProps }>
			{ isSelected ? (
				<TextControl __next40pxDefaultSize __nextHasNoMarginBottom maxLength={ MAX_TAB_LABEL }
					label={ __( 'Tab label', 'blockova' ) }
					value={ attributes.label } onChange={ ( label ) => setAttributes( { label } ) }
				/>
			) : <h3 className="blockova-tab-item__label">{ normalizeLabel( attributes.label ) || __( 'Tab', 'blockova' ) }</h3> }
			<div className="blockova-tab-item__content">
				<InnerBlocks allowedBlocks={ metadata.allowedBlocks } template={ template } templateLock={ false } />
			</div>
		</section>
	);
}
