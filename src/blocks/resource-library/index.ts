import { registerBlockType } from '@wordpress/blocks';

import metadata from './block.json';
import Edit from './edit';
import type { ResourceLibraryAttributes } from './editor-contracts';
import './style.scss';
import './editor.scss';

registerBlockType< ResourceLibraryAttributes >( metadata.name, {
	edit: Edit,
	save: () => null,
} );
