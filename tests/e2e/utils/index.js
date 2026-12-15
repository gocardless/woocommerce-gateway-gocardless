/**
 * External dependencies
 */
import { expect, Page } from '@playwright/test';

/**
 * Internal dependencies
 */
const { promisify } = require('util');
const execAsync = promisify(require('child_process').exec);
const {
	goCardlessConfig,
	customer,
	bankDetails,
	gbBankDetails,
	bankData,
	paytoPayId,
	paytoPaymentMethodTitle
} = require('../config');

/**
 * Save admin settings.
 *
 * @param {Page} page Playwright page object
 */
export async function saveSettings(page) {
	await page.waitForTimeout(1000);
	if (await page.getByRole('button', { name: 'Save changes' }).isEnabled()) {
		await page.getByRole('button', { name: 'Save changes' }).click();
		await expect(page.locator('.updated').last()).toContainText(
			'Your settings have been saved.'
		);
	}
}

/**
 * Visit product page in storefront.
 *
 * @param {Page}   page      Playwright page object
 * @param {number} productId Product ID to visit
 */
export async function visitProductPage(page, productId) {
	await page.goto(`/?p=${productId}`);
	await expect(page.locator('.product_title')).toBeVisible();
}

/**
 * Fill billing details on checkout page
 *
 * @param {Page}    page                   Playwright page object
 * @param {Object}  customerBillingDetails Customer billing details
 * @param {boolean} isBlock                Whether to use block checkout
 */
export async function fillBillingDetails(
	page,
	customerBillingDetails,
	isBlock = false
) {
	if (isBlock) {
		await blockFillBillingDetails(page, customerBillingDetails);
		return;
	}
	await page
		.locator('#billing_first_name')
		.fill(customerBillingDetails.firstname);
	await page
		.locator('#billing_last_name')
		.fill(customerBillingDetails.lastname);
	await page
		.locator('#billing_country')
		.selectOption(customerBillingDetails.country);
	await page
		.locator('#billing_address_1')
		.fill(customerBillingDetails.addressfirstline);
	await page
		.locator('#billing_address_2')
		.fill(customerBillingDetails.addresssecondline);
	await page.locator('#billing_city').fill(customerBillingDetails.city);
	if (
		customerBillingDetails.state &&
		(await page.locator('select#billing_state').isVisible())
	) {
		await page
			.locator('#billing_state')
			.selectOption(customerBillingDetails.state);
	}
	await page
		.locator('#billing_postcode')
		.fill(customerBillingDetails.postcode);
	await page.locator('#billing_phone').fill(customerBillingDetails.phone);
	await page.locator('#billing_email').fill(customerBillingDetails.email);
}

/**
 * Add product to cart
 *
 * @param {Page}   page Playwright page object
 * @param {string} slug Product slug
 */
export async function addToCart(page, slug) {
	await page.goto(`/product/${slug}/`);
	await page.locator('.single_add_to_cart_button').click();
	await expect(
		page.getByRole('link', { name: 'View cart' }).first()
	).toBeVisible();
}

/**
 * Fill Billing details on block checkout page
 *
 * @param {Page}   page            Playwright page object
 * @param {Object} customerDetails Customer billing details
 */
export async function blockFillBillingDetails(page, customerDetails) {
	const card = await page.locator('.wc-block-components-address-card');
	if (await card.isVisible()) {
		await card.locator('.wc-block-components-address-card__edit').click();
	}
	await page.locator('#email').fill(customerDetails.email);
	await page.locator('#billing-first_name').fill('');
	await page.locator('#billing-first_name').fill(customerDetails.firstname);
	await page.locator('#billing-first_name').blur();

	await page.locator('#billing-last_name').fill('');
	await page.locator('#billing-last_name').fill(customerDetails.lastname);
	await page.locator('#billing-last_name').blur();

	await page
		.locator('#billing-country')
		.selectOption(customerDetails.country);

	await page.locator('#billing-address_1').fill('');
	await page
		.locator('#billing-address_1')
		.fill(customerDetails.addressfirstline);
	await page.locator('#billing-address_1').blur();

	if (await page.locator('#billing-address_2').isVisible()) {
		await page
			.locator('#billing-address_2')
			.fill(customerDetails.addresssecondline);
	}

	await page.locator('#billing-postcode').fill('');
	await page.locator('#billing-postcode').fill(customerDetails.postcode);
	await page.locator('#billing-postcode').blur();

	await page.locator('#billing-city').fill('');
	await page.locator('#billing-city').fill(customerDetails.city);
	await page.locator('#billing-city').blur();

	if (
		customerDetails.state &&
		(await page.locator('select#billing-state').isVisible())
	) {
		await page
			.locator('select#billing-state')
			.selectOption(customerDetails.state);
		await page.locator('select#billing-state').blur();
	}
}

