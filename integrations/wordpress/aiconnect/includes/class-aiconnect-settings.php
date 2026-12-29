<?php
/**
 * The plugin's two settings on the AI Connect page under Settings. The site's TensorPass site key gives a visitor
 * without AI Wallet free answers when they are available and the TensorPass sign in, and lists the site in Explore;
 * without one, the chat offers OpenRouter alone and the page writes a warning to the browser's console. The page Your
 * sites at https://plan.tensorpass.app/sites and the command `npx @tensorpass/aiconnect site-key <domain>` issue one.
 * The developer ID is the Solana or Bitcoin address of the developer who set the chat up, which earns them a share of
 * the plan payments of the subscribers the site brings. Both are public: the plugin writes them into the pages that
 * show a chat.
 *
 * @package AIConnect
 */

defined( 'ABSPATH' ) || exit;

final class AIConnect_Settings {

	const OPTION     = 'aiconnect_site_key';
	const DEV_OPTION = 'aiconnect_dev_id';
	const PAGE       = 'aiconnect';
	const GROUP      = 'aiconnect';
	const SECTION    = 'aiconnect_web_accounts';
	const FORMAT     = '/^tpk_[A-Za-z0-9_-]{24}$/';
	/**
	 * The shape of a Solana address in base58, of a Bitcoin bech32 address in one case, or of a Bitcoin base58
	 * address. TensorPass checks the curve and the checksum when the chat sends the address.
	 */
	const DEV_FORMAT = '/^([1-9A-HJ-NP-Za-km-z]{32,44}|bc1[02-9ac-hj-np-z]{8,87}|BC1[02-9AC-HJ-NP-Z]{8,87}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/';

	public static function register(): void {
		register_setting(
			self::GROUP,
			self::OPTION,
			array(
				'type'              => 'string',
				'default'           => '',
				'sanitize_callback' => array( self::class, 'sanitize' ),
			)
		);
		register_setting(
			self::GROUP,
			self::DEV_OPTION,
			array(
				'type'              => 'string',
				'default'           => '',
				'sanitize_callback' => array( self::class, 'sanitize_dev_id' ),
			)
		);
		add_settings_section( self::SECTION, __( 'Visitors without AI Wallet', 'aiconnect' ), '__return_null', self::PAGE );
		add_settings_field( self::OPTION, __( 'TensorPass site key', 'aiconnect' ), array( self::class, 'field' ), self::PAGE, self::SECTION, array( 'label_for' => self::OPTION ) );
		add_settings_field( self::DEV_OPTION, __( 'Developer ID', 'aiconnect' ), array( self::class, 'dev_field' ), self::PAGE, self::SECTION, array( 'label_for' => self::DEV_OPTION ) );
	}

	public static function add_page(): void {
		add_options_page( __( 'AI Connect', 'aiconnect' ), __( 'AI Connect', 'aiconnect' ), 'manage_options', self::PAGE, array( self::class, 'page' ) );
	}

	/**
	 * The key as saved: a key of the right form, or nothing. Another value keeps the key saved before it.
	 *
	 * @param mixed $value The value the settings form sent.
	 */
	public static function sanitize( $value ): string {
		$key = trim( (string) $value );
		if ( '' === $key || 1 === preg_match( self::FORMAT, $key ) ) {
			return $key;
		}
		add_settings_error( self::OPTION, 'aiconnect_site_key_invalid', __( 'A TensorPass site key starts with tpk_ and has 28 characters.', 'aiconnect' ) );
		return self::site_key();
	}

	/**
	 * The developer ID as saved: an address of the right shape, or nothing. Another value keeps the ID saved before it.
	 *
	 * @param mixed $value The value the settings form sent.
	 */
	public static function sanitize_dev_id( $value ): string {
		$dev_id = trim( (string) $value );
		if ( '' === $dev_id || 1 === preg_match( self::DEV_FORMAT, $dev_id ) ) {
			return $dev_id;
		}
		add_settings_error( self::DEV_OPTION, 'aiconnect_dev_id_invalid', __( 'A developer ID is a Solana or a Bitcoin address.', 'aiconnect' ) );
		return self::dev_id();
	}

	public static function site_key(): string {
		return (string) get_option( self::OPTION, '' );
	}

	public static function dev_id(): string {
		return (string) get_option( self::DEV_OPTION, '' );
	}

	public static function field(): void {
		printf(
			'<input type="text" id="%1$s" name="%1$s" value="%2$s" class="regular-text code" spellcheck="false" autocomplete="off" placeholder="tpk_">',
			esc_attr( self::OPTION ),
			esc_attr( self::site_key() )
		);
		printf(
			'<p class="description">%1$s <a href="https://plan.tensorpass.app/sites">%2$s</a></p>',
			esc_html__( 'Every site needs its key. It gives a visitor without AI Wallet free answers when they are available and the TensorPass sign in, and lists the site in Explore in the TensorPass app. Without a key, the chat offers OpenRouter alone to those visitors.', 'aiconnect' ),
			esc_html__( 'Get the key for this site.', 'aiconnect' )
		);
	}

	public static function dev_field(): void {
		printf(
			'<input type="text" id="%1$s" name="%1$s" value="%2$s" class="regular-text code" spellcheck="false" autocomplete="off">',
			esc_attr( self::DEV_OPTION ),
			esc_attr( self::dev_id() )
		);
		printf(
			'<p class="description">%1$s <a href="https://plan.tensorpass.app/developers">%2$s</a></p>',
			esc_html__( 'The Solana or Bitcoin address of the developer who set up this chat. The developer earns 2.5% of each TensorPass plan payment of a subscriber this site brings, and the site 2.5% for 2 years. Without it, the site earns 5% for a year.', 'aiconnect' ),
			esc_html__( 'Check an address and its earnings.', 'aiconnect' )
		);
	}

	public static function page(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		echo '<div class="wrap"><h1>' . esc_html( get_admin_page_title() ) . '</h1><form action="options.php" method="post">';
		settings_fields( self::GROUP );
		do_settings_sections( self::PAGE );
		submit_button();
		echo '</form></div>';
	}
}
