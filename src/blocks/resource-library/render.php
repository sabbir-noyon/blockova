<?php
/**
 * Server-render the Resource Library and its native public controls.
 *
 * @package Blockova
 */

use Blockova\Content\CardRenderer;
use Blockova\Content\GridPresentation;
use Blockova\Content\QuerySpec;
use Blockova\Content\ResourceLibrary;
use Blockova\Content\ResourceRequest;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$blockova_configuration = ResourceLibrary::configuration( $attributes );
$blockova_display       = ResourceLibrary::display( $attributes );
$blockova_style         = GridPresentation::style( $attributes );
$blockova_wrapper       = get_block_wrapper_attributes( '' !== $blockova_style ? array( 'style' => $blockova_style ) : array() );

if ( ! $blockova_configuration ) {
	?>
	<div <?php echo $blockova_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- WordPress escapes wrapper attributes. ?>>
		<p><?php esc_html_e( 'Resources are unavailable for this configuration.', 'blockova' ); ?></p>
	</div>
	<?php
	return;
}

$blockova_initial    = ResourceLibrary::initial_term( $blockova_configuration, $attributes['initialTerm'] ?? 0 );
$blockova_descriptor = ResourceRequest::is_document() ? ResourceLibrary::descriptor( $blockova_configuration ) : null;
if ( null === $blockova_descriptor ) {
	?>
	<div <?php echo $blockova_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- WordPress escapes wrapper attributes. ?>>
		<?php CardRenderer::render( ResourceLibrary::cards( $blockova_configuration, $blockova_initial ), $blockova_display, 'blockova-resource-library' ); ?>
	</div>
	<?php
	return;
}

$blockova_search_label       = ResourceLibrary::label( $attributes['searchLabel'] ?? '' );
$blockova_search_placeholder = ResourceLibrary::label( $attributes['searchPlaceholder'] ?? '' );
$blockova_request            = ResourceRequest::for_block(
	$blockova_configuration + $blockova_display + array(
		'initial'           => $blockova_initial,
		'searchLabel'       => $blockova_search_label,
		'searchPlaceholder' => $blockova_search_placeholder,
		'style'             => $blockova_style,
	)
);
$blockova_state              = ResourceLibrary::context( $blockova_request, $blockova_configuration, $blockova_display, $blockova_initial, $blockova_descriptor );
$blockova_taxonomy           = get_taxonomy( $blockova_configuration['taxonomy'] );
$blockova_options            = $blockova_display['showFilters'] ? ResourceLibrary::terms( $blockova_configuration, $blockova_initial, (int) $blockova_state['term'] ) : array();

