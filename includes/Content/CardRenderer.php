<?php
/**
 * Render a public content list with semantic card markup.
 *
 * @package Blockova
 */

namespace Blockova\Content;

/** Render validated public card data in its HTML contexts. */
final class CardRenderer {

	/**
	 * Render the bounded list inside an existing block wrapper.
	 *
	 * @param list<array<string, mixed>> $items Public card data.
	 * @param array<string, mixed>       $attributes Untrusted block settings.
	 * @param string                     $prefix Registered block's internal CSS prefix.
	 * @return void
	 */
	public static function render( array $items, array $attributes, string $prefix = 'blockova-query-grid' ): void {
		if ( ! $items ) {
			?>
			<p class="<?php echo esc_attr( $prefix . '__empty' ); ?>">
				<?php
				if ( 'blockova-content-collection' === $prefix ) {
					esc_html_e( 'No public content is available in this collection.', 'blockova' );
				} else {
					esc_html_e( 'No public posts found.', 'blockova' );
				}
				?>
			</p>
			<?php
			return;
		}

		$show_image   = false !== ( $attributes['showImage'] ?? true );
		$show_title   = false !== ( $attributes['showTitle'] ?? true );
		$show_date    = false !== ( $attributes['showDate'] ?? true );
		$show_excerpt = false !== ( $attributes['showExcerpt'] ?? true );
		$show_link    = false !== ( $attributes['showLink'] ?? true );
		?>
		<ul class="<?php echo esc_attr( $prefix . '__items' ); ?>" role="list">
			<?php foreach ( $items as $item ) : ?>
				<?php $url = $show_link ? esc_url( $item['url'] ) : ''; ?>
				<li class="<?php echo esc_attr( $prefix . '__item' ); ?>">
					<?php if ( $show_image && $item['image'] ) : ?>
						<?php self::image( $item['image'], $prefix ); ?>
					<?php endif; ?>
					<?php if ( $show_title ) : ?>
						<h3 class="<?php echo esc_attr( $prefix . '__title' ); ?>">
							<?php if ( '' !== $url ) : ?>
								<a href="<?php echo esc_url( $item['url'] ); ?>"><?php echo esc_html( $item['title'] ); ?></a>
							<?php else : ?>
								<?php echo esc_html( $item['title'] ); ?>
							<?php endif; ?>
						</h3>
					<?php endif; ?>
					<?php if ( $show_date && $item['dateTime'] ) : ?>
						<time class="<?php echo esc_attr( $prefix . '__date' ); ?>" datetime="<?php echo esc_attr( $item['dateTime'] ); ?>"><?php echo esc_html( $item['date'] ); ?></time>
					<?php endif; ?>
					<?php if ( $show_excerpt && '' !== $item['excerpt'] ) : ?>
						<p class="<?php echo esc_attr( $prefix . '__excerpt' ); ?>"><?php echo esc_html( $item['excerpt'] ); ?></p>
					<?php endif; ?>
					<?php if ( ! $show_title && '' !== $url ) : ?>
						<?php
						/* translators: %s: The public post title. */
						$label = sprintf( __( 'Read more: %s', 'blockova' ), $item['title'] );
						?>
						<a class="<?php echo esc_attr( $prefix . '__link' ); ?>" href="<?php echo esc_url( $item['url'] ); ?>" aria-label="<?php echo esc_attr( $label ); ?>"><?php esc_html_e( 'Read more', 'blockova' ); ?></a>
					<?php endif; ?>
				</li>
			<?php endforeach; ?>
		</ul>
		<?php
	}

	/**
	 * Render responsive image data from WordPress's attachment API.
	 *
	 * @param array<string, mixed> $image Public image data.
	 * @param string               $prefix Registered block's internal CSS prefix.
	 * @return void
	 */
	private static function image( array $image, string $prefix ): void {
		?>
		<img class="<?php echo esc_attr( $prefix . '__image' ); ?>" src="<?php echo esc_url( $image['src'] ); ?>" alt="<?php echo esc_attr( $image['alt'] ); ?>"
			width="<?php echo esc_attr( (string) $image['width'] ); ?>" height="<?php echo esc_attr( (string) $image['height'] ); ?>"
			<?php if ( $image['srcSet'] ) : ?>
				srcset="<?php echo esc_attr( $image['srcSet'] ); ?>" sizes="<?php echo esc_attr( $image['sizes'] ); ?>"
			<?php endif; ?>
			loading="lazy" decoding="async">
		<?php
	}
}