/**
 * Place order in storefront.
 *
 * @param {Page}    page    Playwright page object
 * @param {boolean} isBlock Whether to use block checkout
 */
export async function placeOrder(page, isBlock = false) {
	await page.waitForTimeout(1500);
	if (isBlock) {
		await expect(
			page.locator(
				'button.wc-block-components-checkout-place-order-button'
			)
		).toBeEnabled();
		await page
			.locator('button.wc-block-components-checkout-place-order-button')
			.click();
	} else {
		await page.locator('#place_order').click();
	}

	await expect(
		page.getByRole('heading', { name: 'Order received' })
	).toBeVisible();
	const orderId = await page
		.locator('li.woocommerce-order-overview__order strong')
		.textContent();
	return orderId;
}

/**
 * Place order in storefront.
 *
 * @param {Page}   page    Playwright page object
 * @param {Object} options Whether to save payment method
 */
export async function placeGoCardlessOrder(page, options) {
	await page.waitForTimeout(1500);
	const { saveMethod = false, isBlock = false } = options;
	if (isBlock) {
		return blockPlaceGoCardlessOrder(page, options);
	}
	// Wait for overlay to disappear
	await page
		.locator('.blockUI.blockOverlay')
		.last()
		.waitFor({ state: 'detached' });

	await expect(
		page.locator('ul.wc_payment_methods li.payment_method_gocardless')
	).toBeVisible();

	const haveExistingPaymentMethods = await page
		.locator('li.woocommerce-SavedPaymentMethods-token')
		.first()
		.isVisible();
	if (haveExistingPaymentMethods) {
		await page.locator('#wc-gocardless-payment-token-new').check();
	}

	if (saveMethod) {
		await page.locator('#wc-gocardless-new-payment-method').check();
	}

	// Place order
	await page.locator('#place_order').click();

	// Handle GoCardless Payment
	await handleGoCardlessPayment(page, options);

	// verify order received page
	await expect(
		page.getByRole('heading', { name: 'Order received' })
	).toBeVisible();
	const orderId = await page
		.locator('li.woocommerce-order-overview__order strong')
		.textContent();
	return orderId;
}

export async function blockPlaceOrder(page, saveMethod = false) {
	await page.waitForTimeout(1500);
	const haveExistingPaymentMethods = await page
		.locator('input[name="radio-control-wc-payment-method-saved-tokens"]')
		.first()
		.isVisible();
	if (haveExistingPaymentMethods) {
		await page
			.locator('#radio-control-wc-payment-method-options-gocardless')
			.check();
	}

	if (saveMethod) {
		await page
			.locator(
				'.wc-block-components-payment-methods__save-card-info input[type="checkbox"]'
			)
			.first()
			.check();
	}

	// Place order
	await expect(
		page.locator('button.wc-block-components-checkout-place-order-button')
	).toBeEnabled();
	await page
		.locator('button.wc-block-components-checkout-place-order-button')
		.click();
}

/**
 * Place order in block checkout.
 *
 * @param {Page}   page    Playwright page object
 * @param {Object} options Options
 */
export async function blockPlaceGoCardlessOrder(page, options) {
	const { saveMethod = false } = options;
	await blockPlaceOrder(page, saveMethod);

	// Handle GoCardless redirect
	await handleGoCardlessPayment(page, options);

	// verify order received page
	await expect(
		page.getByRole('heading', { name: 'Order received' })
	).toBeVisible();
	const orderId = await page
		.locator('li.woocommerce-order-overview__order strong')
		.textContent();
	return orderId;
}

