<?php
/**
 * Native Welcome & Documentation screen.
 *
 * @package Blockova
 */

namespace Blockova\Admin;

defined( 'ABSPATH' ) || exit;

/**
 * Registers and renders the read-only editorial guide.
 */
final class Welcome {
	private const CAPABILITY = 'edit_posts';

	private const SLUG = 'blockova';

	/**
	 * Native WordPress screen hook returned when registering the menu.
	 *
	 * @var string
	 */
	private string $screen_hook = '';

	/**
	 * Creates the screen with the installed plugin directory.
	 *
	 * @param string $directory Installed Blockova directory.
	 */
	private function __construct( private readonly string $directory ) {}

	/**
	 * Hooks the screen into WordPress admin.
	 *
	 * @param string $directory Installed Blockova directory.
	 */
	public static function boot( string $directory ): void {
		$screen = new self( $directory );
		add_action( 'admin_menu', array( $screen, 'register' ) );
		add_action( 'admin_enqueue_scripts', array( $screen, 'enqueue' ) );
	}

	/**
	 * Adds the native Blockova menu for users who can use the post editor.
	 */
	public function register(): void {
		if ( ! current_user_can( self::CAPABILITY ) ) {
			return;
		}

		$icon_path = $this->directory . '/assets/admin/menu.svg';
		$icon      = is_readable( $icon_path ) ? file_get_contents( $icon_path ) : false; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- Local, bundled artwork.
		$menu_icon = is_string( $icon ) && '' !== $icon
			? 'data:image/svg+xml;base64,' . base64_encode( $icon ) // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode -- Native admin menu SVG format.
			: 'dashicons-layout';

		$this->screen_hook = add_menu_page(
			__( 'Welcome & Documentation', 'blockova' ),
			__( 'Blockova', 'blockova' ),
			self::CAPABILITY,
			self::SLUG,
			array( $this, 'render' ),
			$menu_icon
		);
	}

	/**
	 * Loads the stylesheet and section navigation only on the registered screen.
	 *
	 * @param string $hook Current WordPress admin screen hook.
	 */
	public function enqueue( string $hook ): void {
		if ( '' === $this->screen_hook || $hook !== $this->screen_hook ) {
			return;
		}

		$stylesheet = $this->directory . '/assets/admin/welcome.css';
		if ( is_readable( $stylesheet ) ) {
			wp_enqueue_style( 'blockova-welcome', $this->asset_url( 'welcome.css' ), array(), (string) filemtime( $stylesheet ) );
		}

		$script = $this->directory . '/assets/admin/welcome.js';
		if ( is_readable( $script ) ) {
			wp_enqueue_script( 'blockova-welcome', $this->asset_url( 'welcome.js' ), array(), (string) filemtime( $script ), true );
		}
	}

	/**
	 * Displays the approved documentation design without mutating site data.
	 */
	public function render(): void {
		if ( ! current_user_can( self::CAPABILITY ) ) {
			wp_die( esc_html__( 'You do not have permission to view this page.', 'blockova' ), '', array( 'response' => 403 ) );
		}

		$wordmark = $this->asset_url( 'logo.svg' );
		$groups   = $this->block_groups();
		$minimums = get_file_data(
			$this->directory . '/blockova.php',
			array(
				'wordpress' => 'Requires at least',
				'php'       => 'Requires PHP',
			)
		);

		require __DIR__ . '/welcome-view.php';
	}

	/**
	 * Returns a URL to a bundled admin asset.
	 *
	 * @param string $filename Bundled asset file name.
	 */
	private function asset_url( string $filename ): string {
		return plugins_url( 'assets/admin/' . $filename, $this->directory . '/blockova.php' );
	}

	/**
	 * Returns the approved five primary block entries and their examples.
	 *
	 * @return array<int, array{title: string, description: string, blocks: list<array{id: string, icon: string, title: string, description: string, example: string}>}>
	 */
	private function block_groups(): array {
		return array(
			array(
				'title'       => __( 'Discover', 'blockova' ),
				'description' => __( 'Make public material easier to find.', 'blockova' ),
				'blocks'      => array(
					array(
						'id'          => 'blockova-query-grid',
						'icon'        => 'M11 6H5v6h6zM19 6h-6v6h6zM11 14H5v5h6zM19 14h-6v5h6z',
						'title'       => __( 'Advanced Contextual Query Grid', 'blockova' ),
						'description' => __( 'Show the latest, filtered, or related articles from eligible public content.', 'blockova' ),
						'example'     => __( 'Show related shade and street-tree stories beneath a summer heat article.', 'blockova' ),
					),
					array(
						'id'          => 'blockova-resource-library',
						'icon'        => 'M5 6h9M5 10h9M5 14h5M17 14a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm2.2-.8L22 16',
						'title'       => __( 'Filterable Knowledge Resource Library', 'blockova' ),
						'description' => __( 'Help readers find public resources with search, topic filters, and pagination.', 'blockova' ),
						'example'     => __( 'Give readers one place to look up field guides on water, shade, or civic life.', 'blockova' ),
					),
				),
			),
			array(
				'title'       => __( 'Compose', 'blockova' ),
				'description' => __( 'Give a page manageable structure.', 'blockova' ),
				'blocks'      => array(
					array(
						'id'          => 'blockova-accordion',
						'icon'        => 'M4 5h16v4H4zM4 12h16v7H4zM15 7h3m-3 7 1.5 1.5L18 14',
						'title'       => __( 'Advanced Accordion', 'blockova' ),
						'description' => __( 'Organize longer answers into disclosure items that hold WordPress blocks.', 'blockova' ),
						'example'     => __( 'Answer practical questions about stormwater planting in expandable sections.', 'blockova' ),
					),
					array(
						'id'          => 'blockova-tabs',
						'icon'        => 'M4 9h16v10H4zM4 9V5h6v4m0 0V5h5m0 4V5h5v4',
						'title'       => __( 'Advanced Tabs', 'blockova' ),
						'description' => __( 'Place rich content into labeled panels with a configurable initial selection.', 'blockova' ),
						'example'     => __( 'Compare planting, materials, and maintenance in one design note.', 'blockova' ),
					),
				),
			),
			array(
				'title'       => __( 'Curate', 'blockova' ),
				'description' => __( 'Choose the reading order yourself.', 'blockova' ),
				'blocks'      => array(
					array(
						'id'          => 'blockova-content-collection',
						'icon'        => 'M6 5h13v12H6zM3 8v12h13M9 9h7m-7 4h7',
						'title'       => __( 'Curated Content Collection', 'blockova' ),
						'description' => __( 'Select and order individual public pieces in a list or card layout.', 'blockova' ),
						'example'     => __( 'Arrange a reading list from the introductory guide to the technical case study.', 'blockova' ),
					),
				),
			),
		);
	}
}