wp_interactivity_state(
	ResourceLibrary::STORE,
	array(
		'isSelectedTerm'      => static function (): bool {
			$context = wp_interactivity_get_context();
			return ( $context['term'] ?? null ) === ( $context['optionTerm'] ?? null );
		},
		'ariaBusy'            => static fn(): string => 'false',
		'showSummary'         => static fn(): bool => true,
		'showEmpty'           => static fn(): bool => (bool) ( wp_interactivity_get_context()['empty'] ?? false ),
		'showPreviousResults' => static fn(): bool => false,
	)
);
?>
<div <?php echo $blockova_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- WordPress escapes wrapper attributes. ?>
	data-wp-interactive="blockova/resource-library"
	data-wp-init="callbacks.initialize"
	<?php echo wp_interactivity_data_wp_context( $blockova_state ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- WordPress serializes and escapes context attributes. ?>>
	<?php if ( $blockova_display['showSearch'] || $blockova_options ) : ?>
		<form method="get" action="<?php echo esc_url( $blockova_request->action ); ?>" class="blockova-resource-library__form" data-wp-on--submit="actions.submit">
			<?php foreach ( $blockova_request->preserved as $blockova_key => $blockova_value ) : ?>
				<input type="hidden" name="<?php echo esc_attr( $blockova_key ); ?>" value="<?php echo esc_attr( $blockova_value ); ?>">
			<?php endforeach; ?>
			<?php if ( $blockova_display['showSearch'] ) : ?>
				<div class="blockova-resource-library__field">
					<label for="<?php echo esc_attr( $blockova_state['nameSearch'] ); ?>">
						<?php echo esc_html( '' !== $blockova_search_label ? $blockova_search_label : __( 'Search resources', 'blockova' ) ); ?>
					</label>
					<input type="search" id="<?php echo esc_attr( $blockova_state['nameSearch'] ); ?>"
						name="<?php echo esc_attr( $blockova_state['nameSearch'] ); ?>"
						placeholder="<?php echo esc_attr( $blockova_search_placeholder ); ?>"
						maxlength="<?php echo esc_attr( (string) ( QuerySpec::MAX_SEARCH * 2 ) ); ?>"
						data-wp-bind--value="context.search" data-wp-on--input="actions.search" data-wp-on--compositionend="actions.search">
				</div>
			<?php endif; ?>
			<?php if ( $blockova_options ) : ?>
				<div class="blockova-resource-library__field">
					<label for="<?php echo esc_attr( $blockova_state['nameTerm'] ); ?>">
						<?php
						/* translators: %s: Singular taxonomy name. */
						echo esc_html( sprintf( __( 'Filter by %s', 'blockova' ), $blockova_taxonomy->labels->singular_name ) );
						?>
					</label>
					<select id="<?php echo esc_attr( $blockova_state['nameTerm'] ); ?>" name="<?php echo esc_attr( $blockova_state['nameTerm'] ); ?>"
						data-wp-bind--value="context.term" data-wp-on--change="actions.filter">
						<option value="0" <?php echo wp_interactivity_data_wp_context( array( 'optionTerm' => '0' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Context is serialized and escaped by WordPress. ?>
							data-wp-bind--selected="state.isSelectedTerm"><?php esc_html_e( 'All topics', 'blockova' ); ?></option>
						<?php foreach ( $blockova_options as $blockova_term => $blockova_label ) : ?>
							<option value="<?php echo esc_attr( (string) $blockova_term ); ?>"
								<?php echo wp_interactivity_data_wp_context( array( 'optionTerm' => (string) $blockova_term ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Context is serialized and escaped by WordPress. ?>
								data-wp-bind--selected="state.isSelectedTerm"><?php echo esc_html( $blockova_label ); ?></option>
						<?php endforeach; ?>
					</select>
				</div>
			<?php endif; ?>
			<div class="blockova-resource-library__actions">
				<button type="submit"><?php esc_html_e( 'Apply filters', 'blockova' ); ?></button>
				<a href="<?php echo esc_url( $blockova_state['resetUrl'] ); ?>" data-wp-on--click="actions.reset"><?php esc_html_e( 'Reset filters', 'blockova' ); ?></a>
			</div>
		</form>
	<?php endif; ?>

	<h2 class="blockova-resource-library__heading" data-blockova-results-heading tabindex="-1"><?php esc_html_e( 'Resource results', 'blockova' ); ?></h2>
	<div class="blockova-resource-library__status" aria-live="polite" aria-atomic="true">
		<div data-wp-bind--hidden="!state.showSummary">
			<p class="blockova-resource-library__count" data-wp-text="context.countText"></p>
			<p class="blockova-resource-library__capped" data-wp-bind--hidden="!context.cappedText" data-wp-text="context.cappedText"></p>
		</div>
		<p class="blockova-resource-library__loading" data-wp-bind--hidden="!context.loading"><?php esc_html_e( 'Loading resources…', 'blockova' ); ?></p>
	</div>
	<div class="blockova-resource-library__error" data-wp-bind--hidden="!context.error" aria-live="polite">
		<p data-wp-bind--hidden="context.stale"><?php esc_html_e( 'Resources could not be updated. Try again or load a fresh page.', 'blockova' ); ?></p>
		<p data-wp-bind--hidden="!context.stale"><?php esc_html_e( 'This page has an older resource configuration. Load a fresh page to continue.', 'blockova' ); ?></p>
		<p data-wp-bind--hidden="!state.showPreviousResults"><?php esc_html_e( 'The results below are from the last successful search.', 'blockova' ); ?></p>
		<button type="button" data-wp-bind--hidden="!context.canRetry" data-wp-on--click="actions.retry"><?php esc_html_e( 'Retry', 'blockova' ); ?></button>
		<a data-wp-bind--href="context.recoveryUrl"><?php esc_html_e( 'Load a fresh page', 'blockova' ); ?></a>
	</div>
	<div class="blockova-resource-library__results" data-wp-bind--aria-busy="state.ariaBusy">
		<p class="blockova-resource-library__empty" data-wp-bind--hidden="!state.showEmpty"><?php esc_html_e( 'No matching resources found.', 'blockova' ); ?></p>
		<ul class="blockova-resource-library__items" role="list" data-wp-bind--hidden="context.empty">
			<template data-wp-each--card="context.items" data-wp-each-key="context.card.id">
				<li class="blockova-resource-library__item">
					<?php if ( $blockova_display['showImage'] ) : ?>
						<img class="blockova-resource-library__image" loading="lazy" decoding="async"
							data-wp-bind--hidden="!context.card.image" data-wp-bind--src="context.card.image.src"
							data-wp-bind--srcset="context.card.image.srcSet" data-wp-bind--sizes="context.card.image.sizes"
							data-wp-bind--width="context.card.image.width" data-wp-bind--height="context.card.image.height"
							data-wp-bind--alt="context.card.image.alt">
					<?php endif; ?>
					<?php if ( $blockova_display['showTitle'] ) : ?>
						<h3 class="blockova-resource-library__title">
							<?php if ( $blockova_display['showLink'] ) : ?>
								<a data-wp-bind--hidden="!context.card.url" data-wp-bind--href="context.card.url" data-wp-text="context.card.title"></a>
								<span data-wp-bind--hidden="context.card.url" data-wp-text="context.card.title"></span>
							<?php else : ?>
								<span data-wp-text="context.card.title"></span>
							<?php endif; ?>
						</h3>
					<?php endif; ?>
					<?php if ( $blockova_display['showDate'] ) : ?>
						<time class="blockova-resource-library__date" data-wp-bind--hidden="!context.card.dateTime"
							data-wp-bind--datetime="context.card.dateTime" data-wp-text="context.card.date"></time>
					<?php endif; ?>
					<?php if ( $blockova_display['showExcerpt'] ) : ?>
						<p class="blockova-resource-library__excerpt" data-wp-bind--hidden="!context.card.excerpt" data-wp-text="context.card.excerpt"></p>
					<?php endif; ?>
					<?php if ( ! $blockova_display['showTitle'] && $blockova_display['showLink'] ) : ?>
						<a class="blockova-resource-library__link" data-wp-bind--hidden="!context.card.url"
							data-wp-bind--href="context.card.url"><?php esc_html_e( 'Read more', 'blockova' ); ?><span class="screen-reader-text">: <span data-wp-text="context.card.title"></span></span></a>
					<?php endif; ?>
				</li>
			</template>
		</ul>
	</div>
	<?php if ( $blockova_display['showPagination'] ) : ?>
		<nav class="blockova-resource-library__pages" aria-label="<?php esc_attr_e( 'Resource pages', 'blockova' ); ?>" data-wp-bind--hidden="!context.hasPages">
			<ul role="list">
				<template data-wp-each--page-link="context.pages" data-wp-each-key="context.pageLink.number">
					<li>
						<a class="blockova-resource-library__page" data-wp-bind--href="context.pageLink.url"
							data-wp-bind--aria-current="context.pageLink.ariaCurrent" data-wp-bind--aria-label="context.pageLink.ariaLabel"
							data-wp-on--click="actions.paginate" data-wp-text="context.pageLink.label"></a>
					</li>
				</template>
			</ul>
		</nav>
	<?php endif; ?>
</div>
