<?php
/**
 * Verify editorial REST behavior and signed public resource queries on disposable WordPress.
 *
 * Run BLOCKOVA_TEST_ALLOW_FIXTURES=1 wp eval-file tests/php/g2-rest.php.
 *
 * @package Blockova
 */

use Blockova\Http\ResourceDescriptor;

if ( ! defined( 'WP_CLI' ) || ! WP_CLI ) {
	return;
}
if ( '1' !== getenv( 'BLOCKOVA_TEST_ALLOW_FIXTURES' ) ) {
	WP_CLI::error( 'Set BLOCKOVA_TEST_ALLOW_FIXTURES=1 on a disposable site.' );
}

$blockova_check = static function ( bool $passed, string $message ): void {
	if ( ! $passed ) {
		throw new RuntimeException( $message ); // phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- Fixed CLI test assertions.
	}
};

$blockova_dispatch = static function ( string $route, array $parameters = array(), string $method = 'GET' ): WP_REST_Response {
	$request = new WP_REST_Request( $method, '/blockova/v1/' . $route );
	$request->set_query_params( $parameters );
	return rest_do_request( $request );
};

$blockova_prior      = get_current_user_id();
$blockova_admins     = get_users(
	array(
		'role'   => 'administrator',
		'number' => 1,
		'fields' => 'ID',
	)
);
$blockova_types      = array( 'blockova_rt_book', 'blockova_rt_internal' );
$blockova_taxonomy   = 'blockova_rt_topic';
$blockova_posts      = array();
$blockova_terms      = array();
$blockova_subscriber = 0;
$blockova_failure    = null;
$blockova_prefix     = 'Blockova REST ' . wp_generate_password( 8, false );

