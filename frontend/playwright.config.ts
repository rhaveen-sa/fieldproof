import os from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

function resolvePreviewHost(): string {
  if (process.env.MOBILE_TEST_HOST) {
    return process.env.MOBILE_TEST_HOST;
  }
  const nets = os.networkInterfaces();
  const preferredNames = ["en0", "eth0", "ens3", "wlan0"];
  for (const name of preferredNames) {
    const entries = nets[name] ?? [];
    const match = entries.find((entry) => entry.family === "IPv4" && !entry.internal);
    if (match) return match.address;
  }
  for (const entries of Object.values(nets)) {
    const match = (entries ?? []).find((entry) => entry.family === "IPv4" && !entry.internal);
    if (match) return match.address;
  }
  return "127.0.0.1";
}

const PREVIEW_HOST = resolvePreviewHost();
const PREVIEW_PORT = Number(process.env.MOBILE_TEST_PORT || 4173);
const BASE_PATH = "/fieldproof-ai";
const BASE_URL = `http://${PREVIEW_HOST}:${PREVIEW_PORT}${BASE_PATH}/`;

const iphone15 = devices["iPhone 15"];
const pixel7 = devices["Pixel 7"];
const desktopChrome = devices["Desktop Chrome"];

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 45_000,
  expect: {
    timeout: 15_000,
  },
  outputDir: process.env.PLAYWRIGHT_OUTPUT_DIR || path.join(os.tmpdir(), "fieldproof-playwright-results"),
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    trace: "off",
  },
  projects: [
    {
      name: "iphone-15-webkit",
      use: {
        ...iphone15,
        browserName: "webkit",
      },
    },
    {
      name: "mobile-chromium",
      use: {
        ...iphone15,
        browserName: "chromium",
      },
    },
    {
      name: "android-pixel-7",
      use: {
        ...pixel7,
        browserName: "chromium",
      },
    },
    {
      name: "desktop-chromium",
      use: {
        ...desktopChrome,
      },
    },
  ],
  webServer: {
    command: `npx vite build --base=${BASE_PATH}/ && npx vite preview --host 0.0.0.0 --port ${PREVIEW_PORT} --strictPort --base=${BASE_PATH}/`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
