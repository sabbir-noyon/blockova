<?php
/**
 * Render a public content list with the Query Grid's semantic card markup.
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
	 * @return void
	 */
	public static function render( array $items, array $attributes ): void {
		if ( ! $items ) {
			?>
			<p class="blockova-query-grid__empty"><?php esc_html_e( 'No public posts found.', 'blockova' ); ?></p>
			<?php
			return;
		}

		$show_image   = false !== ( $attributes['showImage'] ?? true );
		$show_date    = false !== ( $attributes['showDate'] ?? true );
		$show_excerpt = false !== ( $attributes['showExcerpt'] ?? true );
		?>
		<ul class="blockova-query-grid__items" role="list">
			<?php foreach ( $items as $item ) : ?>
				<li class="blockova-query-grid__item">
					<?php if ( $show_image && $item['image'] ) : ?>
						<?php self::image( $item['image'] ); ?>
					<?php endif; ?>
					<h3 class="blockova-query-grid__title">
						<?php if ( '' !== $item['url'] ) : ?>
							<a href="<?php echo esc_url( $item['url'] ); ?>"><?php echo esc_html( $item['title'] ); ?></a>
						<?php else : ?>
							<?php echo esc_html( $item['title'] ); ?>
						<?php endif; ?>
					</h3>
					<?php if ( $show_date && $item['dateTime'] ) : ?>
						<time class="blockova-query-grid__date" datetime="<?php echo esc_attr( $item['dateTime'] ); ?>"><?php echo esc_html( $item['date'] ); ?></time>
					<?php endif; ?>
					<?php if ( $show_excerpt && '' !== $item['excerpt'] ) : ?>
						<p class="blockova-query-grid__excerpt"><?php echo esc_html( $item['excerpt'] ); ?></p>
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
	 * @return void
	 */
	private static function image( array $image ): void {
		?>
		<img class="blockova-query-grid__image" src="<?php echo esc_url( $image['src'] ); ?>" alt="<?php echo esc_attr( $image['alt'] ); ?>"
			width="<?php echo esc_attr( (string) $image['width'] ); ?>" height="<?php echo esc_attr( (string) $image['height'] ); ?>"
			<?php if ( $image['srcSet'] ) : ?>
				srcset="<?php echo esc_attr( $image['srcSet'] ); ?>" sizes="<?php echo esc_attr( $image['sizes'] ); ?>"
			<?php endif; ?>
			loading="lazy" decoding="async">
		<?php
	}
}
