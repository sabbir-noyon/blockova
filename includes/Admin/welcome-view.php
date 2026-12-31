<?php
/**
 * Welcome & Documentation screen markup.
 *
 * @package Blockova
 */

namespace Blockova\Admin;

defined( 'ABSPATH' ) || exit;
?>
<div class="wrap">
	<hr class="wp-header-end" aria-hidden="true">
	<div id="blockova-welcome" class="blockova-welcome" data-blockova-destination tabindex="-1">
		<div class="mast">
			<img src="<?php echo esc_url( $wordmark ); ?>" width="154" height="38" alt="<?php esc_attr_e( 'Blockova', 'blockova' ); ?>" class="wordmark">
			<span class="location"><?php esc_html_e( 'Welcome & Documentation', 'blockova' ); ?></span>
		</div>
		<nav class="jump" aria-label="<?php esc_attr_e( 'Blockova documentation', 'blockova' ); ?>">
			<a href="#blockova-blocks"><?php esc_html_e( 'Block library', 'blockova' ); ?></a>
			<a href="#blockova-start"><?php esc_html_e( 'Getting started', 'blockova' ); ?></a>
			<a href="#blockova-publishing"><?php esc_html_e( 'Publishing guidance', 'blockova' ); ?></a>
		</nav>
		<section class="hero" aria-labelledby="blockova-welcome-title">
			<div class="hero-text">
				<p class="eyebrow"><?php esc_html_e( 'Editorial toolkit', 'blockova' ); ?></p>
				<h1 id="blockova-welcome-title" data-blockova-destination-heading tabindex="-1"><?php esc_html_e( 'Build a clearer path through your content.', 'blockova' ); ?></h1>
				<p><?php esc_html_e( 'Discover related stories, compose richer pages, and curate a reading sequence in the WordPress block editor.', 'blockova' ); ?></p>
				<a class="cta" href="#blockova-blocks"><?php esc_html_e( 'Explore the blocks', 'blockova' ); ?></a>
			</div>
			<div class="plan" aria-hidden="true">
				<svg viewBox="0 0 430 269" focusable="false">
					<defs>
						<pattern id="blockova-plan-grid" width="18" height="18" patternUnits="userSpaceOnUse">
							<path d="M18 0H0v18" fill="none" stroke="#b5c8b5" stroke-width=".55"/>
						</pattern>
					</defs>
					<rect x="35" y="17" width="362" height="236" fill="url(#blockova-plan-grid)"/>
					<path d="M76 50h258v174H76zM193 50v174M193 125h141" fill="#294e3e" stroke="#77a086" stroke-width="1.5"/>
					<path d="M76 50h117v174H76z" fill="#d4ed80" stroke="#d4ed80"/>
					<path d="M97 78h73M97 91h45M214 78h67M214 91h81M214 155h67M214 168h48" stroke="#e5f4de" stroke-width="2"/>
					<path d="M97 78h73M97 91h45M97 114h73v78H97zM121 114v78m25-78v78M97 153h73" fill="none" stroke="#39553d" stroke-width="1.5"/>
					<path d="M214 185h37v19h-37zm42 0h37v19h-37zm43 0h19v19h-19z" fill="#7d9f76"/>
					<path d="M55 50v174m-7-174h14m-14 174h14M76 33h258m-258-7v14m258-14v14" stroke="#a2bda7" stroke-width="1"/>
					<path d="M339 217l35 23m-12-2 12 2-5-11M78 223l-29 15" fill="none" stroke="#cce58a" stroke-width="1.25"/>
				</svg>
				<div class="plan-labels">
					<span><?php esc_html_e( 'Discover', 'blockova' ); ?></span>
					<span><?php esc_html_e( 'Compose', 'blockova' ); ?></span>
					<span><?php esc_html_e( 'Curate', 'blockova' ); ?></span>
				</div>
			</div>
		</section>
		<section id="blockova-blocks" class="library" aria-labelledby="blockova-library-title" data-blockova-destination tabindex="-1">
			<header class="section-head">
				<p class="eyebrow"><?php esc_html_e( 'Block library', 'blockova' ); ?></p>
				<h2 id="blockova-library-title" data-blockova-destination-heading tabindex="-1"><?php esc_html_e( 'Three editorial jobs', 'blockova' ); ?></h2>
			</header>
			<div class="groups">
				<?php foreach ( $groups as $blockova_group ) : ?>
					<section class="group">
						<div class="group-heading">
							<h3><?php echo esc_html( $blockova_group['title'] ); ?></h3>
							<p><?php echo esc_html( $blockova_group['description'] ); ?></p>
						</div>
						<div class="group-entries">
							<?php foreach ( $blockova_group['blocks'] as $blockova_entry ) : ?>
								<article class="entry" id="<?php echo esc_attr( $blockova_entry['id'] ); ?>">
									<span class="symbol" aria-hidden="true">
										<svg viewBox="0 0 24 24" focusable="false"><path d="<?php echo esc_attr( $blockova_entry['icon'] ); ?>"/></svg>
									</span>
									<div class="entry-copy">
										<h4><?php echo esc_html( $blockova_entry['title'] ); ?></h4>
										<p><?php echo esc_html( $blockova_entry['description'] ); ?></p>
									</div>
									<p class="use-case"><?php echo esc_html( $blockova_entry['example'] ); ?></p>
								</article>
							<?php endforeach; ?>
						</div>
					</section>
				<?php endforeach; ?>
			</div>
		</section>
		<section class="guidance" id="blockova-start" aria-labelledby="blockova-start-title" data-blockova-destination tabindex="-1">
			<header>
				<p class="eyebrow"><?php esc_html_e( 'Getting started', 'blockova' ); ?></p>
				<h2 id="blockova-start-title" data-blockova-destination-heading tabindex="-1"><?php esc_html_e( 'Your first editorial page', 'blockova' ); ?></h2>
				<p><?php esc_html_e( 'The examples follow Civic Places Review, a publication about public places.', 'blockova' ); ?></p>
			</header>
			<ol>
				<li>
					<strong><?php esc_html_e( 'Choose the source.', 'blockova' ); ?></strong>
					<span><?php esc_html_e( 'Publish a few articles and organize them with meaningful topics. Add contextual alternative text to featured images.', 'blockova' ); ?></span>
				</li>
				<li>
					<strong><?php esc_html_e( 'Place the blocks.', 'blockova' ); ?></strong>
					<span><?php esc_html_e( 'Open a page or post in the block editor, find Blockova in the inserter, then choose a block for the reading task.', 'blockova' ); ?></span>
					<span><?php esc_html_e( 'Search for Query Grid, Resource Library, Accordion, Tabs, or Content Collection.', 'blockova' ); ?></span>
					<div class="editor-links">
						<a href="<?php echo esc_url( admin_url( 'post-new.php' ) ); ?>"><?php esc_html_e( 'Create a post', 'blockova' ); ?></a>
						<?php if ( current_user_can( 'edit_pages' ) ) : ?>
							<a href="<?php echo esc_url( admin_url( 'post-new.php?post_type=page' ) ); ?>"><?php esc_html_e( 'Create a page', 'blockova' ); ?></a>
						<?php endif; ?>
					</div>
				</li>
				<li>
					<strong><?php esc_html_e( 'Preview as a reader.', 'blockova' ); ?></strong>
					<span><?php esc_html_e( 'Check headings and links, narrow layouts, keyboard focus, and both matching and empty Resource Library searches.', 'blockova' ); ?></span>
				</li>
			</ol>
		</section>
		<section class="publishing" id="blockova-publishing" aria-labelledby="blockova-publishing-title" data-blockova-destination tabindex="-1">
			<header>
				<p class="eyebrow"><?php esc_html_e( 'Publishing guidance', 'blockova' ); ?></p>
				<h2 id="blockova-publishing-title" data-blockova-destination-heading tabindex="-1"><?php esc_html_e( 'Build for readers and editors', 'blockova' ); ?></h2>
			</header>
			<div class="guidance-grid">
				<article>
					<h3><?php esc_html_e( 'Accessible interactions', 'blockova' ); ?></h3>
					<p><?php esc_html_e( 'Use specific accordion labels and distinguishable tab names. Keep headings in a meaningful order and verify that focus remains visible when searching or paging.', 'blockova' ); ?></p>
				</article>
				<article>
					<h3><?php esc_html_e( 'Saved content', 'blockova' ); ?></h3>
					<p><?php esc_html_e( 'Accordion and Tabs preserve the nested blocks you author. Query Grid, Resource Library, and Content Collection retrieve public content while Blockova is active. Preview the page after restoring a revision or changing source content.', 'blockova' ); ?></p>
				</article>
				<article>
					<h3><?php esc_html_e( 'Supporting block types', 'blockova' ); ?></h3>
					<p><?php esc_html_e( 'Add Accordion Item inside Accordion and Tab Item inside Tabs. Together with the five primary blocks, Blockova registers seven types.', 'blockova' ); ?></p>
				</article>
				<article>
					<h3><?php esc_html_e( 'WordPress requirements', 'blockova' ); ?></h3>
					<p>
						<?php
						printf(
							/* translators: 1: Minimum WordPress version. 2: Minimum PHP version. */
							esc_html__( 'Blockova requires WordPress %1$s or later and PHP %2$s or later. Preview with your active theme before publishing.', 'blockova' ),
							esc_html( $minimums['wordpress'] ),
							esc_html( $minimums['php'] )
						);
						?>
					</p>
				</article>
				<article>
					<h3><?php esc_html_e( 'Resource Library fallback', 'blockova' ); ?></h3>
					<p><?php esc_html_e( 'Search, filters, and pagination also work through page reloads when JavaScript is unavailable. If an update fails, retry or reload. Check that the source content is public and matches the selected filters when you see an empty result.', 'blockova' ); ?></p>
				</article>
				<article>
					<h3><?php esc_html_e( 'Block settings', 'blockova' ); ?></h3>
					<p><?php esc_html_e( 'Select a block and open the settings sidebar. Set the query mode in Query Grid, choose visitor controls in Resource Library, or select and order entries in Content Collection. Accordion settings control exclusive opening, and Tabs settings control the default active tab.', 'blockova' ); ?></p>
				</article>
			</div>
		</section>
		<footer>
			<span><?php esc_html_e( 'Blockova', 'blockova' ); ?></span>
			<span><?php esc_html_e( 'Welcome & Documentation', 'blockova' ); ?></span>
			<a href="#blockova-welcome"><?php esc_html_e( 'Back to top', 'blockova' ); ?></a>
		</footer>
	</div>
</div>
