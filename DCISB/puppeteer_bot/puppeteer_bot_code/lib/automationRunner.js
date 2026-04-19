// lib/automationRunner.js
// ─────────────────────────────────────────────────────────────────────────────
// Pure Puppeteer automation logic.
// Separated from the route file for testability and clarity.
// ─────────────────────────────────────────────────────────────────────────────

import puppeteer from "puppeteer";

// ── Selectors (replace with your app's real selectors) ───────────────────────
const SELECTORS = {
  // Login page
  emailInput:    "#email",            // e.g. <input id="email" />
  passwordInput: "#password",         // e.g. <input id="password" />
  loginButton:   ".login-btn",        // e.g. <button class="login-btn">

  // Post-login dashboard — replace with real selectors
  usernameEl:    ".user-name",        // Element showing logged-in username
  userEmailEl:   ".user-email",       // Element showing user's email
  dashboardEl:   "#dashboard",        // Main dashboard wrapper
  navMenu:       "nav",               // Navigation bar
  pageTitle:     "h1",                // Page heading after login
};

// ── Tiny helper: sleep N milliseconds ────────────────────────────────────────
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

/**
 * runAutomation
 *
 * Launches a Puppeteer browser, performs a login flow, extracts dashboard
 * data, validates the result, and returns a structured report.
 *
 * @param {Object} opts
 * @param {string}   opts.targetUrl  - URL of the web app to test
 * @param {string}   opts.email      - Login email / username
 * @param {string}   opts.password   - Login password
 * @param {string[]} opts.logs       - Shared log array (mutated in place)
 *
 * @returns {Promise<{
 *   success: boolean,
 *   status: "PASS"|"FAIL",
 *   extractedData: object,
 *   logs: string[]
 * }>}
 */
