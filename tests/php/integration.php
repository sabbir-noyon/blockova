<?php
/**
 * Real WordPress integration checks for the Query Grid.
 *
 * Run with BLOCKOVA_TEST_ALLOW_FIXTURES=1 wp eval-file tests/php/integration.php
 * against a disposable WordPress installation with Blockova active.
 *
 * @package Blockova
 */

use Blockova\Content\CardRenderer;
use Blockova\Content\PublicContent;
use Blockova\Content\QuerySpec;

if ( ! defined( 'WP_CLI' ) || ! WP_CLI ) {
	return;
}
if ( '1' !== getenv( 'BLOCKOVA_TEST_ALLOW_FIXTURES' ) ) {
	WP_CLI::error( 'Set BLOCKOVA_TEST_ALLOW_FIXTURES=1 on a disposable site.' );
}

$blockova_assert = static function ( bool $condition, string $message ): void {
	if ( ! $condition ) {
		// Assertion messages are fixed test descriptions and only appear in WP-CLI output.
		throw new RuntimeException( $message ); // phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped
	}
};

$blockova_user_id = get_current_user_id();
$blockova_admins  = get_users(
	array(
		'role'   => 'administrator',
		'fields' => 'ID',
		'number' => 1,
	)
);
$blockova_assert( (bool) $blockova_admins, 'A disposable site administrator is required.' );
$blockova_assert( WP_Block_Type_Registry::get_instance()->is_registered( 'blockova/query-grid' ), 'Query Grid is registered.' );

$blockova_created = array();
$blockova_error   = null;
$blockova_types   = array();
$blockova_terms   = array();

