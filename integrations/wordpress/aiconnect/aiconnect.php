<?php
/**
 * Plugin Name:       AI Connect
 * Plugin URI:        https://tensorpass.app/docs/quickstart/wordpress
 * Description:       An AI chat for your site that answers on each visitor's own AI account through AI Wallet, or an account they sign in to in the chat, with your posts and pages served to it as MCP tools.
 * Version:           0.2.1
 * Requires at least: 6.5
 * Requires PHP:      8.1
 * Author:            TensorPass
 * Author URI:        https://tensorpass.app
 * License:           Apache-2.0
 * License URI:       https://www.apache.org/licenses/LICENSE-2.0
 * Text Domain:       aiconnect
 *
 * @package AIConnect
 */

defined( 'ABSPATH' ) || exit;

define( 'AICONNECT_VERSION', '0.2.1' );
define( 'AICONNECT_FILE', __FILE__ );
// The version WordPress writes in the addresses of the plugin's scripts. scripts/package.sh writes assets/version.php
// with a hash of the scripts, so each release gets new addresses, and browsers and page caches that kept the
// scripts of the previous release load the new ones. A copy of the plugin that was never packaged has no
// assets/version.php, and its addresses carry the plugin's version.
define(
	'AICONNECT_SCRIPTS_VERSION',
	is_readable( __DIR__ . '/assets/version.php' ) ? require __DIR__ . '/assets/version.php' : AICONNECT_VERSION
);

require_once __DIR__ . '/includes/class-aiconnect-script.php';
require_once __DIR__ . '/includes/class-aiconnect-chat.php';
require_once __DIR__ . '/includes/class-aiconnect-mcp.php';
require_once __DIR__ . '/includes/class-aiconnect-settings.php';
require_once __DIR__ . '/includes/class-aiconnect-woocommerce.php';

add_action( 'init', array( 'AIConnect_Script', 'register' ) );
add_action( 'init', array( 'AIConnect_Chat', 'register' ) );
add_action( 'rest_api_init', array( 'AIConnect_Mcp', 'register_routes' ) );
add_action( 'admin_init', array( 'AIConnect_Settings', 'register' ) );
add_action( 'admin_menu', array( 'AIConnect_Settings', 'add_page' ) );