/**
 * Enable or disable PayTo on the shared GoCardless settings screen.
 *
 * @param {Page}    page    Playwright page object
 * @param {boolean} enabled Whether PayTo should be enabled
 */
export async function enablePayToInSettings(page, enabled = true) {
	await page.goto(
		'/wp-admin/admin.php?page=wc-settings&tab=checkout&section=gocardless'
	);
	const checkbox = page.locator('#woocommerce_gocardless_payto_enabled');
	if (enabled) {
		await checkbox.check();
	} else {
		await checkbox.uncheck();
	}
	await page.locator('#woocommerce_gocardless_saved_bank_accounts').check();
	await saveSettings(page);
}

/**
 * Place an order using PayTo (AU / AUD); completes the GoCardless redirect with BECS test bank details.
 *
 * @param {Page}   page    Playwright page object
 * @param {Object} options Options (saveMethod, isBlock)
 * @return {Promise<string>} Order ID
 */
export async function placePayToOrder(page, options) {
	const { saveMethod = false, isBlock = false } = options;
	await page.waitForTimeout(1500);

	if (isBlock) {
		await expect(
			page.locator(
				'label[for="radio-control-wc-payment-method-options-gocardless_payto"]'
			)
		).toBeVisible();

		await page
			.locator('#radio-control-wc-payment-method-options-gocardless_payto')
			.check();

		const haveExistingPaymentMethods = await page
			.locator('input[name="radio-control-wc-payment-method-saved-tokens"]')
			.first()
			.isVisible();
		if (haveExistingPaymentMethods) {
			await page
				.locator('#radio-control-wc-payment-method-options-gocardless_payto')
				.check();
		}

		if (saveMethod) {
			await page
				.locator(
					'.wc-block-components-payment-methods__save-card-info input[type="checkbox"]'
				)
				.first()
				.check();
		}

		await page.waitForTimeout( 1000 );
		await expect(
			page.locator('button.wc-block-components-checkout-place-order-button')
		).toBeEnabled();
		await page
			.locator('button.wc-block-components-checkout-place-order-button')
			.click();

		await handleGoCardlessPayToPayment(page);

		await expect(
			page.getByRole('heading', { name: 'Order received' })
		).toBeVisible();
		const blockOrderId = await page
			.locator('li.woocommerce-order-overview__order strong')
			.textContent();
		return blockOrderId;
	}

	await page
		.locator('.blockUI.blockOverlay')
		.last()
		.waitFor({ state: 'detached' });

	await expect(
		page.locator('ul.wc_payment_methods li.payment_method_gocardless_payto')
	).toBeVisible();

	await page.locator('ul.wc_payment_methods label[for="payment_method_gocardless_payto"]').first().click();
	await page.locator('input#payment_method_gocardless_payto').check();

	const haveExistingPaymentMethodsClassic = await page
		.locator('li.woocommerce-SavedPaymentMethods-token')
		.first()
		.isVisible();
	const haveNewPaymentMethodRadio = await page
		.locator('input#wc-gocardless_payto-payment-token-new')
		.first()
		.isVisible();
	if (haveExistingPaymentMethodsClassic || haveNewPaymentMethodRadio) {
		await page.locator('#wc-gocardless_payto-payment-token-new').check();
	}

	if (saveMethod) {
		await page.locator('#wc-gocardless_payto-new-payment-method').check();
	}

	await page.waitForTimeout(500);
	await page.locator('#place_order').click();

	await handleGoCardlessPayToPayment(page);

	await expect(
		page.getByRole('heading', { name: 'Order received' })
	).toBeVisible();
	const orderId = await page
		.locator('li.woocommerce-order-overview__order strong')
		.textContent();
	return orderId;
}

/**
 * Wait for the redirect to the GoCardless hosted payment page to finish.
 *
 * Call this after placing an order, before any check on the GoCardless page
 * or any new navigation. Otherwise the checkout redirect can abort the next
 * page.goto() call, or a "not visible" check can pass before the page loads.
 *
 * @param {Page} page Playwright page object
 */
