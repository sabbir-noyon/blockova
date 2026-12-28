import { registerBlockType } from '@wordpress/blocks';

import metadata from './block.json';
import deprecated from './deprecated';
import type { LegacyTabItemAttributes } from './deprecated';
import Edit from './edit';
import Save from './save';
import type { TabItemAttributes } from './save';
import './editor.scss';

registerBlockType< TabItemAttributes, LegacyTabItemAttributes >( metadata.name, { edit: Edit, save: Save, deprecated } );
