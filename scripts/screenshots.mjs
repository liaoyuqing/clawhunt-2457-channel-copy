import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const BASE = process.env.SHOT_BASE_URL ?? 'http://localhost:5273';
const ROOT = process.cwd();
const OUT = path.join(ROOT, 'artifacts');
const CHECKS = path.join(ROOT, 'docs', 'checks');
const VIEWPORT = { width: 1440, height: 980 };

const log = [];

function record(name, value) {
  const line = name + ' = ' + value;
  log.push(line);
  console.log(line);
}

function rel(file) {
  return path.relative(ROOT, file).split(path.sep).join('/');
}

async function shot(page, name) {
  const file = path.join(OUT, name);
  await page.screenshot({ path: file, fullPage: true });
  record('screenshot ' + name, rel(file));
}

/** 展开 TDesign 的 Select：点里面那个 readonly input。 */
async function pickOption(page, testId, optionText) {
  await page.getByTestId(testId).locator('input').click();
  await page.getByText(optionText, { exact: true }).click();
}

async function fillForm(page) {
  await pickOption(page, 'activity-select', '十一月会员资源对接会（演示）（2026-11-18）');
  await page.getByTestId('point-0').locator('input').fill('会员企业现场对接');
  for (const key of ['wechat_group', 'xiaohongshu', 'sms']) {
    await page.getByTestId('channel-' + key).click();
  }
}

async function waitSummary(page, pattern, timeout = 25000) {
  await page.waitForFunction(
    (re) => {
      const el = document.querySelector('[data-testid="summary"]');
      return el ? new RegExp(re).test(el.textContent ?? '') : false;
    },
    pattern,
    { timeout },
  );
}

async function main() {
  await mkdir(OUT, { recursive: true });
  await mkdir(CHECKS, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 2,
    locale: 'zh-CN',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();

  // ---- 状态 1：输入 ----
  await page.goto(BASE + '/workbench/ops/channel-copy', { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="draft-banner"]');
  record('banner text', JSON.stringify(await page.getByTestId('draft-banner').innerText()));
  record('banner css position', await page.getByTestId('draft-banner').evaluate((el) => getComputedStyle(el).position));
  record('empty state visible', String(await page.getByTestId('empty-state').isVisible()));
  await shot(page, '01-input.png');

  await fillForm(page);
  record('generate button disabled after fill', String(await page.getByTestId('generate').isDisabled()));

  // ---- 状态 2：生成中 ----
  await page.getByTestId('generate').click();
  await page.waitForSelector('[data-testid="cards"]');
  // 等到「已经有渠道完成、同时还有渠道在生成」，才能看出各渠道进度互相独立
  await page.waitForFunction(
    () => {
      const pending = document.querySelectorAll('.cc-card--pending').length;
      const total = document.querySelectorAll('[data-testid="cards"] > section').length;
      return pending > 0 && pending < total;
    },
    undefined,
    { timeout: 25000 },
  );
  record('pending cards during generation', String(await page.locator('.cc-card--pending').count()));
  record('finished cards during generation', String(await page.locator('.cc-card:not(.cc-card--pending)').count()));
  record('progress text during generation', JSON.stringify((await page.getByTestId('summary').innerText()).replace(/\s+/g, ' ').trim()));
  await shot(page, '02-generating.png');

  // ---- 状态 3：结果 ----
  await waitSummary(page, '完成 4');
  await page.waitForTimeout(400);
  record('result cards', String(await page.locator('[data-testid="cards"] > section').count()));
  record('limit-over nodes (AC2)', String(await page.locator('.cc-card .limit-over').count()));
  record('copy buttons disabled while pending_review', String(await page.locator('[data-testid^="copy-"]:disabled').count()));
  await shot(page, '03-result.png');

  // ---- 顶部提示滚动后仍可见 ----
  await page.evaluate(() => window.scrollTo(0, 500));
  await page.waitForTimeout(250);
  const box = await page.getByTestId('draft-banner').boundingBox();
  record('banner y after scrolling 500px', String(Math.round(box.y)));
  record('banner visible after scrolling 500px', String(await page.getByTestId('draft-banner').isVisible()));
  await shot(page, '05-banner-after-scroll.png');

  // ---- 去复核 → 已生效 → 复制可用 ----
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByTestId('review-wechat_group').click();
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-testid="status-wechat_group"]');
    return el ? el.textContent?.trim() === '已生效' : false;
  });
  record('copy button disabled after review (wechat_group)', String(await page.getByTestId('copy-wechat_group').isDisabled()));
  await page.getByTestId('copy-wechat_group').click();
  await page.waitForTimeout(200);
  record('copy button text after click', JSON.stringify((await page.getByTestId('copy-wechat_group').innerText()).trim()));
  await shot(page, '06-effective-copy.png');

  // ---- AC4：勾选站内通知但未选通知类型 ----
  const page3 = await context.newPage();
  await page3.goto(BASE + '/workbench/ops/channel-copy', { waitUntil: 'networkidle' });
  await page3.waitForSelector('[data-testid="draft-banner"]');
  await page3.getByTestId('point-0').locator('input').fill('会员企业现场对接');
  await pickOption(page3, 'activity-select', '十一月会员资源对接会（演示）（2026-11-18）');
  await page3.getByTestId('channel-notify').click();
  await page3.waitForSelector('[data-testid="notify-hint"]');
  record('AC4 generate disabled with notify but no type', String(await page3.getByTestId('generate').isDisabled()));
  record('AC4 block reason', JSON.stringify((await page3.getByTestId('block-reason').innerText()).trim()));
  record('AC4 notify hint', JSON.stringify((await page3.getByTestId('notify-hint').innerText()).trim()));
  await shot(page3, '07-notify-blocked.png');
  await pickOption(page3, 'notify-type', '每周活动摘要');
  await page3.waitForTimeout(300);
  record('AC4 generate disabled after picking notify type', String(await page3.getByTestId('generate').isDisabled()));
  await shot(page3, '08-notify-selected.png');
  await page3.close();

  // ---- 状态 4：部分失败 ----
  const page2 = await context.newPage();
  await page2.goto(BASE + '/workbench/ops/channel-copy?scenario=partial', { waitUntil: 'networkidle' });
  await page2.waitForSelector('[data-testid="draft-banner"]');
  await fillForm(page2);
  await page2.getByTestId('generate').click();
  await page2.waitForSelector('[data-testid="reason-xiaohongshu"]', { timeout: 25000 });
  await waitSummary(page2, '失败 1');
  await page2.waitForTimeout(400);
  record('partial: failed cards', String(await page2.locator('.cc-card--failed').count()));
  record('partial: failed reason text', JSON.stringify((await page2.getByTestId('reason-xiaohongshu').innerText()).trim()));
  record('partial: channels with body preview', String(await page2.locator('[data-testid^="body-"]').count()));
  await shot(page2, '04-partial-failure.png');

  await browser.close();
  await writeFile(path.join(CHECKS, 'ui-checks.log'), log.join('\n') + '\n', 'utf8');
  console.log('wrote ' + rel(path.join(CHECKS, 'ui-checks.log')));
}

main().catch((error) => {
  console.error('screenshot failed:', error);
  process.exitCode = 1;
});