export async function runAutomation({ targetUrl, email, password, logs }) {
  let browser = null;

  // ── Shared logger — writes to array AND stdout ────────────────────────────
  const log = (msg) => {
    const stamped = `[${new Date().toISOString()}] ${msg}`;
    logs.push(stamped);
    console.log(stamped);
  };

  // Validation accumulator
  const validationErrors = [];

  try {
    // ── 1. Launch browser ──────────────────────────────────────────────────
    log("[STEP 1] Launching Puppeteer browser...");

    browser = await puppeteer.launch({
      headless: false,                 // Set true for CI/server environments
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",     // Prevents crashes in Docker/Linux
        "--window-size=1440,900",
      ],
      defaultViewport: { width: 1440, height: 900 },
    });

    log("[STEP 1] ✅ Browser launched successfully.");

    const page = await browser.newPage();

    // Capture browser console output for debugging
    page.on("console", (msg) => log(`[BROWSER CONSOLE] ${msg.type()}: ${msg.text()}`));
    page.on("pageerror",  (err) => log(`[BROWSER ERROR] ${err.message}`));

    // ── 2. Navigate to target URL ──────────────────────────────────────────
    log(`[STEP 2] Navigating to: ${targetUrl}`);

    await page.goto(targetUrl, {
      waitUntil: "networkidle2",       // Wait until network is mostly idle
      timeout: 30_000,
    });

    log(`[STEP 2] ✅ Page loaded. Title: "${await page.title()}"`);

    // ── 3. Wait for login form ─────────────────────────────────────────────
    log("[STEP 3] Waiting for login form fields...");

    await page.waitForSelector(SELECTORS.emailInput, { timeout: 10_000 });
    await page.waitForSelector(SELECTORS.passwordInput, { timeout: 10_000 });
    await page.waitForSelector(SELECTORS.loginButton, { timeout: 10_000 });

    log("[STEP 3] ✅ Login form is present.");

    // ── 4. Type credentials (human-like with small delays) ─────────────────
    log("[STEP 4] Typing email...");
    await page.click(SELECTORS.emailInput);
    await sleep(300);
    await page.type(SELECTORS.emailInput, email, { delay: 80 }); // 80ms per char
    log(`[STEP 4] ✅ Email typed: ${email}`);

    await sleep(500);                  // Simulate human pause between fields

    log("[STEP 4] Typing password...");
    await page.click(SELECTORS.passwordInput);
    await sleep(300);
    await page.type(SELECTORS.passwordInput, password, { delay: 80 });
    log("[STEP 4] ✅ Password typed.");

    await sleep(400);

    // ── 5. Click login & wait for navigation ──────────────────────────────
    log("[STEP 5] Clicking login button...");

    await Promise.all([
      page.waitForNavigation({ waitUntil: "networkidle2", timeout: 30_000 }),
      page.click(SELECTORS.loginButton),
    ]);

    log(`[STEP 5] ✅ Navigation complete. New URL: ${page.url()}`);

    await sleep(1000);                 // Extra wait for JS-heavy dashboards

    // ── 6. Validate login success ──────────────────────────────────────────
    log("[STEP 6] Validating login success...");

    const currentUrl = page.url();
    const loginFailed =
      currentUrl.includes("login") ||
      currentUrl.includes("signin") ||
      currentUrl.includes("error");

    if (loginFailed) {
      validationErrors.push(`Login may have failed — still on auth page: ${currentUrl}`);
      log("[STEP 6] ⚠️  Login validation warning: URL suggests still on login page.");
    } else {
      log("[STEP 6] ✅ Login success — URL moved away from auth page.");
    }

    // ── 7. Wait for dashboard element ──────────────────────────────────────
    log("[STEP 7] Waiting for dashboard element...");

    let dashboardFound = false;
    try {
      await page.waitForSelector(SELECTORS.dashboardEl, { timeout: 10_000 });
      dashboardFound = true;
      log("[STEP 7] ✅ Dashboard element found.");
    } catch {
      validationErrors.push(`Dashboard element "${SELECTORS.dashboardEl}" not found within timeout.`);
      log(`[STEP 7] ❌ Dashboard element not found: ${SELECTORS.dashboardEl}`);
    }

    // ── 8. Extract data from dashboard ────────────────────────────────────
    log("[STEP 8] Extracting dashboard data...");

    const extractedData = await page.evaluate((sel) => {
      // Safe text extractor — returns null if element missing
      const getText = (selector) => {
        const el = document.querySelector(selector);
        return el ? (el.innerText || el.textContent || "").trim() : null;
      };

      // Collect all visible text from key elements
      const visibleHeadings = Array.from(document.querySelectorAll("h1, h2, h3"))
        .map((el) => el.innerText.trim())
        .filter(Boolean)
        .slice(0, 10);                 // Cap at 10

      const navLinks = Array.from(document.querySelectorAll("nav a"))
        .map((a) => ({ text: a.innerText.trim(), href: a.href }))
        .filter((l) => l.text)
        .slice(0, 20);

      return {
        pageTitle:    document.title,
        currentUrl:   window.location.href,
        username:     getText(sel.usernameEl),
        userEmail:    getText(sel.userEmailEl),
        pageHeading:  getText(sel.pageTitle),
        visibleHeadings,
        navLinks,
        bodyTextSnippet: document.body.innerText.slice(0, 500), // First 500 chars
        timestamp:    new Date().toISOString(),
      };
    }, SELECTORS);

    log(`[STEP 8] ✅ Data extracted. Page title: "${extractedData.pageTitle}"`);

    // ── 9. Validate required UI elements ──────────────────────────────────
    log("[STEP 9] Validating required UI elements...");

    const requiredElements = [
      { name: "Navigation menu",     selector: SELECTORS.navMenu },
      { name: "Page heading (h1)",   selector: SELECTORS.pageTitle },
    ];

    for (const { name, selector } of requiredElements) {
      const exists = await page.$(selector) !== null;
      if (exists) {
        log(`[STEP 9] ✅ Required element found: ${name} (${selector})`);
      } else {
        validationErrors.push(`Required UI element missing: ${name} (${selector})`);
        log(`[STEP 9] ❌ Missing required element: ${name} (${selector})`);
      }
    }

    // ── 10. Take a screenshot (optional debugging artifact) ────────────────
    log("[STEP 10] Taking screenshot...");
    const screenshotBuffer = await page.screenshot({ encoding: "base64", fullPage: false });
    log("[STEP 10] ✅ Screenshot captured (base64, not included in response for size).");

    // ── 11. Determine PASS / FAIL ──────────────────────────────────────────
    const passed = validationErrors.length === 0;
    const status = passed ? "PASS" : "FAIL";

    log(`[RESULT] Status: ${status}`);
    if (!passed) {
      validationErrors.forEach((e) => log(`[VALIDATION ERROR] ${e}`));
    }

    return {
      success: passed,
      status,
      extractedData: {
        ...extractedData,
        dashboardFound,
        validationErrors,
      },
      logs,
    };
  } catch (error) {
    // ── Catch any unexpected Puppeteer/runtime error ───────────────────────
    const errMsg = `[ERROR] Automation failed with exception: ${error.message}`;
    log(errMsg);
    console.error(errMsg, error);

    return {
      success: false,
      status: "FAIL",
      extractedData: {
        validationErrors: [error.message],
      },
      logs,
    };
  } finally {
    // ── Always close browser to free memory ───────────────────────────────
    if (browser) {
      log("[CLEANUP] Closing browser...");
      await browser.close();
      log("[CLEANUP] ✅ Browser closed.");
    }
  }
}
