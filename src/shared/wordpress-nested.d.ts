declare module '@wordpress/block-editor' {
	import type { ComponentType, HTMLAttributes, PropsWithChildren } from 'react';
	import type { ReduxStoreConfig, StoreDescriptor } from '@wordpress/data';

	type BlockTemplate = Array< [ string, Record< string, unknown >?, BlockTemplate? ] >;

	export const BlockControls: ComponentType< PropsWithChildren >;
	export const InnerBlocks: ComponentType< {
		allowedBlocks?: string[];
		template?: BlockTemplate;
		templateLock?: false | 'all' | 'insert' | 'contentOnly';
		renderAppender?: false | ( () => React.ReactNode );
	} > & {
		ButtonBlockAppender: () => React.JSX.Element;
		Content: ComponentType;
	};
	export namespace useBlockProps {
		function save( props?: HTMLAttributes< HTMLElement > ): HTMLAttributes< HTMLElement >;
	}

	export const store: StoreDescriptor< ReduxStoreConfig< unknown, {
		selectBlock: ( clientId: string, initialPosition?: number | null ) => void;
	}, {
		getSelectedBlockClientId: ( state: unknown ) => string | null;
		getBlockParents: ( state: unknown, clientId: string ) => string[];
		getBlocks: ( state: unknown, clientId: string ) => Array< {
			clientId: string;
			name: string;
			attributes: Record< string, unknown >;
		} >;
	} > >;
}

declare module '@wordpress/blocks' {
	import type { ComponentType, ReactElement, ReactNode } from 'react';

	export interface BlockEditProps< Attributes > {
		attributes: Attributes;
		clientId: string;
		isSelected: boolean;
	}

	export interface BlockSaveProps< Attributes > {
		attributes: Attributes;
	}

	export interface BlockDeprecation< PreviousAttributes, Attributes > {
		attributes: Record< string, unknown >;
		supports?: Record< string, unknown >;
		save: ( props: BlockSaveProps< PreviousAttributes > ) => ReactNode;
		migrate: ( attributes: PreviousAttributes, innerBlocks: unknown[] ) => [ Attributes, unknown[] ];
	}

	export function registerBlockType< Attributes, PreviousAttributes = Attributes >(
		name: string,
		settings: {
			icon?: ReactElement;
			edit: ComponentType< BlockEditProps< Attributes > >;
			save: ( props: BlockSaveProps< Attributes > ) => ReactNode;
			deprecated?: BlockDeprecation< PreviousAttributes, Attributes >[];
		}
	): unknown;
}
