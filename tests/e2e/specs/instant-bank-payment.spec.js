/* eslint-disable jest/no-done-callback */
/* eslint-disable jest/expect-expect */
/**
 * External dependencies
 */
const { test, expect } = require('@playwright/test');

/**
 * Internal dependencies
 */
const {
	addToCart,
	connectWithGoCardless,
	goToCheckout,
	fillBillingDetails,
	placeGoCardlessOrder,
	validateGoCardlessPayment,
	runWpCliCommand,
	blockPlaceOrder,
	saveSettings,
	clearCart,
	isBillingRequestFulfilled,
	waitForGoCardlessPage,
} = require('../utils');
const { products, customer } = require('../config');

test.describe('Pay by Bank (formerly IBP) Tests', () => {
	// Set customer as logged-in user.
	let adminPage;
	test.use({ storageState: process.env.CUSTOMERSTATE });
	const supportedCountry = {
		country: 'GB',
		countryName: 'United Kingdom',
		city: 'London',
		postcode: 'WC2N 5DU',
	};

	test.beforeAll(async ({ browser }) => {
		adminPage = await browser.newPage({
			storageState: process.env.ADMINSTATE,
		});

		await connectWithGoCardless(adminPage);

		await adminPage.goto(
			'/wp-admin/admin.php?page=wc-settings&tab=checkout&section=gocardless'
		);
		await adminPage
			.locator('#woocommerce_gocardless_instant_bank_pay')
			.check();
		await saveSettings(adminPage);
	});

	test('Pay by Bank should be used for supported currencies and countries - @foundational', async ({
		page,
	}) => {
		// USD & US
		await runWpCliCommand('wp option update woocommerce_currency "USD"');
		await clearCart(page);
		await addToCart(page, products.simple);
		await goToCheckout(page, true);
		await fillBillingDetails(page, customer.billing, true);
		await blockPlaceOrder(page);
		await waitForGoCardlessPage(page);
		// Make sure Pay by Bank is not available for USA.
		await expect(
			page.getByText(/Make a one-off|One-off payment/).first()
		).not.toBeVisible();

		// GBP & GB
		await runWpCliCommand('wp option update woocommerce_currency "GBP"');
		await goToCheckout(page, true);
		await fillBillingDetails(
			page,
			{ ...customer.billing, ...supportedCountry },
			true
		);
		await page.waitForTimeout(3000);
		await blockPlaceOrder(page);

		// Make sure Pay by Bank is available.
		await expect(
			page.getByText(/Make a one-off|One-off payment/).first()
		).toBeVisible();

		// EUR & DE
		await runWpCliCommand('wp option update woocommerce_currency "EUR"');
		await goToCheckout(page, true);
		await fillBillingDetails(
			page,
			{
				...customer.billing,
				country: 'DE',
				countryName: 'Germany',
				stateName: 'Berlin',
				city: 'Berlin',
				postcode: '10176',
				state: 'DE-BE',
			},
			true
		);

		await page.waitForTimeout(3000);
		await blockPlaceOrder(page);

		// Make sure Pay by Bank is available.
		await expect(
			page.getByText(/Make a one-off|One-off payment/).first()
		).toBeVisible();
	});

	test('Merchant should be able to enable/disable Pay by Bank - @foundational', async ({
		page,
	}) => {
		// Disable Pay by Bank.
		await adminPage.goto(
			'/wp-admin/admin.php?page=wc-settings&tab=checkout&section=gocardless'
		);
		await adminPage
			.locator('#woocommerce_gocardless_instant_bank_pay')
			.uncheck();
		await saveSettings(adminPage);

		await runWpCliCommand('wp option update woocommerce_currency "GBP"');
		await clearCart(page);
		await addToCart(page, products.simple);
		await goToCheckout(page, true);
		await fillBillingDetails(
			page,
			{ ...customer.billing, ...supportedCountry },
			true
		);
		await blockPlaceOrder(page);
		await waitForGoCardlessPage(page);

		// Make sure Pay by Bank is not available.
		await expect(
			page.getByText(/Make a one-off|One-off payment/).first()
		).not.toBeVisible();

		// Enable Pay by Bank.
		await adminPage.goto(
			'/wp-admin/admin.php?page=wc-settings&tab=checkout&section=gocardless'
		);
		await adminPage
			.locator('#woocommerce_gocardless_instant_bank_pay')
			.check();
		await saveSettings(adminPage);

		await clearCart(page);
		await addToCart(page, products.simple);
		await goToCheckout(page, true);
		await fillBillingDetails(
			page,
			{ ...customer.billing, ...supportedCountry },
			true
		);
		await blockPlaceOrder(page);

		// Make sure Pay by Bank is available.
		await expect(
			page.getByText(/Make a one-off|One-off payment/).first()
		).toBeVisible();
	});

	const checkouts = [true, false];

	checkouts.forEach((isBlock) => {
		const blockText = isBlock ? '[Block Checkout]' : '[Checkout]';

		test(`${blockText} Customer should be able to place order using Pay by Bank - @foundational`, async ({
			page,
		}) => {
			// GBP & GB
			await runWpCliCommand(
				'wp option update woocommerce_currency "GBP"'
			);
			await clearCart(page);
			await addToCart(page, products.simple);
			await goToCheckout(page, isBlock);
			await fillBillingDetails(
				page,
				{ ...customer.billing, ...supportedCountry },
				isBlock
			);

			const orderId = await placeGoCardlessOrder(page, {
				saveMethod: false,
				isBlock,
			});
			await validateGoCardlessPayment(adminPage, orderId);
		});

		// Covers critical flow: Add new payment method.
		test(`${blockText} Customer can save payment details for future checkout. - @foundational`, async ({
			page,
		}) => {
			// Remove saved payment methods.
			await page.goto('/my-account/payment-methods/');
			const savedMethods = await page.locator('tr.payment-method', {
				hasText: 'Barclays bank plc ending in 11',
			});
			const count = await savedMethods.count();

			for (let i = 0; i < count; i++) {
				await savedMethods.nth(0).locator('a.delete').click();
				await page.waitForTimeout(1000);
			}

			// GBP & GB
			await runWpCliCommand(
				'wp option update woocommerce_currency "GBP"'
			);
			await clearCart(page);
			await addToCart(page, products.simple);
			await goToCheckout(page, isBlock);
			await fillBillingDetails(
				page,
				{
					...customer.billing,
					...supportedCountry,
				},
				isBlock
			);

			const orderId = await placeGoCardlessOrder(page, {
				saveMethod: true,
				isBlock,
			});

			// Wait for 5 seconds, to allow the billing request to be fulfilled.

			let retryCount = 0;
			const maxRetries = 10;
			while (
				!(await isBillingRequestFulfilled(page, orderId)) &&
				retryCount < maxRetries
			) {
				retryCount++;
				await page.waitForTimeout(2000);
			}
			await page.goto(`?billing_request_fulfilled_order_id=${orderId}`, {
				waitUntil: 'networkidle',
			});
			await validateGoCardlessPayment(adminPage, orderId);

			// Verify that the saved payment method is available.
			const nRetries = 5;
			for (let i = 0; i < nRetries; i++) {
				await page.goto('/my-account/payment-methods/');
				if (
					await page
						.locator('td.woocommerce-PaymentMethod', {
							hasText: 'Barclays bank plc ending in 11',
						})
						.last()
						.isVisible()
				) {
					break;
				} else {
					await page.waitForTimeout(2000); // wait for webhook to be processed
				}
			}

			await page.goto('/my-account/payment-methods/');
			await expect(
				page
					.locator('td.woocommerce-PaymentMethod', {
						hasText: 'Barclays bank plc ending in 11',
					})
					.last()
			).toBeVisible();
		});
	});

	test.skip('Customer can sign up to subscription using Pay by Bank and renewal using GoCardless DD - @foundational', async ({
		page,
	}) => {
		await addToCart(page, products.subscription);
		await goToCheckout(page, true);
		await fillBillingDetails(
			page,
			{ ...customer.billing, ...supportedCountry },
			true
		);

		const orderId = await placeGoCardlessOrder(page, {
			saveMethod: false,
			isBlock: true,
		});

		// Wait for 10 seconds, to allow the billing request to be fulfilled.
		await page.waitForTimeout(15000);
		await page.goto(`?billing_request_fulfilled_order_id=${orderId}`, {
			waitUntil: 'networkidle',
		});

		// Verify that mandate saved.
		const nRetries = 5;
		for (let i = 0; i < nRetries; i++) {
			const metaData = await runWpCliCommand(
				`wp wc shop_order get ${orderId} --user=admin --field=meta_data`
			);
			console.log(metaData);
			if (metaData?.includes('_gocardless_mandate_id')) {
				break;
			} else {
				await page.waitForTimeout(10000); // wait for webhook to be processed
			}
		}

		await validateGoCardlessPayment(adminPage, orderId);
		await adminPage
			.locator('.woocommerce_subscriptions_related_orders tr td a')
			.first()
			.click();
		await expect(
			await adminPage.locator('#order_status').evaluate((el) => el.value)
		).toEqual('wc-active');

		await adminPage
			.locator("select[name='wc_order_action']")
			.selectOption('wcs_process_renewal');
		await adminPage.on('dialog', (dialog) => dialog.accept());
		await adminPage.locator('#actions button.wc-reload').click();
		await expect(
			adminPage
				.locator(
					'.woocommerce_subscriptions_related_orders tr td mark.order-status'
				)
				.first()
		).toContainText('Processing');
	});
});