export async function waitForGoCardlessPage(page) {
	await page.waitForURL('https://pay-sandbox.gocardless.com/**');
	await page.waitForLoadState('networkidle');
	await page.getByTestId('loading-spinner').waitFor({ state: 'detached' });
}

/**
 * Handle GoCardless payment.
 *
 * @param {Page}   page    Playwright page object
 * @param {Object} options Options
 */
export async function handleGoCardlessPayment(page, options) {
	const { customerBilling = customer.billing, currency = 'USD' } = options;
	await page.waitForURL('https://pay-sandbox.gocardless.com/**');
	await page.waitForLoadState('networkidle');
	await page
		.getByTestId('loading-spinner')
		.waitFor({ state: 'detached' });
	await page.waitForTimeout(4000);

	if ( await page.getByText(/Payment summary/).isVisible() ) {
		await page.getByText(/Payment summary/).first().click();
	}

	if (await page.getByText(/Make a one-off|One-off payment/).isVisible()) {
		if (await page.locator('#given_name').isVisible()) {
			await page
				.locator('#given_name')
				.fill(customer.billing.firstname);
			await page
				.locator('#family_name')
				.fill(customer.billing.lastname);
			await expect(
				page.getByRole('button', { name: 'Continue' })
			).toBeVisible();
			await page
				.getByRole('button', { name: 'Continue' })
				.click({ force: true });
		}

		if ( await page.getByTestId('confirm-address-button').isVisible() ) {
			await page.getByTestId('confirm-address-button').click();
		}
		await page.waitForTimeout(2000);
		
		if ( await page.getByRole('button', { name: 'Change' }).isVisible() ) {
			await page.getByRole('button', { name: 'Change' }).click();
			await page.waitForTimeout(1000);
		}

		// Select bank. GoCardless has used both "..._SANDBOX_BANK" and "..._SANDBOX_PBB_BANK" as the test ID.
		const sandboxBank = page
			.locator(
				'[data-testid^="CONSENT_AUTHORISED_READ_REFUND_ACCOUNT_SANDBOX"]'
			)
			.first();
		if ( await sandboxBank.isVisible() ) {
			await sandboxBank.click();
		} else {
			// The bank picker opens from "Choose bank" (no bank selected yet) or "Change" (bank preselected).
			const bankPickerButton = page
				.getByRole('button', { name: /^(Choose bank|Change)$/ })
				.last();
			await bankPickerButton.waitFor();
			await bankPickerButton.click();
			await sandboxBank.click();
		}

		await page.getByRole('button', { name: 'Change' }).last().waitFor();

		// Fill bank details
		let filledBankDetails = false;
		if ( await page
			.getByTestId('branch_code').isVisible()
		) {
			await page
				.getByTestId('branch_code')
				.fill(gbBankDetails.bankCode);
			filledBankDetails = true;
		}
		if ( await page
			.getByTestId('account_number').isVisible()
		) {
			await page
				.getByTestId('account_number')
				.fill(gbBankDetails.accountNumber);
			filledBankDetails = true;
		}
		if (filledBankDetails) {
			await expect(
				page.getByRole('button', { name: 'Continue' })
			).toBeVisible();
			await page
				.getByRole('button', { name: 'Continue' })
				.click({ force: true });
		}

		// Final Confirmation
		if (
			await page
				.getByTestId('billing-request.bank-confirm.default-cta-button')
				.isVisible()
		) {
			await page
				.getByTestId('billing-request.bank-confirm.default-cta-button')
				.click();
		} else if (
			await page
				.getByTestId('billing-request.bank-confirm.direct-debit-cta-button')
				.isVisible()
		) {
			await page
				.getByTestId(
					'billing-request.bank-confirm.direct-debit-cta-button'
				)
				.click();
		}

		// Pay (Bank confirmation)
		await expect(
			page.getByTestId('bank-auth-link-button')
		).toBeVisible();

		await page.route('http://localhost/wc-api/WC_Gateway_GoCardless/?request=billing_request_flow**', async (route, request) => {
			await page.waitForTimeout(10000);
			await route.continue();
		});

		await page
			.getByTestId('bank-auth-link-button')
			.click({ force: true });
		return;
	}

	// Fill bank details
	if (currency === 'USD') {
		await page
			.locator('#account_holder_name')
			.fill(customerBilling.firstname + ' ' + customerBilling.lastname);
		await page.locator('#bank_code').fill(bankDetails.bankCode);
		await page
			.locator('#account_number')
			.fill(bankDetails.accountNumber);
		await page
			.locator('select[name="account_type"]')
			.selectOption(bankDetails.accountType);
	} else {
		await page
			.getByTestId('branch_code')
			.fill(gbBankDetails.bankCode);
		await page
			.getByTestId('account_number')
			.fill(gbBankDetails.accountNumber);
	}
	await expect(
		page.getByRole('button', { name: 'Continue' })
	).toBeVisible();
	await page
		.getByRole('button', { name: 'Continue' })
		.click({ force: true });

	// Final Confirmation
	await page
		.getByTestId('billing-request.bank-confirm.direct-debit-cta-button')
		.click();
	await page.waitForTimeout(2000);
}

