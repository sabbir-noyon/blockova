<?php
/**
 * Presentation values shared by the Query Grid render path and its metadata.
 *
 * @package Blockova
 */

namespace Blockova\Content;

use WP_Block;

/** Convert block settings and native context into safe render inputs. */
final class GridPresentation {

	/**
	 * Resolve native post context, using the queried post on an actual singular view as fallback.
	 *
	 * @param WP_Block $block Native block instance supplied to render.php.
	 * @return int
	 */
	public static function context_id( WP_Block $block ): int {
		$id          = $block->context['postId'] ?? 0;
		$name        = $block->context['postType'] ?? null;
		$context     = is_int( $id ) && $id > 0 ? get_post( $id ) : null;
		$usable_type = $context && ( 'page' === $context->post_type || PublicContent::supports_type( $context->post_type ) );
		if ( $usable_type && ( null === $name || $context->post_type === $name ) ) {
			return (int) $context->ID;
		}
		return is_singular() ? (int) get_queried_object_id() : 0;
	}

	/**
	 * Convert bounded layout values to fixed CSS declarations.
	 *
	 * @param array<string,mixed> $attributes Untrusted block settings.
	 * @return string
	 */
	public static function style( array $attributes ): string {
		$css = array();
		foreach ( array( 'Desktop', 'Tablet', 'Mobile' ) as $breakpoint ) {
			$count = $attributes[ 'columns' . $breakpoint ] ?? 0;
			if ( is_int( $count ) && $count > 0 ) {
				$max   = 'Mobile' === $breakpoint ? 2 : 6;
				$css[] = '--blockova-columns-' . strtolower( $breakpoint ) . ':repeat(' . min( $max, $count ) . ', minmax(0, 1fr));';
			}
		}

		$gap = $attributes['gridGap'] ?? 0;
		if ( is_int( $gap ) && $gap > 0 ) {
			$css[] = '--blockova-grid-gap:' . min( 64, $gap ) . 'px;';
		}

		$ratio  = $attributes['imageRatio'] ?? 'auto';
		$ratio  = is_string( $ratio ) ? $ratio : 'auto';
		$ratios = array(
			'square'    => '1 / 1',
			'landscape' => '3 / 2',
			'portrait'  => '2 / 3',
		);
		if ( isset( $ratios[ $ratio ] ) ) {
			$css[] = '--blockova-image-ratio:' . $ratios[ $ratio ] . ';';
		}

		return implode( ' ', $css );
	}
}
