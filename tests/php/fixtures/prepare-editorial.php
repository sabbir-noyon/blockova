<?php
/**
 * Seed the independent editorial browser scenario.
 *
 * @package Blockova
 */

if ( ! defined( 'WP_CLI' ) || ! WP_CLI || '1' !== getenv( 'BLOCKOVA_TEST_ALLOW_FIXTURES' ) ) {
	exit( 1 );
}

$blockova_topic = wp_insert_term( 'Research', 'blockova_fixture_topic' );
if ( is_wp_error( $blockova_topic ) ) {
	WP_CLI::error( 'Could not create the editorial fixture topic.' );
}
$blockova_add   = static function ( array $attributes ): int {
	$id = wp_insert_post( $attributes, true );
	if ( is_wp_error( $id ) || 0 === $id ) {
		WP_CLI::error( 'Could not insert a disposable editorial fixture.' );
	}
	return $id;
};
$blockova_posts = array();
foreach ( array( 'Alpha', 'Bravo', 'Charlie', 'Context', 'Unrelated', 'Protected', 'Private', 'Draft' ) as $blockova_index => $blockova_label ) {
	$blockova_id = $blockova_add(
		array(
			'post_type'     => 'blockova_fixture',
			'post_title'    => 'Editorial ' . $blockova_label,
			'post_status'   => match ( $blockova_label ) {
				'Private' => 'private',
				'Draft'   => 'draft',
				default   => 'publish',
			},
			'post_date'     => sprintf( '2025-06-%02d 12:00:00', $blockova_index + 1 ),
			'post_password' => 'Protected' === $blockova_label ? 'fixture-only' : '',
			'post_excerpt'  => 'Independent editorial verification fixture.',
		)
	);
	$blockova_posts[ $blockova_label ] = $blockova_id;
	if ( 'Unrelated' !== $blockova_label ) {
		wp_set_object_terms( $blockova_id, (int) $blockova_topic['term_id'], 'blockova_fixture_topic' );
	}
}

$blockova_grid     = wp_json_encode(
	array(
		'postType'       => 'blockova_fixture',
		'taxonomy'       => 'blockova_fixture_topic',
		'queryMode'      => 'related',
		'columnsDesktop' => 3,
	)
);
$blockova_slug     = 'single-blockova_fixture';
$blockova_template = $blockova_add(
	array(
		'post_type'    => 'wp_template',
		'post_status'  => 'publish',
		'post_title'   => 'Editorial fixture template',
		'post_name'    => $blockova_slug,
		'post_content' => '<!-- wp:post-title /--><!-- wp:blockova/query-grid ' . $blockova_grid . ' /--><!-- wp:post-content /-->',
	)
);
wp_set_object_terms( $blockova_template, get_stylesheet(), 'wp_theme' );

$blockova_page = $blockova_add(
	array(
		'post_type'    => 'page',
		'post_status'  => 'draft',
		'post_title'   => 'Editorial blocks verification',
		'post_author'  => 1,
		'post_content' => '<!-- wp:paragraph --><p>Editorial blocks verification.</p><!-- /wp:paragraph -->',
	)
);

echo wp_json_encode(
	array(
		'page'        => $blockova_page,
		'posts'       => $blockova_posts,
		'contextUrl'  => get_permalink( $blockova_posts['Context'] ),
		'fallbackUrl' => get_permalink( $blockova_posts['Unrelated'] ),
		'template'    => get_stylesheet() . '//' . $blockova_slug,
	)
);