/**
 * Handle GoCardless PayTo payment.
 *
 * @param {Page}   page    Playwright page object
 */
export async function handleGoCardlessPayToPayment(page) {
	await page.waitForURL('https://pay-sandbox.gocardless.com/**');
	await page.waitForLoadState('networkidle');
	await page
		.getByTestId('loading-spinner')
		.waitFor({ state: 'detached' });

	await expect( page.getByTestId('pay_id') ).toBeVisible();
	await page.getByTestId('pay_id').fill(paytoPayId);
	
	await expect(
		page.getByRole('button', { name: 'Continue' })
	).toBeVisible();
	await page
		.getByRole('button', { name: 'Continue' })
		.click({ force: true });

	await page.waitForTimeout(3000);
}

/**
 * Place order in block checkout.
 *
 * @param {Page}   page    Playwright page object
 * @param {Object} options Options
 * @param {string} scheme  Direct Debit Scheme
 */
export async function blockPlaceGoCardlessOrderSchemeWise(
	page,
	options,
	scheme = 'ACH',
	selfAuthorised = true
) {
	const { saveMethod = false } = options;
	await blockPlaceOrder(page, saveMethod);

	// Handle GoCardless redirect
	await handleGoCardlessPaymentSchemeWise(page, options, scheme, selfAuthorised);

	// verify order received page
	await expect(
		page.getByRole('heading', { name: 'Order received' })
	).toBeVisible();
	const orderId = await page
		.locator('li.woocommerce-order-overview__order strong')
		.textContent();
	return orderId;
}

/**
 * Handle GoCardless payment Scheme wise.
 *
 * @param {Page}   page    Playwright page object
 * @param {Object} options Options
 * @param {string} scheme  Direct Debit Scheme
 */
