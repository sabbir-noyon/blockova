import { registerBlockType } from '@wordpress/blocks';

import { contentCollectionIcon } from '../../shared/block-icons';
import metadata from './block.json';
import Edit from './edit';
import type { CollectionAttributes } from './contracts';
import './style.scss';
import './editor.scss';

registerBlockType<CollectionAttributes>( metadata.name, { icon: contentCollectionIcon, edit: Edit, save: () => null } );