try {
	$blockova_check( (bool) $blockova_admins, 'A disposable administrator is required.' );
	$blockova_check( ! post_type_exists( $blockova_types[0] ) && ! post_type_exists( $blockova_types[1] ) && ! taxonomy_exists( $blockova_taxonomy ), 'Fixture registrations must be unused.' );
	$blockova_result = register_post_type(
		$blockova_types[0],
		array(
			'label'              => 'Resource books',
			'public'             => true,
			'publicly_queryable' => true,
			'show_in_rest'       => true,
		)
	);
	$blockova_check( ! is_wp_error( $blockova_result ), 'Public fixture type registered.' );
	$blockova_result = register_post_type(
		$blockova_types[1],
		array(
			'public'       => false,
			'show_in_rest' => true,
		)
	);
	$blockova_check( ! is_wp_error( $blockova_result ), 'Internal fixture type registered.' );
	$blockova_result = register_taxonomy(
		$blockova_taxonomy,
		$blockova_types[0],
		array(
			'public'       => true,
			'show_in_rest' => true,
		)
	);
	$blockova_check( ! is_wp_error( $blockova_result ), 'Public fixture taxonomy registered.' );

	wp_set_current_user( (int) $blockova_admins[0] );
	foreach ( array( 'Alpha', 'Beta' ) as $blockova_label ) {
		$blockova_term = wp_insert_term( $blockova_prefix . ' ' . $blockova_label, $blockova_taxonomy );
		$blockova_check( ! is_wp_error( $blockova_term ), 'Public fixture term exists.' );
		$blockova_terms[] = (int) $blockova_term['term_id'];
	}
	$blockova_insert  = static function ( string $title, int $term, array $attributes = array() ) use ( &$blockova_posts, $blockova_types, $blockova_taxonomy, $blockova_prefix, $blockova_check ): int {
		$id = wp_insert_post(
			array_merge(
				array(
					'post_type'   => $blockova_types[0],
					'post_title'  => $blockova_prefix . ' ' . $title,
					'post_status' => 'publish',
				),
				$attributes
			),
			true
		);
		$blockova_check( is_int( $id ) && $id > 0, 'Public REST fixture created.' );
		$blockova_posts[] = $id;
		if ( $term ) {
			$blockova_check( ! is_wp_error( wp_set_object_terms( $id, $term, $blockova_taxonomy ) ), 'Fixture term assigned.' );
		}
		return $id;
	};
	$blockova_a       = $blockova_insert( 'Alpha &lt;fixture&gt;', $blockova_terms[0] );
	$blockova_b       = $blockova_insert( 'Bravo', $blockova_terms[0] );
	$blockova_c       = $blockova_insert( 'Charlie', $blockova_terms[1] );
	$blockova_hidden  = array(
		$blockova_insert( 'Private', $blockova_terms[0], array( 'post_status' => 'private' ) ),
		$blockova_insert( 'Draft', $blockova_terms[0], array( 'post_status' => 'draft' ) ),
		$blockova_insert( 'Protected', $blockova_terms[0], array( 'post_password' => 'synthetic-fixture' ) ),
		$blockova_insert( 'Internal', 0, array( 'post_type' => $blockova_types[1] ) ),
	);
	$blockova_deleted = $blockova_insert( 'Deleted', $blockova_terms[0] );
	wp_delete_post( $blockova_deleted, true );

	$blockova_query = array(
		'postType' => $blockova_types[0],
		'taxonomy' => $blockova_taxonomy,
		'termIds'  => array( $blockova_terms[0] ),
		'perPage'  => 1,
		'orderBy'  => 'title',
		'order'    => 'asc',
	);
	$blockova_token = ResourceDescriptor::issue( $blockova_query );
	$blockova_check( is_string( $blockova_token ), 'Server issued an eligible descriptor.' );
	$blockova_check( ResourceDescriptor::issue( array_reverse( $blockova_query, true ) ) === $blockova_token, 'Fixed public configuration has a canonical descriptor.' );
	foreach (
		array(
			array( 'postType' => 'attachment' ),
			array( 'postType' => $blockova_types[1] ),
			array( 'taxonomy' => 'category' ),
			array( 'orderBy' => 'meta_value' ),
			array( 'termIds' => array( PHP_INT_MAX ) ),
			array( 'termIds' => array_fill( 0, 13, $blockova_terms[0] ) ),
			array( 'extra' => 'unapproved' ),
		) as $blockova_invalid_settings
	) {
		$blockova_check( is_wp_error( ResourceDescriptor::issue( array_replace( $blockova_query, $blockova_invalid_settings ) ) ), 'Invalid configuration cannot issue a descriptor.' );
	}

	$blockova_params = array( 'descriptor' => $blockova_token );
	$blockova_admin  = $blockova_dispatch( 'resources', $blockova_params );
	wp_set_current_user( 0 );
	$blockova_anon = $blockova_dispatch( 'resources', $blockova_params );
	$blockova_data = $blockova_anon->get_data();
	$blockova_check( 200 === $blockova_admin->get_status() && 200 === $blockova_anon->get_status() && $blockova_admin->get_data() === $blockova_data, 'Public descriptor resolves equivalent public data for administrators and anonymous visitors.' );
	$blockova_check( 2 === $blockova_data['total'] && 2 === $blockova_data['totalPages'] && 2 === $blockova_data['accessibleTotal'] && 1 === $blockova_data['page'], 'First public page has exact visibility-filtered counts.' );
	$blockova_check( array( $blockova_a ) === array_column( $blockova_data['items'], 'id' ), 'Signed taxonomy and order restrict the first item.' );
	$blockova_check( str_ends_with( $blockova_data['items'][0]['title'], 'Alpha <fixture>' ), 'Plain title text is returned as data.' );
	$blockova_check( array( 'id', 'title', 'url', 'excerpt', 'date', 'dateTime', 'image' ) === array_keys( $blockova_data['items'][0] ), 'Public response exposes only the card DTO.' );
	$blockova_check( 'no-store' === $blockova_anon->get_headers()['Cache-Control'], 'Public resource pages are private-cache independent.' );
	$blockova_second = $blockova_dispatch( 'resources', $blockova_params + array( 'page' => '2' ) )->get_data();
	$blockova_check( 2 === $blockova_second['page'] && array( $blockova_b ) === array_column( $blockova_second['items'], 'id' ), 'Second signed page resolves the next eligible item.' );
	$blockova_last = $blockova_dispatch( 'resources', $blockova_params + array( 'page' => 100 ) )->get_data();
	$blockova_check( 2 === $blockova_last['page'] && 2 === $blockova_last['totalPages'], 'An empty offset resolves to the valid final page.' );
	$blockova_match = $blockova_dispatch(
		'resources',
		$blockova_params + array(
			'search' => 'Bravo',
			'term'   => (string) $blockova_terms[0],
		)
	)->get_data();
	$blockova_check( 1 === $blockova_match['total'] && array( $blockova_b ) === array_column( $blockova_match['items'], 'id' ), 'Allowed search and term refine results within the descriptor.' );
	$blockova_empty = $blockova_dispatch( 'resources', $blockova_params + array( 'search' => str_repeat( '🍀', 100 ) ) );
	$blockova_check( 200 === $blockova_empty->get_status() && 0 === $blockova_empty->get_data()['total'] && 0 === $blockova_empty->get_data()['totalPages'] && 1 === $blockova_empty->get_data()['page'], 'Exactly 100 Unicode code points accept coherent empty pagination.' );
	$blockova_check( 404 === $blockova_dispatch( 'resources', $blockova_params, 'POST' )->get_status(), 'There is no public content write route.' );

	foreach (
		array(
			array( 'descriptor' => substr( $blockova_token, 0, -1 ) . ( str_ends_with( $blockova_token, '0' ) ? '1' : '0' ) ),
			array( 'descriptor' => str_repeat( 'a', 1025 ) ),
			array( 'descriptor' => array( 'malformed' ) ),
			array( 'page' => 101 ),
			array( 'page' => '1e2' ),
			array( 'page' => array( 1 ) ),
			array( 'term' => $blockova_terms[1] ),
			array( 'term' => '999999999999999999999999999999' ),
			array( 'search' => str_repeat( '🍀', 101 ) ),
			array( 'search' => chr( 255 ) ),
			array( 'order' => 'desc' ),
			array( 'postType' => 'attachment' ),
		) as $blockova_invalid
	) {
		$blockova_check( 400 === $blockova_dispatch( 'resources', array_replace( $blockova_params, $blockova_invalid ) )->get_status(), 'Malformed, tampered or unauthorized visitor input is denied.' );
	}
	$blockova_check( 400 === $blockova_dispatch( 'resources' )->get_status(), 'Missing descriptor is rejected.' );
	$blockova_different_site = static fn(): string => 'https://resource-fixture.invalid';
	add_filter( 'pre_option_home', $blockova_different_site );
	try {
		$blockova_check( 400 === $blockova_dispatch( 'resources', $blockova_params )->get_status(), 'A descriptor is unavailable after a canonical site change.' );
	} finally {
		remove_filter( 'pre_option_home', $blockova_different_site );
	}
	$blockova_rotated_salt = static fn(): string => 'blockova-test-rotated-salt';
	add_filter( 'salt', $blockova_rotated_salt );
	try {
		$blockova_check( 400 === $blockova_dispatch( 'resources', $blockova_params )->get_status(), 'Old cached descriptors are rejected after salt rotation.' );
		$blockova_reissued = ResourceDescriptor::issue( $blockova_query );
		$blockova_check( is_string( $blockova_reissued ) && 200 === $blockova_dispatch( 'resources', array( 'descriptor' => $blockova_reissued ) )->get_status(), 'A newly issued descriptor works with the rotated salt.' );
	} finally {
		remove_filter( 'salt', $blockova_rotated_salt );
	}

	foreach ( array( 'query-grid-preview', 'editor-options', 'content-search', 'collection-preview' ) as $blockova_route ) {
		$blockova_check( 401 === $blockova_dispatch( $blockova_route )->get_status(), 'Anonymous visitors cannot call editor routes.' );
	}
	wp_set_current_user( (int) $blockova_admins[0] );
	$blockova_subscriber = wp_insert_user(
		array(
			'user_login' => 'blockova-rest-fixture-' . wp_generate_password( 12, false ),
			'user_pass'  => wp_generate_password( 24 ),
			'role'       => 'subscriber',
		)
	);
	$blockova_check( is_int( $blockova_subscriber ) && $blockova_subscriber > 0, 'Disposable subscriber created.' );
	wp_set_current_user( $blockova_subscriber );
	$blockova_check( 403 === $blockova_dispatch( 'content-search' )->get_status(), 'An authenticated non-editor cannot query editor search.' );
	wp_set_current_user( (int) $blockova_admins[0] );

	$blockova_editor = $blockova_dispatch( 'query-grid-preview', $blockova_query );
	$blockova_check( 200 === $blockova_editor->get_status() && $blockova_editor->get_data()['items'] === $blockova_data['items'], 'CPT taxonomy preview uses the same public card results as the signed server query.' );
	$blockova_check( 400 === $blockova_dispatch( 'query-grid-preview', array_replace( $blockova_query, array( 'taxonomy' => 'category' ) ) )->get_status(), 'Editor preview rejects an unrelated taxonomy.' );
	$blockova_check( 400 === $blockova_dispatch( 'query-grid-preview', array_replace( $blockova_query, array( 'postType' => 'wp_block' ) ) )->get_status(), 'Editor preview rejects an internal source.' );
	$blockova_options = $blockova_dispatch(
		'editor-options',
		array(
			'postType' => $blockova_types[0],
			'taxonomy' => $blockova_taxonomy,
			'search'   => 'Alpha',
			'termIds'  => array( (string) $blockova_terms[1] ),
		)
	)->get_data();
	$blockova_check( in_array( $blockova_types[0], array_column( $blockova_options['postTypes'], 'value' ), true ) && ! in_array( $blockova_types[1], array_column( $blockova_options['postTypes'], 'value' ), true ), 'Options include only eligible public sources.' );
	$blockova_check( array_map( 'strval', $blockova_terms ) === array_column( $blockova_options['terms'], 'value' ), 'Term search retains an explicitly selected valid term.' );
	$blockova_search = $blockova_dispatch( 'content-search', array( 'search' => $blockova_prefix ) )->get_data();
	$blockova_check( 3 === $blockova_search['total'] && ! array_intersect( $blockova_hidden, array_column( $blockova_search['items'], 'id' ) ), 'Editor search returns mixed eligible public records and counts only.' );
	$blockova_select = $blockova_dispatch(
		'collection-preview',
		array(
			'selectedIds' => array_merge(
				array( (string) $blockova_b, (string) $blockova_a, (string) $blockova_c, (string) $blockova_b, (string) $blockova_deleted ),
				$blockova_hidden
			),
		)
	);
	$blockova_check( 200 === $blockova_select->get_status() && array( $blockova_b, $blockova_a, $blockova_c ) === array_column( $blockova_select->get_data()['items'], 'id' ), 'Collection hydration preserves order and omits missing, duplicate and hidden records.' );
	$blockova_check( 400 === $blockova_dispatch( 'collection-preview', array( 'selectedIds' => array_fill( 0, 13, $blockova_a ) ) )->get_status(), 'Selection exceeding the route cap is rejected.' );
} catch ( Throwable $blockova_error ) {
	$blockova_failure = $blockova_error;
} finally {
	foreach ( array_reverse( $blockova_posts ) as $blockova_post ) {
		wp_delete_post( $blockova_post, true );
	}
	foreach ( $blockova_terms as $blockova_term_id ) {
		wp_delete_term( $blockova_term_id, $blockova_taxonomy );
	}
	if ( is_int( $blockova_subscriber ) && $blockova_subscriber > 0 ) {
		require_once ABSPATH . 'wp-admin/includes/user.php';
		wp_delete_user( $blockova_subscriber );
	}
	wp_set_current_user( $blockova_prior );
}

if ( $blockova_failure ) {
	WP_CLI::error( $blockova_failure->getMessage() );
}

WP_CLI::success( 'G2 editor routes, signed resource bounds, authentication parity and descriptor recovery verified.' );
