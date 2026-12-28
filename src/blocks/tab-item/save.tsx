import { InnerBlocks, useBlockProps } from '@wordpress/block-editor';
import type { BlockSaveProps } from '@wordpress/blocks';

import { normalizeLabel } from '../tabs/contracts';

export interface TabItemAttributes {
	label: string;
}

export default function Save( { attributes }: BlockSaveProps< TabItemAttributes > ) {
	return (
		<section { ...useBlockProps.save() }>
			<h3 className="blockova-tab-item__label">{ normalizeLabel( attributes.label ) || 'Tab' }</h3>
			<div className="blockova-tab-item__content"><InnerBlocks.Content /></div>
		</section>
	);
}
