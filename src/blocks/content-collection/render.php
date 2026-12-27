<?php
/**
 * Server-side Curated Content Collection rendering.
 *
 * @package Blockova
 */

use Blockova\Content\CardRenderer;
use Blockova\Content\PublicContent;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$blockova_ids     = $attributes['selectedIds'] ?? array();
$blockova_items   = PublicContent::collection( is_array( $blockova_ids ) ? $blockova_ids : array() );
$blockova_heading = $attributes['heading'] ?? '';
$blockova_heading = is_string( $blockova_heading ) ? wp_html_excerpt( sanitize_text_field( $blockova_heading ), 120, '' ) : '';
$blockova_layout  = 'list' === ( $attributes['layout'] ?? 'cards' ) ? 'is-layout-list' : 'is-layout-cards';
?>
<div <?php echo get_block_wrapper_attributes( array( 'class' => $blockova_layout ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- WordPress escapes each wrapper attribute. ?>>
	<?php if ( '' !== $blockova_heading ) : ?>
		<h2 class="blockova-content-collection__heading"><?php echo esc_html( $blockova_heading ); ?></h2>
	<?php endif; ?>
	<?php CardRenderer::render( $blockova_items, array_merge( $attributes, array( 'showDate' => false ) ), 'blockova-content-collection' ); ?>
</div>
