// app/layout.js
export const metadata = {
  title: "QA Automation Bot — Puppeteer + Next.js",
  description: "Browser automation and QA testing powered by Puppeteer",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, padding: 0, background: "#0f172a" }}>
        {children}
      </body>
    </html>
  );
}
