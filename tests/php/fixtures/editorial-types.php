<?php
/**
 * Public content types for disposable WordPress verification.
 *
 * @package Blockova
 */

defined( 'ABSPATH' ) || exit;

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
	}
);
