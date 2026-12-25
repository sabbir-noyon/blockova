<?php
/**
 * Plugin hooks and block registration.
 *
 * @package Blockova
 */

namespace Blockova;

use Blockova\Http\Preview;

defined( 'ABSPATH' ) || exit;

/** Registers compiled blocks and their editor services. */
final class Plugin {
	/**
	 * Hooks the plugin into WordPress.
	 *
	 * @param string $directory Absolute plugin directory.
	 */
	public static function boot( string $directory ): void {
		add_action(
			'init',
			static function () use ( $directory ): void {
				$build = $directory . '/build';
				wp_register_block_types_from_metadata_collection( $build . '/blocks', $build . '/blocks-manifest.php' );
			}
		);
		add_filter( 'block_categories_all', array( self::class, 'block_categories' ) );
		add_action( 'rest_api_init', array( Preview::class, 'register' ) );
	}

	/**
	 * Adds the Blockova inserter category.
	 *
	 * @param array $categories Existing categories.
	 * @return array
	 */
	public static function block_categories( array $categories ): array {
		$categories[] = array(
			'slug'  => 'blockova',
			'title' => __( 'Blockova', 'blockova' ),
		);
		return $categories;
	}
}