export async function handleGoCardlessPaymentSchemeWise(
	page,
	options,
	scheme = 'ach',
	selfAuthorised = true
) {
	const { customerBilling = customer.billing, currency = 'USD' } = options;
	await page.waitForTimeout(4000);
	await page.waitForLoadState('networkidle');
	await page
		.getByTestId('loading-spinner')
		.waitFor({ state: 'detached' });

	const isMakeOneOffPayment = await page.getByText(/Make a one-off payment/).isVisible();
	const isOneOffPayment = await page.getByText(/One-off payment/).isVisible();
	if ( isMakeOneOffPayment || isOneOffPayment ) {
		return handleGoCardlessPayment(page, options);
	}

	// Fill GoCardless payment details
	const data = bankData[scheme] || bankDetails;
	if (scheme === 'betalingsservice') {
		await page.locator('#danish_identity_number').fill(data.idNumber);
		await expect(
			page.getByRole('button', { name: 'Continue' })
		).toBeVisible();
		await page
			.getByRole('button', { name: 'Continue' })
			.click({ force: true });
	}

	// Fill bank details
	switch (scheme) {
		case 'ach':
			await page
				.locator('#account_holder_name')
				.fill(
					customerBilling.firstname + ' ' + customerBilling.lastname
				);
			await page.locator('#bank_code').fill(data.bankCode);
			await page
				.locator('#account_number')
				.fill(data.accountNumber);
			await page
				.locator('select[name="account_type"]')
				.selectOption(data.accountType);
			break;

		case 'bacs':
		case 'becs':
		case 'autogiro':
			if (scheme === 'bacs') {
				await page.waitForTimeout(3000);
				if ( await page.getByTestId('checkout-as-guest').isVisible() ) {
					await page
						.getByTestId('checkout-as-guest')
						.click({ force: true });
				}
			}
			await page.getByTestId('branch_code').fill(data.bankCode);
			await page
				.getByTestId('account_number')
				.fill(data.accountNumber);
			break;

		case 'becs_nz':
			await page.getByTestId('bank_code').fill(data.bankCode);
			await page.getByTestId('branch_code').fill(data.branchCode);
			await page
				.getByTestId('account_number')
				.fill(data.accountNumber);
			await page
				.getByTestId('account_number_suffix')
				.fill(data.accountNumberSuffix);
			break;

		case 'pad':
			await page.getByTestId('bank_code').fill(data.bankCode);
			await page.getByTestId('branch_code').fill(data.branchCode);
			await page
				.getByTestId('account_number')
				.fill(data.accountNumber);
			break;

		case 'betalingsservice':
		case 'sepa_core':
			await page.getByTestId('bank_code').fill(data.bankCode);
			await page
				.getByTestId('account_number')
				.fill(data.accountNumber);
			break;

		default:
			await page
				.getByTestId('branch_code')
				.fill(gbBankDetails.bankCode);
			await page
				.getByTestId('account_number')
				.fill(gbBankDetails.accountNumber);
			break;
	}

	await expect(
		page.getByRole('button', { name: 'Continue' })
	).toBeVisible();
	await page
		.getByRole('button', { name: 'Continue' })
		.click({ force: true });

	if (!selfAuthorised) {
		await page.getByTestId('self-payment-authorisation-check').uncheck();
	}

	// Final Confirmation
	await page
		.getByTestId('billing-request.bank-confirm.direct-debit-cta-button')
		.click();
	await page.waitForTimeout(2000);
}

/**
 * Run WP CLI command.
 *
 * @param {string} command
 */
export async function runWpCliCommand(command) {
	try {
		const { stdout, stderr } = await execAsync(
			`npm --silent run env run tests-cli -- ${command}`
		);
		if (stdout) {
			return stdout;
		}

		if (!stderr) {
			return true;
		}
		console.error(stderr);
		return false;
	} catch (error) {
		console.error(error);
		return false;
	}
}

/**
 * Connect with GoCardless.
 *
 * @param {Page} page Playwright page object
 */
export async function connectWithGoCardless(page) {
	await page.goto(
		'/wp-admin/admin.php?page=wc-settings&tab=checkout&section=gocardless'
	);

	const isAlreadyConnected = await page
		.locator('.gocardless-connected')
		.isVisible();
	if (isAlreadyConnected) {
		return;
	}
	// Connect with GoCardless
	await page
		.getByRole('link', {
			name: 'Not ready to accept live payments? Click here to connect using sandbox mode.',
		})
		.click();
	await page.locator('#email').fill(goCardlessConfig.email);
	await page.locator('#password').fill(goCardlessConfig.password);
	if (await page.locator('#terms_and_conditions').isVisible()) {
		await page.locator('#terms_and_conditions').check();
	}
	await page.getByRole('button', { name: 'Connect Account' }).click();
	await page.locator('.redirect-button').click();

	// Verify that the account is connected.
	await expect(
		page.locator('.notice.notice-success.is-dismissible').first()
	).toContainText('Connected to GoCardless successfully.');
	await expect(page.locator('.gocardless-connected')).toBeVisible();
}

/**
 * Disconnect from GoCardless.
 *
 * @param {Page} page Playwright page object
 */
export async function disconnectFromGoCardless(page) {
	// Connect with GoCardless
	await page
		.getByRole('link', {
			name: 'Disconnect from GoCardless',
		})
		.click();

	// Verify that the account is disconnected.
	await expect(
		page.locator('.notice.notice-success.is-dismissible').first()
	).toContainText('Disconnected from GoCardless successfully.');
}

