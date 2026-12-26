import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';

// 优先使用本机已安装的 Chrome / Edge（绕过企业代理下载证书问题）；
// 也可用 PW_CHANNEL=chromium 强制使用 npx playwright install chromium 下载的版本。
function pickChannel(): 'chrome' | 'msedge' | undefined {
  if (process.env.PW_CHANNEL) return process.env.PW_CHANNEL as 'chrome' | 'msedge' | undefined;
  const chrome = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'].some((p) => existsSync(p));
  if (chrome) return 'chrome';
  const edge = ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].some((p) => existsSync(p));
  if (edge) return 'msedge';
  return undefined;
}

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    browserName: 'chromium',
    channel: process.env.PW_EXECUTABLE_PATH ? undefined : pickChannel(),
    launchOptions: { executablePath: process.env.PW_EXECUTABLE_PATH },
    headless: true,
    viewport: { width: 1366, height: 768 },
    trace: 'retain-on-failure',
    locale: 'zh-CN',
  },
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    // 每次都重新构建并启动，避免拿到旧的 dist
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