try {
	wp_set_current_user( (int) $blockova_admins[0] );
	$blockova_date   = current_time( 'mysql' );
	$blockova_title  = 'Blockova fixture &lt;strong&gt; &amp; words';
	$blockova_insert = static function ( array $attributes ) use ( &$blockova_created, $blockova_date, $blockova_title ): int {
		$id = wp_insert_post(
			array_merge(
				array(
					'post_type'    => 'post',
					'post_title'   => $blockova_title,
					'post_content' => '<p>Fixture summary &amp; content.</p>',
					'post_date'    => $blockova_date,
					'post_status'  => 'publish',
				),
				$attributes
			),
			true
		);
		if ( is_wp_error( $id ) || ! $id ) {
			throw new RuntimeException( 'Could not create a disposable fixture.' );
		}
		$blockova_created[] = $id;
		return $id;
	};

	$blockova_first  = $blockova_insert( array() );
	$blockova_second = $blockova_insert( array() );
	$blockova_hidden = array(
		$blockova_insert( array( 'post_status' => 'draft' ) ),
		$blockova_insert( array( 'post_status' => 'private' ) ),
		$blockova_insert( array( 'post_password' => 'test-fixture' ) ),
	);
	$blockova_image  = static function ( int $parent_id ) use ( &$blockova_created ): int {
		$id = wp_insert_attachment(
			array(
				'post_mime_type' => 'image/jpeg',
				'post_title'     => 'Blockova responsive fixture',
			),
			false,
			$parent_id,
			true
		);
		if ( is_wp_error( $id ) || ! $id ) {
			throw new RuntimeException( 'Could not create a disposable attachment fixture.' );
		}
		$blockova_created[] = $id;
		$name               = 'blockova-responsive-fixture-' . $id;
		update_post_meta( $id, '_wp_attached_file', $name . '.jpg' );
		update_post_meta( $id, '_wp_attachment_image_alt', 'Fixture image &amp; detail' );
		// These deterministic metadata records exercise WordPress srcset generation without GD or Imagick.
		wp_update_attachment_metadata(
			$id,
			array(
				'width'  => 1200,
				'height' => 600,
				'file'   => $name . '.jpg',
				'sizes'  => array(
					'medium_large' => array(
						'file'      => $name . '-768x384.jpg',
						'width'     => 768,
						'height'    => 384,
						'mime-type' => 'image/jpeg',
					),
				),
			)
		);
		return $id;
	};
	update_post_meta( $blockova_first, '_thumbnail_id', $blockova_image( $blockova_first ) );
	update_post_meta( $blockova_second, '_thumbnail_id', $blockova_image( $blockova_hidden[2] ) );

	$blockova_assert( PublicContent::supports_type( 'post' ), 'Native posts are an eligible public source.' );
	$blockova_assert( ! PublicContent::supports_type( 'attachment' ), 'Attachments are excluded as a query source.' );
	$blockova_assert( ! PublicContent::supports_type( 'wp_block' ), 'Internal reusable blocks are excluded as a query source.' );
	$blockova_category = (int) get_option( 'default_category' );
	$blockova_assert( array( $blockova_category ) === PublicContent::normalize_terms( 'post', 'category', array( $blockova_category, $blockova_category, PHP_INT_MAX ) ), 'Only existing associated terms are kept.' );
	$blockova_assert( array() === PublicContent::normalize_terms( 'page', 'category', array( $blockova_category ) ), 'Unassociated taxonomy terms are rejected.' );

	$blockova_order = static function ( string $field, string $direction ): array {
		$spec = QuerySpec::from_attributes(
			array(
				'perPage' => 12,
				'orderBy' => $field,
				'order'   => $direction,
			)
		);
		return array_column( PublicContent::query( $spec ), 'id' );
	};
	foreach ( array( 'date', 'title' ) as $blockova_field ) {
		foreach ( array( 'asc', 'desc' ) as $blockova_direction ) {
			$blockova_ids      = $blockova_order( $blockova_field, $blockova_direction );
			$blockova_position = array_search( $blockova_first, $blockova_ids, true );
			$blockova_other    = array_search( $blockova_second, $blockova_ids, true );
			$blockova_assert( false !== $blockova_position && false !== $blockova_other, 'Both public fixtures are available.' );
			$blockova_assert( ( $blockova_position < $blockova_other ) === ( 'asc' === $blockova_direction ), 'The ID tie-break follows the sort direction.' );
			$blockova_assert( ! array_intersect( $blockova_hidden, $blockova_ids ), 'Hidden records stay omitted for administrators.' );
		}
	}

	$blockova_path = '/blockova/v1/query-grid-preview';
	foreach (
		array(
			array( 'perPage', -1 ),
			array( 'perPage', 13 ),
			array( 'perPage', array( 2 ) ),
			array( 'perPage', '2.5' ),
			array( 'orderBy', 'author' ),
			array( 'order', 'ASC' ),
		) as list( $blockova_key, $blockova_value )
	) {
		$blockova_request = new WP_REST_Request( 'GET', $blockova_path );
		$blockova_request->set_query_params( array( $blockova_key => $blockova_value ) );
		$blockova_assert( 400 === rest_do_request( $blockova_request )->get_status(), 'Invalid route argument should return 400.' );
	}

	$blockova_request = new WP_REST_Request( 'GET', $blockova_path );
	$blockova_request->set_query_params( array( 'perPage' => '12' ) );
	$blockova_response = rest_do_request( $blockova_request );
	$blockova_items    = $blockova_response->get_data()['items'] ?? array();
	$blockova_ids      = array_column( $blockova_items, 'id' );
	$blockova_assert( 200 === $blockova_response->get_status() && in_array( $blockova_second, $blockova_ids, true ), 'Authorized preview returns public cards.' );
	$blockova_assert( ! array_intersect( $blockova_hidden, $blockova_ids ), 'Authorized preview does not leak hidden records.' );
	$blockova_assert( array( 'id', 'title', 'url', 'excerpt', 'date', 'dateTime', 'image' ) === array_keys( $blockova_items[0] ), 'Preview only projects the public DTO.' );
	$blockova_by_id = array_column( $blockova_items, null, 'id' );
	$blockova_media = $blockova_by_id[ $blockova_first ]['image'] ?? array();
	$blockova_assert( 768 === ( $blockova_media['width'] ?? null ) && str_contains( $blockova_media['srcSet'] ?? '', '1200w' ), 'WordPress supplies a responsive image DTO.' );
	$blockova_assert( null === $blockova_by_id[ $blockova_second ]['image'], 'An image from a password-protected attachment parent is omitted.' );
	$blockova_assert( 404 === rest_do_request( new WP_REST_Request( 'POST', $blockova_path ) )->get_status(), 'No write route exists.' );

	wp_set_current_user( 0 );
	$blockova_assert( ! array_intersect( $blockova_hidden, $blockova_order( 'date', 'desc' ) ), 'Hidden records stay omitted without authentication.' );
	$blockova_assert( 401 === rest_do_request( $blockova_request )->get_status(), 'The editor preview requires authentication.' );

	$blockova_markup = do_blocks( '<!-- wp:blockova/query-grid {"perPage":12,"showImage":false,"showDate":false,"showExcerpt":false} /-->' );
	$blockova_assert( str_contains( $blockova_markup, 'Blockova fixture &lt;strong&gt; &amp; words' ), 'The dynamic block escapes public text.' );
	$blockova_assert( ! str_contains( $blockova_markup, 'blockova-query-grid__date' ) && ! str_contains( $blockova_markup, 'blockova-query-grid__excerpt' ), 'Display toggles apply to render output.' );
	$blockova_assert( str_contains( $blockova_markup, 'wp-block-blockova-query-grid' ), 'The block prints its scoped wrapper.' );
	$blockova_with_media = do_blocks( '<!-- wp:blockova/query-grid {"perPage":12} /-->' );
	$blockova_assert( str_contains( $blockova_with_media, 'srcset="' ) && str_contains( $blockova_with_media, 'alt="Fixture image &amp; detail"' ), 'Responsive markup and escaped image alt text are rendered.' );

	ob_start();
	CardRenderer::render( array(), array() );
	$blockova_assert( str_contains( (string) ob_get_clean(), 'No public posts found.' ), 'An empty query has readable output.' );

	$blockova_assert( WP_Block_Type_Registry::get_instance()->is_registered( 'blockova/content-collection' ), 'Content Collection is registered.' );
	wp_set_current_user( (int) $blockova_admins[0] );
	$blockova_type = 'blockova_int_item';
	$blockova_tax  = 'blockova_int_topic';
	$blockova_assert( ! post_type_exists( $blockova_type ) && ! taxonomy_exists( $blockova_tax ), 'Fixture types are unused.' );
	$blockova_assert(
		! is_wp_error(
			register_post_type(
				$blockova_type,
				array(
					'label'        => 'Fixture inventory',
					'public'       => true,
					'show_in_rest' => true,
					'has_archive'  => true,
				)
			)
		),
		'Public CPT fixture is registered.'
	);
	$blockova_types[] = $blockova_type;
	$blockova_assert(
		! is_wp_error( register_taxonomy( $blockova_tax, array( $blockova_type ), array( 'public' => true ) ) ),
		'Public taxonomy fixture is registered.'
	);
	foreach ( array( 'Shared interest', 'Other interest', 'Single interest', 'Pagination limit' ) as $blockova_term_name ) {
		$blockova_term = wp_insert_term( $blockova_term_name, $blockova_tax );
		$blockova_assert( ! is_wp_error( $blockova_term ), 'Disposable term is available.' );
		$blockova_terms[] = (int) $blockova_term['term_id'];
	}

	$blockova_add_typed = static function ( string $title, string $day, int $term, array $extra = array() ) use ( $blockova_insert, $blockova_type, $blockova_tax, $blockova_assert ): int {
		$id = $blockova_insert(
			array_merge(
				array(
					'post_type'  => $blockova_type,
					'post_title' => $title,
					'post_date'  => '2025-10-' . $day . ' 12:00:00',
				),
				$extra
			)
		);
		$blockova_assert( ! is_wp_error( wp_set_object_terms( $id, array( $term ), $blockova_tax ) ), 'Fixture category is assigned.' );
		return $id;
	};

	$blockova_context   = $blockova_add_typed( 'Fixture contextual source', '05', $blockova_terms[0] );
	$blockova_related_a = $blockova_add_typed( 'Fixture related Alpha', '02', $blockova_terms[0] );
	$blockova_related_b = $blockova_add_typed( 'Fixture related Bravo', '03', $blockova_terms[0] );
	$blockova_other     = $blockova_add_typed( 'Fixture unrelated Charlie', '04', $blockova_terms[1] );
	$blockova_lonely    = $blockova_add_typed( 'Fixture lonely source', '01', $blockova_terms[2] );
	$blockova_masked    = $blockova_add_typed( 'Fixture undisclosed password', '06', $blockova_terms[0], array( 'post_password' => 'fixture' ) );
	$blockova_base      = array(
		'postType' => $blockova_type,
		'taxonomy' => $blockova_tax,
		'perPage'  => 12,
	);
	$blockova_spec      = QuerySpec::from_attributes( $blockova_base + array( 'termIds' => array( $blockova_terms[0] ) ) );
	$blockova_actual    = array_column( PublicContent::query( $blockova_spec ), 'id' );
	$blockova_assert( array( $blockova_context, $blockova_related_b, $blockova_related_a ) === $blockova_actual, 'Explicit CPT term selection returns only public posts in that term.' );
	$blockova_wrong_tax = array_merge( $blockova_base, array( 'taxonomy' => 'category' ) );
	$blockova_assert( ! PublicContent::query( QuerySpec::from_attributes( $blockova_wrong_tax + array( 'termIds' => array( $blockova_category ) ) ) ), 'An unrelated taxonomy does not widen an explicit term query.' );

	$blockova_spec = QuerySpec::from_attributes( $blockova_base + array( 'queryMode' => 'related' ) );
	$blockova_assert( array( $blockova_related_b, $blockova_related_a ) === array_column( PublicContent::query( $blockova_spec, null, $blockova_context ), 'id' ), 'Related CPT content shares a public term and excludes the current record.' );
	$blockova_assert( array( $blockova_context, $blockova_other, $blockova_related_b, $blockova_related_a ) === array_column( PublicContent::query( $blockova_spec, null, $blockova_lonely ), 'id' ), 'Contextual fallback gives latest content while excluding the current record.' );
	$blockova_assert( ( PublicContent::query( $blockova_spec, null, $blockova_masked )[1]['id'] ?? 0 ) === $blockova_other, 'A protected context cannot supply its relationships.' );
	$blockova_assert( ( PublicContent::query( $blockova_spec )[0]['id'] ?? 0 ) === $blockova_context, 'A missing context falls back without a fabricated exclusion.' );

	$blockova_parsed = parse_blocks( '<!-- wp:blockova/query-grid ' . wp_json_encode( $blockova_base + array( 'queryMode' => 'related' ) ) . ' /-->' )[0];
	$blockova_block  = new WP_Block(
		$blockova_parsed,
		array(
			'postId'   => $blockova_context,
			'postType' => $blockova_type,
		)
	);
	$blockova_markup = $blockova_block->render();
	$blockova_assert( str_contains( $blockova_markup, 'Fixture related Bravo' ) && ! str_contains( $blockova_markup, 'Fixture contextual source' ) && ! str_contains( $blockova_markup, 'Fixture unrelated Charlie' ), 'Dynamic rendering consumes native block post context.' );

	$blockova_page_attrs = array_merge(
		$blockova_base,
		array(
			'perPage' => 1,
			'search'  => 'related',
			'termIds' => array( $blockova_terms[0] ),
		)
	);
	$blockova_page       = PublicContent::page( QuerySpec::from_attributes( $blockova_page_attrs, 100 ) );
	$blockova_assert( 2 === $blockova_page['total'] && 2 === $blockova_page['totalPages'] && 2 === $blockova_page['accessibleTotal'] && 2 === $blockova_page['page'], 'An empty offset window clamps to the real last page with exact search and term counts.' );
	$blockova_assert( array( $blockova_related_a ) === array_column( $blockova_page['items'], 'id' ), 'The corrected final page keeps the date-and-ID order.' );
	$blockova_mixed = PublicContent::page(
		QuerySpec::from_attributes(
			array(
				'postType' => '',
				'search'   => 'Fixture',
			)
		)
	);
	$blockova_assert( 7 <= $blockova_mixed['total'] && ! in_array( $blockova_masked, array_column( $blockova_mixed['items'], 'id' ), true ), 'Mixed eligible search includes public native and custom post types only.' );

	$blockova_cap_ids = array();
	for ( $blockova_i = 1; $blockova_i <= 101; ++$blockova_i ) {
		$blockova_cap_ids[] = $blockova_add_typed( 'Pagination case ' . $blockova_i, '01', $blockova_terms[3] );
	}
	$blockova_cap = PublicContent::page(
		QuerySpec::from_attributes(
			array_merge(
				$blockova_base,
				array(
					'perPage' => 1,
					'termIds' => array( $blockova_terms[3] ),
				)
			),
			100
		)
	);
	$blockova_assert( 101 === $blockova_cap['total'] && 100 === $blockova_cap['totalPages'] && 100 === $blockova_cap['accessibleTotal'] && 100 === $blockova_cap['page'], 'The real eligible total is retained when page navigation is capped at 100.' );
	$blockova_assert( array( $blockova_cap_ids[1] ) === array_column( $blockova_cap['items'], 'id' ), 'The final reachable page has its stable ID tie-break.' );

	$blockova_selection = array( $blockova_related_a, $blockova_other, $blockova_masked, $blockova_related_b, $blockova_related_a );
	$blockova_assert( array( $blockova_related_a, $blockova_other, $blockova_related_b ) === array_column( PublicContent::collection( $blockova_selection ), 'id' ), 'A mixed collection keeps saved order and drops duplicates and unavailable records.' );
	$blockova_collection = '<!-- wp:blockova/content-collection ' . wp_json_encode(
		array(
			'selectedIds' => $blockova_selection,
			'heading'     => 'Curated editorial reading',
			'layout'      => 'list',
		)
	) . ' /-->';
	$blockova_markup     = do_blocks( $blockova_collection );
	$blockova_assert( str_contains( $blockova_markup, 'Curated editorial reading' ) && str_contains( $blockova_markup, 'is-layout-list' ) && ! str_contains( $blockova_markup, 'Fixture undisclosed' ), 'Collection output uses a safe heading and layout and never exposes a missing card.' );
	wp_update_post(
		array(
			'ID'           => $blockova_related_a,
			'post_title'   => 'Fixture updated source',
			'post_excerpt' => 'Fixture updated public summary',
		)
	);
	wp_update_post(
		array(
			'ID'          => $blockova_other,
			'post_status' => 'draft',
		)
	);
	wp_delete_post( $blockova_related_b, true );
	wp_set_current_user( 0 );
	$blockova_markup = do_blocks( $blockova_collection );
	$blockova_assert( str_contains( $blockova_markup, 'Fixture updated source' ) && str_contains( $blockova_markup, 'Fixture updated public summary' ) && ! str_contains( $blockova_markup, 'Fixture unrelated Charlie' ) && ! str_contains( $blockova_markup, 'Fixture related Bravo' ), 'Saved collection output reflects public edits and omits unpublished or deleted selections.' );
} catch ( Throwable $blockova_failure ) {
	$blockova_error = $blockova_failure;
} finally {
	foreach ( $blockova_created as $blockova_id ) {
		wp_delete_post( $blockova_id, true );
	}
	foreach ( $blockova_terms as $blockova_id ) {
		wp_delete_term( $blockova_id, 'blockova_int_topic' );
	}
	foreach ( $blockova_types as $blockova_type ) {
		unregister_taxonomy( 'blockova_int_topic' );
		unregister_post_type( $blockova_type );
	}
	wp_set_current_user( $blockova_user_id );
}

if ( $blockova_error ) {
	WP_CLI::error( $blockova_error->getMessage() );
}

WP_CLI::success( 'Query Grid and Content Collection rendering, scoped public queries, native context and pagination verified.' );