/**
 * Go to Checkout page.
 *
 * @param {Page}    page    Playwright page object
 * @param {boolean} isBlock Whether to use block checkout
 */
export async function goToCheckout(page, isBlock = false) {
	const slug = isBlock ? 'checkout' : 'shortcode-checkout';
	await page.goto(slug, { waitUntil: 'networkidle' });
}

/**
 * Validate GoCardless payment successful.
 *
 * @param {Page}    page    Playwright page object
 * @param {string}  orderId Order ID
 * @param {boolean} isSub   Is Subscription.
 * @param {boolean} isPayTo Is PayTo.
 */
export async function validateGoCardlessPayment(page, orderId, isSub = false, isPayTo = false) {
	const nRetries = 10;
	for (let i = 0; i < nRetries; i++) {
		await page.goto(`/wp-admin/post.php?post=${orderId}&action=edit`);
		const orderStatus = await page
			.locator('#order_status')
			.evaluate((el) => el.value);
		const note = await page
			.locator(
				'#woocommerce-gocardless-webhook-events ul.order_notes li',
				{ hasText: 'payments confirmed' }
			)
			.first()
			.isVisible();
		if (isSub && note) {
			break;
		} else if (!isSub && orderStatus === 'wc-processing' && note) {
			break;
		} else {
			await page.waitForTimeout(10000); // wait for webhook to be processed
		}
	}
	await page.goto(`/wp-admin/post.php?post=${orderId}&action=edit`);
	await expect(
		await page.locator('#order_status').evaluate((el) => el.value)
	).toEqual('wc-processing');
	await expect(
		page
			.locator(
				'#woocommerce-gocardless-webhook-events ul.order_notes li',
				{ hasText: 'payments confirmed' }
			)
			.first()
	).toBeVisible();
	if ( isPayTo ) {
		await expect(
			page.locator( '.woocommerce-order-data__meta.order_number' )
		).toContainText( `Payment via ${paytoPaymentMethodTitle}`)
	}
}

/**
 * Clear email Logs
 *
 * @param {Page} page Playwright page object
 */
export async function clearEmailLogs(page) {
	await page.goto('/wp-admin/admin.php?page=email-log');
	await page.goto('/wp-admin/admin.php?page=email-log');
	const bulkAction = await page.locator('#bulk-action-selector-top');
	if (await bulkAction.isVisible()) {
		await page.locator('#cb-select-all-1').check();
		await bulkAction.selectOption('el-log-list-delete-all');
		await page.locator('#doaction').click();
		await expect(
			page.locator('#setting-error-deleted-email-logs p').first()
		).toContainText('email logs deleted');
	}
}

/**
 * Create Pre-Order Product.
 *
 * @param {Page}   page    Playwright page object
 * @param {Object} options Product options
 *
 * @return {number} Product ID
 */
export async function createPreOrderProduct(page, options = {}) {
	await page.goto('/wp-admin/post-new.php?post_type=product');
	const product = {
		regularPrice: '10',
		preOrderFee: '5',
		whenToCharge: 'upon_release',
		availabilityDate: getNextDay(),
		...options,
	};

	// Set product title.
	await page.locator('#title').fill('Pre-Order Product');
	await page.locator('#title').blur();
	await page.locator('#sample-permalink').waitFor();

	// Set product data.
	await page.locator('.wc-tabs > li > a', { hasText: 'General' }).click();
	await page.locator('#_regular_price').fill(product.regularPrice);

	// Enable Deposits.
	await page.locator('.wc-tabs > li > a', { hasText: 'Pre-orders' }).click();
	await page.locator('#_wc_pre_orders_enabled').check();
	await page
		.locator('#_wc_pre_orders_availability_datetime')
		.fill(product.availabilityDate);
	await page.locator('#_wc_pre_orders_availability_datetime').blur();
	await page.locator('#_wc_pre_orders_fee').fill(product.preOrderFee);
	await page
		.locator( `input[name="_wc_pre_orders_when_to_charge"][value="${ product.whenToCharge }"]` )
		.check();

	await page.locator('#publish').waitFor();
	await page.locator('#publish').click();
	await expect(
		page.getByText('Product published. View Product')
	).toBeVisible();
	const productId = await page.locator('#post_ID').inputValue();
	return productId;
}

