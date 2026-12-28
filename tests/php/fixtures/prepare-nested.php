<?php
/**
 * Prepare isolated post and Site Editor fixtures for nested block tests.
 *
 * @package Blockova
 */

if ( ! defined( 'WP_CLI' ) || ! WP_CLI || '1' !== getenv( 'BLOCKOVA_TEST_ALLOW_FIXTURES' ) ) {
	exit( 1 );
}

$blockova_intro = '<!-- wp:paragraph --><p>Nested block fixture introduction.</p><!-- /wp:paragraph -->';
$blockova_page  = wp_insert_post(
	array(
		'post_type'    => 'page',
		'post_status'  => 'draft',
		'post_title'   => 'Nested blocks verification',
		'post_author'  => 1,
		'post_content' => $blockova_intro,
	),
	true
);
$blockova_slug  = 'blockova-nested-fixture';
$blockova_site  = wp_insert_post(
	array(
		'post_type'    => 'wp_template',
		'post_status'  => 'publish',
		'post_title'   => 'Nested verification template',
		'post_name'    => $blockova_slug,
		'post_content' => $blockova_intro,
	),
	true
);
if ( ! $blockova_page || ! $blockova_site || is_wp_error( $blockova_page ) || is_wp_error( $blockova_site ) ) {
	WP_CLI::error( 'Could not prepare disposable nested editor fixtures.' );
}
wp_set_object_terms( $blockova_site, get_stylesheet(), 'wp_theme' );
$blockova_part_slug = 'blockova-nested-repeat';
// phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- Read a fixed local fixture from the CLI harness.
$blockova_markup    = file_get_contents( dirname( __DIR__, 2 ) . '/fixtures/tabs-pre-release.html' );
$blockova_part      = wp_insert_post(
	array(
		'post_type'    => 'wp_template_part',
		'post_status'  => 'publish',
		'post_title'   => 'Repeated Tabs part',
		'post_name'    => $blockova_part_slug,
		'post_content' => $blockova_markup,
	),
	true
);
$blockova_repeat    = '<!-- wp:template-part {"slug":"' . $blockova_part_slug . '"} /-->';
$blockova_template  = wp_insert_post(
	array(
		'post_type'    => 'wp_template',
		'post_status'  => 'publish',
		'post_title'   => 'Repeated Tabs template',
		'post_name'    => $blockova_part_slug,
		'post_content' => $blockova_repeat . $blockova_repeat,
	),
	true
);
if ( ! $blockova_markup || ! $blockova_part || ! $blockova_template || is_wp_error( $blockova_part ) || is_wp_error( $blockova_template ) ) {
	WP_CLI::error( 'Could not prepare repeated template parts.' );
}
wp_set_object_terms( $blockova_part, get_stylesheet(), 'wp_theme' );
wp_set_object_terms( $blockova_template, get_stylesheet(), 'wp_theme' );
$blockova_repeated_page = wp_insert_post(
	array(
		'post_type'   => 'page',
		'post_status' => 'publish',
		'post_title'  => 'Repeated template parts verification',
	),
	true
);
if ( ! $blockova_repeated_page || is_wp_error( $blockova_repeated_page ) ) {
	WP_CLI::error( 'Could not prepare the repeated template page.' );
}
update_post_meta( $blockova_repeated_page, '_wp_page_template', $blockova_part_slug );
$blockova_default = wp_insert_post(
	array(
		'post_type'    => 'page',
		'post_status'  => 'publish',
		'post_title'   => 'Default disclosure verification',
		'post_content' => '<!-- wp:blockova/accordion --><div class="wp-block-blockova-accordion"><!-- wp:blockova/accordion-item --><details class="wp-block-blockova-accordion-item"><summary class="blockova-accordion-item__title">Disclosure</summary><div class="blockova-accordion-item__content"><!-- wp:paragraph --><p>Ordinary native disclosure.</p><!-- /wp:paragraph --></div></details><!-- /wp:blockova/accordion-item --></div><!-- /wp:blockova/accordion -->',
	),
	true
);
if ( is_wp_error( $blockova_default ) || ! $blockova_default ) {
	WP_CLI::error( 'Could not prepare default disclosure.' );
}
echo wp_json_encode(
	array(
		'page'             => $blockova_page,
		'template'         => get_stylesheet() . '//' . $blockova_slug,
		'defaultAccordion' => get_permalink( $blockova_default ),
		'repeatedTemplate' => get_permalink( $blockova_repeated_page ),
	)
);
