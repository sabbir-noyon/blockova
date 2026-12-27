<?php
/**
 * Server-side Query Grid rendering.
 *
 * @package Blockova
 */

use Blockova\Content\CardRenderer;
use Blockova\Content\GridPresentation;
use Blockova\Content\PublicContent;
use Blockova\Content\QuerySpec;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$blockova_spec    = QuerySpec::from_attributes( $attributes );
$blockova_context = 'related' === $blockova_spec->query_mode ? GridPresentation::context_id( $block ) : 0;
$blockova_items   = PublicContent::query( $blockova_spec, null, $blockova_context );
$blockova_style   = GridPresentation::style( $attributes );
$blockova_archive = true === ( $attributes['showArchive'] ?? false ) && PublicContent::supports_type( $blockova_spec->post_type )
	? get_post_type_archive_link( $blockova_spec->post_type )
	: false;
?>
<div <?php echo get_block_wrapper_attributes( '' !== $blockova_style ? array( 'style' => $blockova_style ) : array() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- WordPress escapes each wrapper attribute. ?>>
	<?php CardRenderer::render( $blockova_items, $attributes ); ?>
	<?php if ( $blockova_archive ) : ?>
		<p class="blockova-query-grid__archive">
			<a href="<?php echo esc_url( $blockova_archive ); ?>"><?php esc_html_e( 'View archive', 'blockova' ); ?></a>
		</p>
	<?php endif; ?>
</div>