/**
 * Get next day date.
 */
function getNextDay() {
	const date = new Date();
	date.setDate(date.getDate() + 1);
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	const hours = String(date.getHours()).padStart(2, '0');
	const minutes = String(date.getMinutes()).padStart(2, '0');
	return `${year}-${month}-${day} ${hours}:${minutes}`;
}

/**
 * Complete the Pre-Order.
 *
 * @param {Page}   page    Playwright page object
 * @param {string} orderId Order ID
 */
export async function completePreOrder(page, orderId) {
	await page.goto(`/wp-admin/admin.php?page=wc_pre_orders`);
	await page
		.locator(
			`#the-list .check-column input[name="order_id[]"][value="${orderId}"]`
		)
		.check();
	await page.locator('#bulk-action-selector-top').selectOption('complete');
	await page.locator('#doaction').click();
}

/**
 * Process refund.
 *
 * @param {Page}   page     Playwright page object.
 * @param {string} amount   refund amount.
 * @param {number} quantity Line item quantity to refund. Pass 0 to refund by amount only.
 */
export async function processRefund(page, amount, quantity = 1) {
	await page.locator('.refund-items').click();
	if (quantity > 0) {
		await page
			.locator('.refund_order_item_qty')
			.last()
			.fill(String(quantity));
	}
	if (await page.locator('#refund_amount').isEditable()) {
		await page.locator('#refund_amount').fill('');
	}
	await page.locator('.refund_line_total').fill('');
	await page.locator('.refund_line_total').fill(amount);
	await page.locator('.do-api-refund').click();
}

/**
 * Clears WooCommerce cart.
 *
 * @param {Object} page Playwright page object.
 */
export async function clearCart(page) {
	await page.goto('/cart');

	if (
		await page.locator('.wp-block-woocommerce-cart-items-block').isVisible()
	) {
		const removeBtns = await page.$$('.wc-block-cart-item__remove-link');

		for (const button of removeBtns) {
			await button.click();
			await page.waitForTimeout(1000);
		}
	}

	if (await page.locator('.woocommerce-cart-form').isVisible()) {
		const removeBtns = await page.$$('td.product-remove .remove');

		for (const button of removeBtns) {
			await button.click();
		}
	}
}

/**
 * Updates the access token using the E2E test REST endpoint.
 *
 * Requires the `gocardless-e2e/v1/update-access-token` endpoint to be available.
 *
 * @param {import('@playwright/test').Page} page - The Playwright page object.
 * @param {string} accessToken - The access token to update.
 * @throws {Error} If the request fails or the response indicates an error.
 */
export async function updateAccessToken( page, accessToken ) {
	const response = await page.request.post(
		'/wp-json/gocardless-e2e/v1/update-access-token',
		{
			data: {
				access_token: accessToken,
			},
			headers: {
				'Content-Type': 'application/json',
			},
		}
	);

	if ( ! response.ok() ) {
		const errorBody = await response.text();
		throw new Error(
			`Failed to update access token. HTTP ${ response.status() }: ${ errorBody }`
		);
	}

	const result = await response.json();

	if ( ! result.success ) {
		throw new Error(
			`Access token update failed: ${ result.error || 'Unknown error' }`
		);
	}
}

export async function isBillingRequestFulfilled( page, orderId ) {
	const response = await page.request.post(
		'/wp-json/gocardless-e2e/v1/billing-request-status',
		{
			data: {
				order_id: orderId,
			},
			headers: {
				'Content-Type': 'application/json',
			},
		}
	);

	if ( ! response.ok() ) {
		const errorBody = await response.text();
		throw new Error(
			`Failed to update access token. HTTP ${ response.status() }: ${ errorBody }`
		);
	}

	const result = await response.json();

	if ( ! result.success ) {
		throw new Error(
			`Access token update failed: ${ result.error || 'Unknown error' }`
		);
	}

	return result.status === 'fulfilling' || result.status === 'fulfilled';
}
