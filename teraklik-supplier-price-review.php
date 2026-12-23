<?php
/**
 * Plugin Name: TeraKlik Supplier Price Review
 * Description: Compare supplier spreadsheets by SKU, flag margin changes and export proposed prices from a private dashboard tool.
 * Version: 1.0.0
 * Author: TeraKlik
 * Author URI: https://tools.teraklik.com/
 * Requires at least: 6.5
 * Requires PHP: 7.4
 * License: GPL-2.0-or-later
 * License URI: https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain: teraklik-supplier-price-review
 *
 * @package TeraKlikSupplierPriceReview
 */

defined( 'ABSPATH' ) || exit;

/**
 * Administrators and, when WooCommerce is active, store managers can review files.
 *
 * @return string
 */
function tkpr_review_permission() {
	return current_user_can( 'manage_options' ) ? 'manage_options' : 'manage_woocommerce';
}

/** Register a private dashboard tool. */
function tkpr_register_review() {
	$hook = add_management_page(
		__( 'TeraKlik Supplier Price Review', 'teraklik-supplier-price-review' ),
		__( 'Supplier Price Review', 'teraklik-supplier-price-review' ),
		tkpr_review_permission(),
		'teraklik-supplier-price-review',
		'tkpr_render_review'
	);
	if ( $hook ) {
		add_action( 'load-' . $hook, 'tkpr_load_review' );
	}
}
add_action( 'admin_menu', 'tkpr_register_review' );

/** Load assets on this page only. */
function tkpr_load_review() {
	wp_enqueue_style( 'tkpr-review', plugins_url( 'review.css', __FILE__ ), array(), '1.0.0' );
	wp_enqueue_script( 'tkpr-review', plugins_url( 'review.js', __FILE__ ), array(), '1.0.0', true );
}

/** Show the workbook comparison tool. */
function tkpr_render_review() {
	if ( ! current_user_can( tkpr_review_permission() ) ) {
		wp_die( esc_html__( 'You cannot access this report.', 'teraklik-supplier-price-review' ) );
	}
	require __DIR__ . '/admin.php';
}
