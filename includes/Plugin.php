<?php
/**
 * Plugin hooks and block registration.
 *
 * @package Blockova
 */

namespace Blockova;

use Blockova\Admin\Welcome;
use Blockova\Content\ResourceRequest;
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
		Welcome::boot( $directory );
		add_action(
			'init',
			static function () use ( $directory ): void {
				$build = $directory . '/build';
				wp_register_block_types_from_metadata_collection( $build . '/blocks', $build . '/blocks-manifest.php' );
			}
		);
		add_filter( 'block_categories_all', array( self::class, 'block_categories' ) );
		add_filter( 'register_block_type_args', array( self::class, 'scope_accordion_script' ), 10, 2 );
		add_filter( 'render_block_blockova/accordion', array( self::class, 'enqueue_exclusive_script' ), 10, 2 );
		add_action( 'rest_api_init', array( Preview::class, 'register' ) );
		add_action( 'template_redirect', array( ResourceRequest::class, 'prevent_cache' ), 1 );
	}

	/**
	 * Keep the registered view script out of default Accordion rendering.
	 *
	 * @param array  $args Block type arguments.
	 * @param string $name Block name.
	 * @return array
	 */
	public static function scope_accordion_script( array $args, string $name ): array {
		if ( 'blockova/accordion' === $name ) {
			$args['view_script_handles'] = array();
		}
		return $args;
	}

	/**
	 * Load the native exclusive-group setup for the rendered opt-in block.
	 *
	 * @param string $content Saved block markup.
	 * @param array  $block Parsed block.
	 * @return string
	 */
	public static function enqueue_exclusive_script( string $content, array $block ): string {
		if ( true === ( $block['attrs']['exclusive'] ?? false ) ) {
			wp_enqueue_script( 'blockova-accordion-view-script' );
		}
		return $content;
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
