"use client";

// app/page.js
// ─────────────────────────────────────────────────────────────────────────────
// QA Automation Dashboard — triggers /api/automation and shows results live
// ─────────────────────────────────────────────────────────────────────────────

import { useState } from "react";

export default function AutomationDashboard() {
  const [url, setUrl]           = useState("https://example.com");
  const [email, setEmail]       = useState("user@example.com");
  const [password, setPassword] = useState("password123");
  const [loading, setLoading]   = useState(false);
  const [result, setResult]     = useState(null);
  const [error, setError]       = useState(null);

  const runTest = async () => {
    setLoading(true);
    setResult(null);
    setError(null);

    try {
      const res = await fetch("/api/automation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, email, password }),
      });

      const data = await res.json();
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const statusColor = result?.status === "PASS" ? "#22c55e" : "#ef4444";

  return (
    <main style={styles.main}>
      <h1 style={styles.title}>🤖 QA Automation Bot</h1>
      <p style={styles.subtitle}>Powered by Puppeteer + Next.js App Router</p>

      {/* ── Input Form ── */}
      <section style={styles.card}>
        <h2 style={styles.cardTitle}>Test Configuration</h2>

        <label style={styles.label}>Target URL</label>
        <input
          style={styles.input}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://your-app.com"
        />

        <label style={styles.label}>Email</label>
        <input
          style={styles.input}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="user@example.com"
        />

        <label style={styles.label}>Password</label>
        <input
          style={{ ...styles.input, fontFamily: "monospace" }}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
        />

        <button
          style={{ ...styles.button, opacity: loading ? 0.6 : 1 }}
          onClick={runTest}
          disabled={loading}
        >
          {loading ? "⏳ Running Automation..." : "▶ Run Automation Test"}
        </button>
      </section>

      {/* ── Loading State ── */}
      {loading && (
        <section style={styles.card}>
          <p style={{ color: "#94a3b8", fontFamily: "monospace" }}>
            🔄 Launching browser... this may take 10–30 seconds.
          </p>
        </section>
      )}

      {/* ── Error ── */}
      {error && (
        <section style={{ ...styles.card, borderColor: "#ef4444" }}>
          <h2 style={{ color: "#ef4444" }}>❌ Request Error</h2>
          <pre style={styles.code}>{error}</pre>
        </section>
      )}

      {/* ── Result ── */}
      {result && (
        <>
          {/* Status badge */}
          <section style={{ ...styles.card, borderColor: statusColor }}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <span style={{ fontSize: "2rem" }}>
                {result.status === "PASS" ? "✅" : "❌"}
              </span>
              <div>
                <h2 style={{ margin: 0, color: statusColor, fontSize: "1.5rem" }}>
                  {result.status}
                </h2>
                <p style={{ margin: 0, color: "#94a3b8" }}>
                  success: {String(result.success)}
                </p>
              </div>
            </div>
          </section>

          {/* Extracted Data */}
          <section style={styles.card}>
            <h2 style={styles.cardTitle}>📦 Extracted Data</h2>
            <pre style={styles.code}>
              {JSON.stringify(result.extractedData, null, 2)}
            </pre>
          </section>

          {/* Logs */}
          <section style={styles.card}>
            <h2 style={styles.cardTitle}>📋 Automation Logs</h2>
            <div style={styles.logBox}>
              {result.logs?.map((line, i) => (
                <div
                  key={i}
                  style={{
                    ...styles.logLine,
                    color: line.includes("❌") || line.includes("ERROR") || line.includes("FAIL")
                      ? "#f87171"
                      : line.includes("✅") || line.includes("PASS")
                      ? "#4ade80"
                      : "#cbd5e1",
                  }}
                >
                  {line}
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </main>
  );
}

// ── Inline styles ────────────────────────────────────────────────────────────
const styles = {
  main: {
    minHeight: "100vh",
    background: "#0f172a",
    color: "#f1f5f9",
    fontFamily: "'Segoe UI', sans-serif",
    padding: "2rem",
    maxWidth: "860px",
    margin: "0 auto",
  },
  title: {
    fontSize: "2rem",
    fontWeight: 700,
    marginBottom: "0.25rem",
  },
  subtitle: {
    color: "#94a3b8",
    marginBottom: "2rem",
  },
  card: {
    background: "#1e293b",
    border: "1px solid #334155",
    borderRadius: "12px",
    padding: "1.5rem",
    marginBottom: "1.5rem",
  },
  cardTitle: {
    fontSize: "1rem",
    fontWeight: 600,
    color: "#94a3b8",
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    marginBottom: "1rem",
  },
  label: {
    display: "block",
    fontSize: "0.85rem",
    color: "#94a3b8",
    marginBottom: "0.35rem",
    marginTop: "0.75rem",
  },
  input: {
    width: "100%",
    background: "#0f172a",
    border: "1px solid #334155",
    borderRadius: "8px",
    padding: "0.6rem 0.9rem",
    color: "#f1f5f9",
    fontSize: "0.95rem",
    boxSizing: "border-box",
    outline: "none",
  },
  button: {
    marginTop: "1.25rem",
    background: "#6366f1",
    color: "#fff",
    border: "none",
    borderRadius: "8px",
    padding: "0.75rem 1.5rem",
    fontSize: "1rem",
    fontWeight: 600,
    cursor: "pointer",
    width: "100%",
  },
  code: {
    background: "#0f172a",
    borderRadius: "8px",
    padding: "1rem",
    fontSize: "0.8rem",
    color: "#7dd3fc",
    overflowX: "auto",
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
    maxHeight: "400px",
    overflowY: "auto",
  },
  logBox: {
    background: "#0f172a",
    borderRadius: "8px",
    padding: "1rem",
    maxHeight: "350px",
    overflowY: "auto",
    fontFamily: "monospace",
  },
  logLine: {
    fontSize: "0.78rem",
    lineHeight: "1.7",
    borderBottom: "1px solid #1e293b",
    paddingBottom: "2px",
  },
};
