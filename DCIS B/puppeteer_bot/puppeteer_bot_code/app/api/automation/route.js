// app/api/automation/route.js
// ✅ IMPORTANT: Force Node.js runtime — Puppeteer is NOT compatible with Edge runtime
export const runtime = "nodejs";

import { runAutomation } from "@/lib/automationRunner";

/**
 * POST /api/automation
 *
 * Accepts optional JSON body:
 * {
 *   url?: string,        // Target URL to automate (overrides .env default)
 *   email?: string,      // Login email
 *   password?: string    // Login password
 * }
 *
 * Returns:
 * {
 *   success: boolean,
 *   status: "PASS" | "FAIL",
 *   extractedData: object,
 *   logs: string[]
 * }
 */
export async function POST(request) {
  const logs = [];

  try {
    // ── Parse request body (all fields are optional) ──────────────────────────
    let body = {};
    try {
      body = await request.json();
    } catch {
      // Body may be empty — that's fine, we fall back to env vars
      logs.push("[INFO] No JSON body provided — using environment defaults.");
    }

    const targetUrl = body.url || process.env.TARGET_URL || "https://example.com";
    const email = body.email || process.env.LOGIN_EMAIL || "user@example.com";
    const password = body.password || process.env.LOGIN_PASSWORD || "password123";

    logs.push(`[INFO] Starting automation for: ${targetUrl}`);
    console.log(`[Automation API] POST /api/automation — target: ${targetUrl}`);

    // ── Run the Puppeteer automation ──────────────────────────────────────────
    const result = await runAutomation({ targetUrl, email, password, logs });

    // ── Return structured JSON response ──────────────────────────────────────
    return Response.json(
      {
        success: result.success,
        status: result.status,       // "PASS" | "FAIL"
        extractedData: result.extractedData,
        logs: result.logs,
      },
      { status: result.success ? 200 : 500 }
    );
  } catch (error) {
    // Top-level catch — something failed before/after automation
    const errMsg = `[FATAL] Unhandled error in API route: ${error.message}`;
    console.error(errMsg, error);
    logs.push(errMsg);

    return Response.json(
      {
        success: false,
        status: "FAIL",
        extractedData: {},
        logs,
        error: error.message,
      },
      { status: 500 }
    );
  }
}

// ── GET — health check ────────────────────────────────────────────────────────
export async function GET() {
  return Response.json({
    status: "ok",
    message: "Automation API is running. Send POST to trigger a test.",
    usage: {
      method: "POST",
      body: {
        url: "https://your-app.com (optional)",
        email: "user@example.com (optional)",
        password: "secret (optional)",
      },
    },
  });
}
