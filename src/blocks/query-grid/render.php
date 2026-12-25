<?php
/**
 * Server-side Query Grid rendering.
 *
 * @package Blockova
 */

use Blockova\Content\CardRenderer;
use Blockova\Content\PublicContent;
use Blockova\Content\QuerySpec;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$blockova_items = PublicContent::query( QuerySpec::from_attributes( $attributes ) );
?>
<div <?php echo get_block_wrapper_attributes(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- WordPress escapes each wrapper attribute. ?>>
	<?php CardRenderer::render( $blockova_items, $attributes ); ?>
</div>
