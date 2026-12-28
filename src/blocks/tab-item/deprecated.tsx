import { InnerBlocks, useBlockProps } from '@wordpress/block-editor';
import type { BlockDeprecation } from '@wordpress/blocks';

import type { TabItemAttributes } from './save';

export interface LegacyTabItemAttributes {
	title: string;
}

// Frozen pre-release fixture: the label used the title attribute and an h4.
const previous: BlockDeprecation< LegacyTabItemAttributes, TabItemAttributes > = {
	attributes: { title: { type: 'string', default: 'Tab' } },
	supports: { html: false, reusable: false },
	save: ( { attributes } ) => (
		<section { ...useBlockProps.save() }>
			<h4 className="blockova-tab-item__label">{ attributes.title || 'Tab' }</h4>
			<div className="blockova-tab-item__content"><InnerBlocks.Content /></div>
		</section>
	),
	migrate: ( { title }, innerBlocks ) => [ { label: title || 'Tab' }, innerBlocks ],
};

export default [ previous ];
