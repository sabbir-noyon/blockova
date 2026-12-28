import { InnerBlocks, useBlockProps } from '@wordpress/block-editor';
import type { BlockSaveProps } from '@wordpress/blocks';

import { normalizeDefaultIndex, normalizeLabel } from './contracts';
import type { TabsAttributes } from './contracts';

export default function Save( { attributes }: BlockSaveProps< TabsAttributes > ) {
	return (
		<div { ...useBlockProps.save() }
			data-default-index={ String( normalizeDefaultIndex( attributes.defaultIndex ) ) }
			data-tablist-label={ normalizeLabel( attributes.tabListLabel ) || undefined }
		>
			<InnerBlocks.Content />
		</div>
	);
}
