import { registerBlockType } from '@wordpress/blocks';

import metadata from './block.json';
import Edit from './edit';
import type { CollectionAttributes } from './contracts';
import './style.scss';
import './editor.scss';

registerBlockType<CollectionAttributes>( metadata.name, { edit: Edit, save: () => null } );