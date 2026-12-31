import { registerBlockType } from '@wordpress/blocks';

import { resourceLibraryIcon } from '../../shared/block-icons';
import metadata from './block.json';
import Edit from './edit';
import type { ResourceLibraryAttributes } from './editor-contracts';
import './style.scss';
import './editor.scss';

registerBlockType< ResourceLibraryAttributes >( metadata.name, {
	icon: resourceLibraryIcon,
	edit: Edit,
	save: () => null,
} );
