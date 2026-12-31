// The WordPress 6.8-aligned editor packages omit their declarations.
// Describe the documented APIs this block uses with server-registered metadata.
declare module '@wordpress/block-editor' {
	import type { ComponentType, HTMLAttributes, PropsWithChildren } from 'react';

	export const InspectorControls: ComponentType< PropsWithChildren >;
	export function useBlockProps(): HTMLAttributes< HTMLDivElement >;
}

declare module '@wordpress/blocks' {
	import type { ComponentType, ReactElement } from 'react';

	export interface BlockEditProps< Attributes > {
		attributes: Attributes;
		setAttributes: ( attributes: Partial< Attributes > ) => void;
		context?: { postId?: unknown; postType?: unknown };
	}

	export function registerBlockType< Attributes >(
		name: string,
		settings: {
			icon?: ReactElement;
			edit: ComponentType< BlockEditProps< Attributes > >;
			save: () => null;
		}
	): unknown;
}
