import { registerBlockType } from '@wordpress/blocks';

import { tabsIcon } from '../../shared/block-icons';
import metadata from './block.json';
import type { TabsAttributes } from './contracts';
import Edit from './edit';
import Save from './save';
import './style.scss';
import './editor.scss';

registerBlockType< TabsAttributes >( metadata.name, { icon: tabsIcon, edit: Edit, save: Save } );
