import { registerBlockType } from '@wordpress/blocks';

import metadata from './block.json';
import Edit from './edit';
import type { QueryGridAttributes } from './contracts';
import './style.scss';
import './editor.scss';

registerBlockType< QueryGridAttributes >( metadata.name, {
	edit: Edit,
	save: () => null,
} );
