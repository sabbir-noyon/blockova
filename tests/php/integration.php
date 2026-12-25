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
} catch ( Throwable $blockova_failure ) {
	$blockova_error = $blockova_failure;
} finally {
	foreach ( $blockova_created as $blockova_id ) {
		wp_delete_post( $blockova_id, true );
	}
	wp_set_current_user( $blockova_user_id );
}

if ( $blockova_error ) {
	WP_CLI::error( $blockova_error->getMessage() );
}

WP_CLI::success( 'Query Grid public content, ordering, REST behavior, escaping and dynamic rendering verified.' );
