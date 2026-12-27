<?php
/**
 * Plugin Name: Blockova
 * Description: Native editorial blocks for contextual queries and curated public content collections.
 * Version: 0.1.0
 * Requires at least: 6.8.13
 * Requires PHP: 8.3
 * Author: Sabbir Noyon
 * Author URI: https://www.sabbirnoyon.com
 * License: GPL-2.0-or-later
 * License URI: https://www.gnu.org/licenses/old-licenses/gpl-2.0.html
 * Text Domain: blockova
 * Domain Path: /languages
 *
 * @package Blockova
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_action(
	'plugins_loaded',
	static function () {
		$minimum_met = version_compare( PHP_VERSION, '8.3', '>=' )
			&& version_compare( get_bloginfo( 'version' ), '6.8.13', '>=' )
			&& function_exists( 'wp_register_block_types_from_metadata_collection' );
		$autoload    = __DIR__ . '/vendor/autoload.php';
		$manifest    = __DIR__ . '/build/blocks-manifest.php';

		if ( ! $minimum_met || ! is_readable( $autoload ) || ! is_readable( $manifest ) ) {
			add_action(
				'admin_notices',
				static function () use ( $minimum_met ) {
					if ( ! current_user_can( 'activate_plugins' ) ) {
						return;
					}
					$message = $minimum_met
						? __( 'Blockova is missing its compiled assets or Composer autoloader. Install the complete build or follow the source build instructions.', 'blockova' )
						: __( 'Blockova requires WordPress 6.8.13 or later and PHP 8.3 or later.', 'blockova' );
					printf( '<div class="notice notice-warning"><p>%s</p></div>', esc_html( $message ) );
				}
			);
			return;
		}

		require_once $autoload;
		Blockova\Plugin::boot( __DIR__ );
	}
);
