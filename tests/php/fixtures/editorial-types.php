<?php
/**
 * Public content types for disposable WordPress verification.
 *
 * @package Blockova
 */

defined( 'ABSPATH' ) || exit;

// Simulate a rotation only inside this disposable site and its instrumented browser context.
add_filter(
	'salt',
	static function ( string $salt, string $scheme ): string {
		$header = sanitize_text_field( wp_unslash( $_SERVER['HTTP_X_BLOCKOVA_FIXTURE_SALT'] ?? '' ) );
		return 'auth' === $scheme && 'rotated' === $header ? $salt . ':fixture-rotation' : $salt;
	},
	10,
	2
);

add_action(
	'init',
	static function (): void {
		register_post_type(
			'blockova_fixture',
			array(
				'label'        => 'Editorial fixtures',
				'public'       => true,
				'show_in_rest' => true,
				'rest_base'    => 'blockova-fixtures',
				'has_archive'  => true,
				'rewrite'      => array( 'slug' => 'editorial-fixtures' ),
				'supports'     => array( 'title', 'editor', 'excerpt' ),
			)
		);
		register_taxonomy(
			'blockova_fixture_topic',
			'blockova_fixture',
			array(
				'label'        => 'Editorial topics',
				'public'       => true,
				'show_in_rest' => true,
				'hierarchical' => true,
			)
		);
		register_post_type(
			'blockova_resource',
			array(
				'label'        => 'Resource fixtures',
				'public'       => true,
				'show_in_rest' => true,
				'supports'     => array( 'title', 'editor', 'excerpt' ),
			)
		);
		register_taxonomy(
			'blockova_resource_topic',
			'blockova_resource',
			array(
				'label'        => 'Resource topics',
				'public'       => true,
				'show_in_rest' => true,
				'hierarchical' => true,
			)
		);
	}
);
