<?php
/**
 * Verify the Resource Library registration and public query integration.
 *
 * @package Blockova
 */

use Blockova\Http\ResourceDescriptor;

if ( ! defined( 'WP_CLI' ) || ! WP_CLI || '1' !== getenv( 'BLOCKOVA_TEST_ALLOW_FIXTURES' ) ) {
	exit( 1 );
}

$blockova_registry = WP_Block_Type_Registry::get_instance();
$blockova_resource = $blockova_registry->get_registered( 'blockova/resource-library' );
if (
	! $blockova_resource || ! $blockova_resource->is_dynamic()
	|| 3 !== $blockova_resource->api_version
	|| array( 'blockova-resource-library-view-script-module' ) !== $blockova_resource->view_script_module_ids
	|| $blockova_resource->view_script_handles
) {
	WP_CLI::error( 'Resource Library must register one native frontend module and a dynamic API v3 render.' );
}

register_post_type(
	'blockova_wp_probe',
	array(
		'public'       => true,
		'show_in_rest' => true,
	)
);
$blockova_query = array(
	'postType' => 'blockova_wp_probe',
	'perPage'  => 1,
	'orderBy'  => 'title',
	'order'    => 'asc',
);
foreach ( array( 'Alder alpha', 'Beech beta', 'Cedar target', 'Hidden draft', 'Hidden secret' ) as $blockova_title ) {
	$blockova_result = wp_insert_post(
		array(
			'post_type'     => 'blockova_wp_probe',
			'post_title'    => $blockova_title,
			'post_status'   => 'Hidden draft' === $blockova_title ? 'draft' : 'publish',
			'post_password' => 'Hidden secret' === $blockova_title ? 'fixture-only' : '',
		),
		true
	);
	if ( ! $blockova_result || is_wp_error( $blockova_result ) ) {
		WP_CLI::error( 'Could not create the Resource Library integration probe.' );
	}
}
$blockova_html = do_blocks( '<!-- wp:blockova/resource-library ' . wp_json_encode( $blockova_query ) . ' /-->' );
if ( ! str_contains( $blockova_html, 'Alder alpha' ) || str_contains( $blockova_html, 'Hidden secret' ) ) {
	WP_CLI::error( 'The Resource Library did not emit the public first page.' );
}

$blockova_descriptor = ResourceDescriptor::issue( $blockova_query );
if ( is_wp_error( $blockova_descriptor ) ) {
	WP_CLI::error( 'Could not issue the Resource Library configuration.' );
}
$blockova_request = new WP_REST_Request( 'GET', '/blockova/v1/resources' );
$blockova_request->set_query_params(
	array(
		'descriptor' => $blockova_descriptor,
		'search'     => 'target',
		'page'       => 2,
	)
);
$blockova_response = rest_do_request( $blockova_request );
$blockova_payload  = $blockova_response->get_data();
if (
	200 !== $blockova_response->get_status() || 1 !== $blockova_payload['page']
	|| 1 !== $blockova_payload['total'] || array( 'Cedar target' ) !== array_column( $blockova_payload['items'], 'title' )
) {
	WP_CLI::error( 'Resource search must span the full public result set and clamp an empty offset.' );
}
WP_CLI::success( 'Native Resource Library module, first-page markup and bounded signed resource search verified.' );
