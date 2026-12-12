import {test, expect, type Page} from '@playwright/test';
const firstId = 'team-json-CCDV-F-F1-Q013';
const multiId = 'preporato-ccao-f-001';
const key = 'claude-study-team-v1';
async function start(page: Page, mode: 'practice' | 'exam', ids = [firstId]) {
  await page.goto('/');
  await expect(page.getByRole('heading', {name:'Học vững hôm nay.'})).toBeVisible();
  await page.evaluate(({mode, ids, key}) => {
    const state = JSON.parse(localStorage.getItem(key)!);
    state.cert = ids[0].includes('ccao') ? 'CCAO-F' : 'CCDV-F';
    state.session = {id:'help-test', mode, cert:state.cert, ids, cursor:0, answers:{}, checked:{}, flagged:[], startedAt:Date.now(), expiresAt:mode === 'exam' ? Date.now() + 1800000 : null, assisted:false};
    localStorage.setItem(key, JSON.stringify(state));
  }, {mode, ids, key});
  await page.reload();
  await page.getByRole('button', {name:'Tiếp tục bài',exact:true}).click();
}
function translationFor(text: string) {
  return text.includes('tool-use exchange') ? 'Giữ lượt assistant chứa yêu cầu gọi tool, rồi gửi kết quả khớp ID.' : text.includes("Append the assistant") ? 'Giữ đầy đủ nội dung phản hồi assistant trước khi gửi kết quả.' : text.includes('Restarting discards') ? 'Tạo hội thoại mới làm mất ngữ cảnh ban đầu.' : 'Bản dịch kiểm thử của lời giải hiện tại.';
}
async function translations(page: Page, calls: string[]) {
  await page.route('**/api/translate', route => {
    const text = route.request().postDataJSON().text;
    calls.push(text);
    return route.fulfill({json:{translation:translationFor(text),provider:'Test'}});
  });
}
test('help is opt-in, explains the current question in Vietnamese and caches translations', async ({page}) => {
  const calls: string[] = []; await translations(page, calls);
  await start(page, 'practice');
  await expect(page.getByRole('button', {name:'Giúp tôi hiểu câu này'})).toBeDisabled();
  await page.locator('.option').nth(0).click();
  await expect(page.getByRole('button', {name:'Giúp tôi hiểu câu này'})).toBeEnabled();
  await expect(page.locator('.help-card')).toHaveCount(0);
  expect(calls).toHaveLength(0);
  await page.getByRole('button', {name:'Giúp tôi hiểu câu này'}).click();
  await expect(page.locator('.help-principle')).toContainText('Giữ lượt assistant');
  await expect(page.locator('.help-trap')).toContainText('lựa chọn của bạn (A)');
  await expect(page.locator('.help-trap')).toContainText('mất ngữ cảnh');
  const count = calls.length;
  await page.getByRole('button', {name:'Đóng giải thích'}).click();
  await page.getByRole('button', {name:'Giúp tôi hiểu câu này'}).click();
  await expect(page.locator('.help-principle')).toContainText('Giữ lượt assistant');
  expect(calls.length).toBe(count);
  await page.getByRole('button', {name:'English',exact:true}).click();
  await expect(page.locator('.help-principle')).toContainText('tool-use exchange');
  const englishBlocks = await page.locator('.help-section p').allTextContents();
  expect([...calls].sort()).toEqual([...new Set(englishBlocks)].sort());
  await page.getByRole('button', {name:'Tiếng Việt',exact:true}).click();
  await expect(page.locator('.help-section p')).toHaveText(englishBlocks.map(translationFor));
  await page.locator('.question-help').screenshot({path:'test-results/question-help-desktop.png'});
  await page.getByRole('button', {name:'Kiểm tra đáp án',exact:true}).click();
  await expect(page.getByRole('heading', {name:'Cùng xem lại câu này.'})).toBeVisible();
});
test('backoff has the same sections in both languages without adding jitter or a Vietnamese-only trap', async ({page}) => {
  const calls: string[] = [];
  const translated = (text: string) => text.startsWith('Backoff')
    ? 'Tăng thời gian chờ kèm giới hạn số lần thử lại giúp giảm áp lực gây ra giới hạn lưu lượng và kết thúc có kiểm soát nếu vẫn thất bại. Thử lại ngay làm tình trạng nặng hơn, coi lỗi là vĩnh viễn bỏ qua công việc có thể khôi phục, còn giảm kích thước yêu cầu không giải quyết giới hạn tính theo số lượt gọi.'
    : 'Thử lại với thời gian chờ tăng theo cấp số nhân và số lần thử có giới hạn.';
  await page.route('**/api/translate', route => {
    const text: string = route.request().postDataJSON().text;
    calls.push(text);
    return route.fulfill({json:{translation:translated(text),provider:'Test'}});
  });
  await start(page, 'practice', ['amey-developer-foundations-practice-14']);
  await page.locator('.option').nth(0).click();
  await page.getByRole('button', {name:'Giúp tôi hiểu câu này'}).click();
  await expect(page.locator('.help-principle')).toContainText('kết thúc có kiểm soát');
  await expect(page.locator('.help-section p[lang="vi"]')).toHaveCount(2);
  await expect(page.locator('.help-trap')).toHaveCount(0);
  await expect(page.locator('.help-card')).not.toContainText(/jitter/i);
  await page.getByRole('button', {name:'English',exact:true}).click();
  const englishBlocks = await page.locator('.help-section p').allTextContents();
  expect([...calls].sort()).toEqual([...new Set(englishBlocks)].sort());
  expect(englishBlocks.join(' ')).not.toMatch(/jitter/i);
  await page.getByRole('button', {name:'Tiếng Việt',exact:true}).click();
  await expect(page.locator('.help-section p')).toHaveText(englishBlocks.map(translated));
  await expect(page.locator('.help-trap')).toHaveCount(0);
});
test('exam help is optional, preserves timer/answers and records assisted results', async ({page}) => {
  await translations(page, []); await start(page, 'exam');
  await page.locator('.option').nth(0).click();
  const before = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).session, key);
  expect(before.assisted).toBe(false);
  await page.getByRole('button', {name:'Giúp tôi hiểu câu này'}).click();
  await expect(page.locator('.help-card')).toBeVisible();
  await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)!).session.assisted, key);
  const after = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).session, key);
  expect(after.expiresAt).toBe(before.expiresAt);
  expect(after.answers).toEqual(before.answers);
  expect(after.checked).toEqual({});
  await page.getByRole('button', {name:'Nộp bài thi',exact:true}).click();
  await page.getByRole('button', {name:'Nộp và xem kết quả',exact:true}).click();
  await expect(page.locator('.page-intro')).toContainText('Có hỗ trợ học tập');
  await page.locator('.result-question-toggle').first().click();
  await page.getByRole('button', {name:'Giúp tôi hiểu câu này'}).click();
  await expect(page.locator('.help-card')).toBeVisible();
});
test('mobile multi-select requires all choices; quota errors preserve source and support retry', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  let fail = true;
  await page.route('**/api/translate', route => route.fulfill(fail ? {status:429,json:{error:'Hết hạn mức dịch tạm thời.'}} : {json:{translation:'Đối tượng nhận, mục tiêu và dữ kiện cụ thể giúp Claude đáp ứng đúng yêu cầu.',provider:'Test'}}));
  await start(page, 'practice', [multiId]);
  await page.locator('.option').nth(0).click();
  await expect(page.getByRole('button', {name:'Giúp tôi hiểu câu này'})).toBeDisabled();
  await page.locator('.option').nth(1).click();
  await page.getByRole('button', {name:'Giúp tôi hiểu câu này'}).click();
  await expect(page.locator('.help-card')).toContainText('Đáp án A, B');
  await expect(page.locator('.help-error')).toContainText('Hết hạn mức');
  await expect(page.locator('.help-card')).toContainText('Who the email is for');
  fail = false;
  await page.locator('.help-error').getByRole('button', {name:'Thử lại'}).click();
  await expect(page.locator('.help-error')).toHaveCount(0);
  await expect(page.locator('.help-card')).toContainText('Đối tượng nhận');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('.question-help').screenshot({path:'test-results/question-help-mobile.png'});
});
