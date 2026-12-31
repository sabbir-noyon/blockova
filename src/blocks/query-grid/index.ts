import { registerBlockType } from '@wordpress/blocks';

import { queryGridIcon } from '../../shared/block-icons';
import metadata from './block.json';
import Edit from './edit';
import type { QueryGridAttributes } from './contracts';
import './style.scss';
import './editor.scss';

registerBlockType< QueryGridAttributes >( metadata.name, {
	icon: queryGridIcon,
	edit: Edit,
	save: () => null,
} );
