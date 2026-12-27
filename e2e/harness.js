// e2e/harness.js — a Vite dev server with the local auth bypass (demo data seeded) and a browser.
// Each test gets a fresh browser context, so it starts from the same demo account.
import { createServer } from 'vite';
import { chromium } from 'playwright';

export async function startHarness() {
  process.env.VITE_DEV_AUTH_BYPASS = 'true';
  const server = await createServer({ logLevel: 'error', server: { port: 0, host: 'localhost' } });
  await server.listen();
  const { port } = server.httpServer.address();
  const browser = await chromium.launch();
  return {
    base: `http://localhost:${port}`,
    browser,
    async close() {
      await browser.close();
      await server.close();
    },
  };
}
