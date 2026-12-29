<?php
/**
 * Prepare an isolated Resource Library dataset or the dedicated local demo.
 *
 * @package Blockova
 */

if ( ! defined( 'WP_CLI' ) || ! WP_CLI || '1' !== getenv( 'BLOCKOVA_TEST_ALLOW_FIXTURES' ) ) {
	exit( 1 );
}

$blockova_demo     = 'http://blockova.local/' === home_url( '/' ) && '1' === getenv( 'BLOCKOVA_RESOURCE_DEMO' );
$blockova_type     = $blockova_demo ? 'post' : 'blockova_resource';
$blockova_taxonomy = $blockova_demo ? 'category' : 'blockova_resource_topic';
$blockova_slug     = 'blockova-resource-library-examples';
if ( ! taxonomy_exists( $blockova_taxonomy ) || get_page_by_path( $blockova_slug ) ) {
	WP_CLI::error( 'Resource fixtures require the isolated fixture source and an unused page slug.' );
}

$blockova_add = static function ( array $attributes ): int {
	$id = wp_insert_post( $attributes, true );
	if ( is_wp_error( $id ) || ! $id ) {
		WP_CLI::error( 'Could not create a Resource Library fixture.' );
	}
	return $id;
};

$blockova_terms = array();
foreach ( array( 'Field guides', 'Research notes', 'Unlisted resources' ) as $blockova_label ) {
	$blockova_term = wp_insert_term( $blockova_label, $blockova_taxonomy, array( 'slug' => 'blockova-demo-' . sanitize_title( $blockova_label ) ) );
	if ( is_wp_error( $blockova_term ) ) {
		WP_CLI::error( 'Resource fixture term slug is unavailable.' );
	}
	$blockova_terms[] = (int) $blockova_term['term_id'];
}

$blockova_titles = array(
	'Alder Handbook',
	'Beech Case Study',
	'Cedar Field Guide',
	'Dogwood Research Note',
	'Elm Reference',
	'Fir Planning Guide',
	'Ginkgo Survey',
	'Hazel Reading List',
	'Zebra Atlas',
	'Unlisted public note',
);
if ( ! $blockova_demo ) {
	$blockova_titles = array_merge( $blockova_titles, array( 'Secret Draft', 'Secret Private', 'Secret Protected' ) );
}
$blockova_ids = array();
foreach ( $blockova_titles as $blockova_index => $blockova_title ) {
	$blockova_post = $blockova_add(
		array(
			'post_type'     => $blockova_type,
			'post_title'    => $blockova_title,
			'post_name'     => $blockova_demo ? 'blockova-resource-' . sanitize_title( $blockova_title ) : '',
			'post_status'   => match ( $blockova_title ) {
				'Secret Draft'   => 'draft',
				'Secret Private' => 'private',
				default         => 'publish',
			},
			'post_date'     => sprintf( '2024-05-%02d 12:00:00', $blockova_index + 1 ),
			'post_password' => 'Secret Protected' === $blockova_title ? 'fixture-only' : '',
			'post_excerpt'  => 'An independent field resource with practical reference notes.',
			'post_content'  => 'Synthetic reference material used to demonstrate the Resource Library.',
		)
	);
	$blockova_ids[ $blockova_title ] = $blockova_post;
	$blockova_topic                  = 9 === $blockova_index ? 2 : $blockova_index % 2;
	wp_set_object_terms( $blockova_post, $blockova_terms[ $blockova_topic ], $blockova_taxonomy );
}

$blockova_attributes = array(
	'postType'       => $blockova_type,
	'taxonomy'       => $blockova_taxonomy,
	'termIds'        => array_slice( $blockova_terms, 0, 2 ),
	'perPage'        => 2,
	'orderBy'        => 'title',
	'order'          => 'asc',
	'searchLabel'    => 'Find a resource',
	'columnsDesktop' => 2,
);
$blockova_block      = static fn( array $settings ): string => '<!-- wp:blockova/resource-library ' . wp_json_encode( $settings ) . ' /-->';
$blockova_first      = $blockova_block( $blockova_attributes );
$blockova_second     = $blockova_block(
	array_replace(
		$blockova_attributes,
		array(
			'searchLabel' => 'Search the research collection',
			'initialTerm' => $blockova_terms[1],
			'perPage'     => 3,
		)
	)
);
$blockova_heading    = '<!-- wp:heading --><h2 class="wp-block-heading">Field and research resources</h2><!-- /wp:heading -->';
$blockova_grid       = $blockova_demo ? '<!-- wp:blockova/query-grid ' . wp_json_encode( array_replace( $blockova_attributes, array( 'queryMode' => 'latest' ) ) ) . ' /-->' : '';
$blockova_main       = $blockova_add(
	array(
		'post_type'    => 'page',
		'post_status'  => 'publish',
		'post_title'   => 'Resource Library Examples',
		'post_name'    => $blockova_slug,
		'post_content' => $blockova_heading . $blockova_first . $blockova_second . $blockova_grid,
	)
);
if ( $blockova_demo ) {
	echo wp_json_encode( array( 'url' => get_permalink( $blockova_main ) ) );
	return;
}

$blockova_draft    = $blockova_add(
	array(
		'post_type'    => 'page',
		'post_status'  => 'draft',
		'post_title'   => 'Resource Library editor verification',
		'post_author'  => 1,
		'post_content' => '<!-- wp:paragraph --><p>Resource Library editor fixture.</p><!-- /wp:paragraph -->',
	)
);
$blockova_pattern  = $blockova_add(
	array(
		'post_type'    => 'wp_block',
		'post_status'  => 'publish',
		'post_title'   => 'Synced Resource Library fixture',
		'post_content' => $blockova_first,
	)
);
$blockova_ref      = '<!-- wp:block {"ref":' . $blockova_pattern . '} /-->';
$blockova_part     = $blockova_add(
	array(
		'post_type'    => 'wp_template_part',
		'post_status'  => 'publish',
		'post_title'   => 'Resource Library part',
		'post_name'    => 'blockova-resources',
		'post_content' => $blockova_first,
	)
);
$blockova_parts    = '<!-- wp:template-part {"slug":"blockova-resources"} /-->';
$blockova_template = $blockova_add(
	array(
		'post_type'    => 'wp_template',
		'post_status'  => 'publish',
		'post_title'   => 'Resource Library repeated template',
		'post_name'    => 'blockova-resources',
		'post_content' => $blockova_parts . '<!-- wp:post-content /-->' . $blockova_parts,
	)
);
wp_set_object_terms( $blockova_part, get_stylesheet(), 'wp_theme' );
wp_set_object_terms( $blockova_template, get_stylesheet(), 'wp_theme' );
$blockova_repeated = $blockova_add(
	array(
		'post_type'    => 'page',
		'post_status'  => 'publish',
		'post_title'   => 'Repeated Resource Library verification',
		'post_content' => $blockova_first . $blockova_ref . $blockova_ref,
	)
);
update_post_meta( $blockova_repeated, '_wp_page_template', 'blockova-resources' );

echo wp_json_encode(
	array(
		'page'     => $blockova_draft,
		'url'      => get_permalink( $blockova_main ),
		'repeated' => get_permalink( $blockova_repeated ),
		'template' => get_stylesheet() . '//blockova-resources',
		'terms'    => $blockova_terms,
		'posts'    => $blockova_ids,
	)
);
