<?php
/**
 * Verify nested parent and child block registration in actual WordPress.
 *
 * @package Blockova
 */

if ( ! defined( 'WP_CLI' ) || ! WP_CLI || '1' !== getenv( 'BLOCKOVA_TEST_ALLOW_FIXTURES' ) ) {
	exit( 1 );
}

$blockova_registry = WP_Block_Type_Registry::get_instance();
$blockova_types    = array_filter(
	array_keys( $blockova_registry->get_all_registered() ),
	static fn( string $name ): bool => str_starts_with( $name, 'blockova/' )
);
sort( $blockova_types );
if ( array( 'blockova/accordion', 'blockova/accordion-item', 'blockova/content-collection', 'blockova/query-grid', 'blockova/resource-library', 'blockova/tab-item', 'blockova/tabs' ) !== $blockova_types ) {
	WP_CLI::error( 'Expected exactly seven Blockova registrations.' );
}

foreach ( array(
	'accordion' => 'accordion-item',
	'tabs'      => 'tab-item',
) as $blockova_root => $blockova_item ) {
	$blockova_parent_name = 'blockova/' . $blockova_root;
	$blockova_child_name  = 'blockova/' . $blockova_item;
	$blockova_parent      = $blockova_registry->get_registered( $blockova_parent_name );
	$blockova_child       = $blockova_registry->get_registered( $blockova_child_name );
	if ( 3 !== $blockova_parent->api_version || 3 !== $blockova_child->api_version || $blockova_parent->is_dynamic() || $blockova_child->is_dynamic() ) {
		WP_CLI::error( 'Nested blocks must use static API v3 registration.' );
	}
	if ( array( $blockova_child_name ) !== $blockova_parent->allowed_blocks || array( $blockova_parent_name ) !== $blockova_child->parent ) {
		WP_CLI::error( 'The native parent/child restrictions differ from the saved contract.' );
	}
	if ( 'accordion' === $blockova_root && ( $blockova_parent->view_script_handles || ! wp_script_is( 'blockova-accordion-view-script', 'registered' ) ) ) {
		WP_CLI::error( 'Accordion enhancement must be registered for exclusive use only.' );
	}
	if ( 'tabs' === $blockova_root && count( $blockova_parent->view_script_handles ) + count( $blockova_parent->view_script_module_ids ) !== 1 ) {
		WP_CLI::error( 'Expected one Tabs-specific interaction entry.' );
	}
}

foreach ( array( 'blockova/query-grid', 'blockova/content-collection' ) as $blockova_name ) {
	$blockova_type = $blockova_registry->get_registered( $blockova_name );
	if ( ! $blockova_type->is_dynamic() || $blockova_type->view_script_handles || $blockova_type->view_script_module_ids ) {
		WP_CLI::error( 'The editorial blocks must retain dynamic, script-free public rendering.' );
	}
}
WP_CLI::success( 'Native registrations, nested static contracts and editorial asset scope verified.' );
