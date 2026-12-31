// Optional browser checks. Run against a running Vite server with Playwright available to Node.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

const url = process.env.BASE_URL || 'http://127.0.0.1:4173/';
const output = process.env.SCREENSHOT_DIR;
if (output) fs.mkdirSync(output, { recursive: true });
const ids = ['original', 'gan356', 'meilong', 'rs3m', 'weilong', 'tornado'];
const errors = [];
const button = (page, name) => page.getByRole('button', { name, exact: true });
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('iorirubric_state_v1')));
const practice = async page => (await saved(page)).savedPractice;
const count = async page => Number(await page.getByTestId('moves-readout').locator('span').last().textContent());
const lastMove = async page => (await practice(page)).undoStack.at(-1);
const indicator = page => page.getByTestId('mouse-drag-indicator');

async function waitForCount(page, n) {
  await page.waitForFunction(n => document.querySelector('[data-testid="moves-readout"] span:last-child')?.textContent === String(n), n);
  await page.waitForFunction(n => {
    const practice = JSON.parse(localStorage.getItem('iorirubric_state_v1')).savedPractice;
    return !practice || practice.moveCount === n;
  }, n);
}

async function screenshot(page, file) {
  if (!output) return;
  await page.waitForTimeout(650);
  await page.screenshot({ path: path.join(output, file + '.png') });
}

async function visit(browser, mobile = false) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 840 },
    isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1,
  });
  page.setDefaultTimeout(45000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.locator('canvas').waitFor();
  await page.waitForFunction(() => localStorage.getItem('iorirubric_state_v1') !== null);
  await page.waitForTimeout(600);
  assert.equal(await page.locator('body').getAttribute('data-state'), 'title');
  return page;
}

// Positions are relative to the visible stage, measured in CSS pixels.
async function stage(page) {
  const box = await page.locator('canvas').boundingBox();
  const size = Math.min(box.width, box.height);
  assert.ok(size > 140, 'interactive stage too small at ' + JSON.stringify(box));
  return (x, y) => [box.x + box.width / 2 + size * x, box.y + box.height / 2 + size * y];
}

async function desktop(browser) {
  const p = await visit(browser);
  const gl = await p.locator('canvas').evaluate(c => {
    const gl = c.getContext('webgl2');
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  });
  console.log('Desktop renderer', gl);
  const start = await saved(p);
  const canvas = await p.locator('canvas').elementHandle();
  await screenshot(p, 'title');
  await button(p, 'Cube Collection').click();
  assert.equal(await p.locator('[data-style]').count(), ids.length);
  for (const id of ids) {
    await p.locator('[data-style="' + id + '"]').click();
    assert.equal(await p.locator('[data-style][aria-pressed=true]').getAttribute('data-style'), id);
    assert.equal(await canvas.evaluate(c => c.isConnected), true);
    await screenshot(p, id);
    assert.deepEqual(await saved(p), start);
  }
  await p.getByRole('slider').press('Home');
  await p.keyboard.press('q');
  assert.deepEqual(await saved(p), start);
  await p.keyboard.press('Escape');
  await p.locator('[data-start]').click();
  await waitForCount(p, 0);
  assert.deepEqual(await saved(p), start);
  console.log('PASS title, six previews, one live canvas, isolated slider, cancel, Play Cube');
  const pos = await stage(p);
  const front = pos(-0.14, -0.11);
  const grab = async (from = front, button = 'left') => {
    await p.mouse.move(...from);
    await p.mouse.down({ button });
  };
  const drag = (x, y, steps = 3) => p.mouse.move(...pos(x, y), { steps });
  const degrees = async () => Number((await indicator(p).textContent()).match(/(\d+)°/)[1]);
  await p.mouse.move(1, 1);
  await p.waitForTimeout(800);
  const resting = await p.locator('canvas').screenshot();
  const [x, y] = pos(-0.24, 0.14);
  const stationary = () => p.screenshot({ clip: { x, y, width: 140, height: 65 } });
  const basePixels = await stationary();
  await grab();
  await drag(-0.065, -0.10);
  const near = await degrees();
  await drag(0.0, -0.09);
  const far = await degrees();
  assert.ok(near > 0 && near < far && far < 45, [near, far].join());
  assert.deepEqual(await saved(p), start);
  await screenshot(p, 'partial-turn');
  assert.ok(!resting.equals(await p.locator('canvas').screenshot()));
  assert.ok(basePixels.equals(await stationary()), 'unselected rows must remain stationary');
  await p.mouse.up();
  await p.mouse.move(1, 1);
  await p.waitForTimeout(1100);
  assert.deepEqual(await saved(p), start);
  let restored;
  for (let frame = 0; frame < 10; frame++) {
    restored = await p.locator('canvas').screenshot();
    if (resting.equals(restored)) break;
    await p.waitForTimeout(300);
  }
  if (!resting.equals(restored)) {
    if (output) {
      fs.writeFileSync(path.join(output, 'before.png'), resting);
      fs.writeFileSync(path.join(output, 'after.png'), restored);
    }
    assert.fail('cancel must restore the original render');
  }
  await grab();
  await drag(0.25, -0.065);
  assert.ok(await degrees() >= 45);
  await p.keyboard.press('q');
  await p.keyboard.press('Escape');
  await p.mouse.up();
  assert.equal(await p.getByTestId('pause-modal').count(), 0);
  await grab();
  await drag(0.25, -0.065);
  await drag(-0.14, -0.11);
  await p.mouse.up();
  assert.deepEqual(await saved(p), start);
  console.log('PASS progressive layer movement, unchanged held state, insufficient drag, exact return, Escape, reversal');
  await grab();
  await drag(0.25, -0.065);
  await p.mouse.up();
  await waitForCount(p, 1);
  const once = await practice(p);
  assert.deepEqual(once.undoStack, [{ axis: 'y', layers: [1], turns: 1 }]);
  await p.keyboard.press('Control+z');
  await waitForCount(p, 0);
  assert.deepEqual((await practice(p)).cube, start.savedPractice.cube);
  await p.keyboard.press('Control+y');
  await waitForCount(p, 1);
  assert.deepEqual(await practice(p), once);
  await grab();
  await drag(-0.48, -0.16);
  await p.mouse.up();
  await p.getByTestId('solved-modal').waitFor();
  assert.deepEqual((await practice(p)).cube, start.savedPractice.cube);
  await button(p, 'Close results').click();
  console.log('PASS one-count snap, undo, redo, inverse mouse turn, solve detection');

  for (const key of ['Alt', 'Shift']) {
    await p.keyboard.down(key);
    await grab();
    await drag(0.23, -0.065);
    await p.keyboard.up(key);
    await p.mouse.up();
    assert.equal(await count(p), 2);
    assert.deepEqual((await practice(p)).viewRot, start.savedPractice.viewRot);
  }
  await p.keyboard.down('Alt');
  await grab(pos(-0.14, 0.09));
  await drag(0.27, 0.13);
  assert.match(await indicator(p).textContent(), /outer layer/);
  await p.mouse.up();
  assert.equal(await count(p), 2);
  await grab();
  await drag(0.23, -0.065);
  await p.mouse.up();
  await p.keyboard.up('Alt');
  await waitForCount(p, 3);
  assert.deepEqual(await lastMove(p), { axis: 'y', layers: [0, 1], turns: 1 });
  for (const wide of [false, true]) {
    if (wide) await p.keyboard.down('Alt');
    await grab(front, 'right');
    await drag(0.06, 0.135, 6);
    await p.mouse.up({ button: 'right' });
    if (wide) await p.keyboard.up('Alt');
    await waitForCount(p, wide ? 5 : 4);
    assert.deepEqual(await lastMove(p), { axis: 'z', layers: wide ? [0, 1] : [1], turns: -1 });
  }
  console.log('PASS physical modifier release, ambiguous middle, Alt wide, right-button face and wide face');
  const beforeView = await practice(p);
  await p.keyboard.down('Shift');
  await grab();
  await p.mouse.move(front[0], front[1] - 116, { steps: 3 });
  await p.mouse.up();
  await p.keyboard.up('Shift');
  const rotated = await practice(p);
  assert.deepEqual(rotated.cube, beforeView.cube);
  assert.equal(rotated.moveCount, 5);
  assert.notDeepEqual(rotated.viewRot, beforeView.viewRot);
  await grab();
  await drag(0.26, -0.06);
  await p.mouse.up();
  await waitForCount(p, 6);
  assert.deepEqual(await lastMove(p), { axis: 'z', layers: [1], turns: 1 });
  await p.keyboard.press('Control+z');
  await waitForCount(p, 5);
  const inProgress = await saved(p);
  await button(p, 'Game settings').click();
  await button(p, 'Cube Collection').click();
  await p.locator('[data-style="rs3m"]').click();
  await button(p, 'Cancel').click();
  assert.deepEqual(await saved(p), inProgress);
  await button(p, 'Cube Collection').click();
  await p.locator('[data-style="tornado"]').click();
  await button(p, 'Use cube').click();
  await waitForCount(p, 5);
  const chosen = await saved(p);
  assert.equal(chosen.settings.cubeStyle, 'tornado');
  assert.deepEqual(chosen.savedPractice, inProgress.savedPractice);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.locator('[data-start]').click();
  await waitForCount(p, 5);
  assert.deepEqual(await saved(p), chosen);
  console.log('PASS Shift viewing, turn in rotated view, style change during play, reload with history intact');

  await button(p, 'Game settings').click();
  await button(p, 'Manual Mode').click();
  await button(p, 'Close settings').click();
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('q');
  assert.match(await p.getByTestId('manual-prompt').textContent(), /destination/);
  await p.keyboard.press('Escape');
  assert.match(await p.getByTestId('manual-prompt').textContent(), /starting/);
  await p.keyboard.down('Alt');
  await p.keyboard.press('q');
  await p.keyboard.up('Alt');
  assert.match(await p.getByTestId('manual-prompt').textContent(), /starting/);
  await p.keyboard.press('s');
  await p.keyboard.press('e');
  await waitForCount(p, 6);
  await p.keyboard.press('q');
  await grab();
  await drag(0.25, -0.065);
  await p.mouse.up();
  await waitForCount(p, 7);
  assert.match(await p.getByTestId('manual-prompt').textContent(), /starting/);
  assert.deepEqual(await lastMove(p), { axis: 'y', layers: [1], turns: 1 });
  await p.keyboard.down('Alt');
  await p.keyboard.press('z');
  await p.keyboard.press('c');
  await p.keyboard.up('Alt');
  await waitForCount(p, 8);
  assert.deepEqual(await lastMove(p), { axis: 'y', layers: [-1, 0], turns: 1 });
  await p.keyboard.press('Space');
  await button(p, 'New Scramble').click();
  await waitForCount(p, 0);
  await screenshot(p, 'manual-scramble');
  console.log('PASS Manual pending, Escape, Alt cancellation, pairs, mouse takeover and scramble');
  await p.goto(new URL('?autostart=1', url).href);
  await waitForCount(p, 0);
  assert.equal(await p.locator('body').getAttribute('data-state'), 'playing');
  console.log('PASS direct-play URL');

  // The scramble gives a nontrivial initial position for extra input checks.
  await button(p, 'Game settings').click();
  await button(p, 'Classic Mode').click();
  await p.getByLabel(/Reduced Motion/).check();
  await button(p, 'Close settings').click();
  const base = await practice(p);
  await p.keyboard.press('Shift+a');
  await p.keyboard.press('Alt+w');
  await p.keyboard.press('Alt+Shift+d');
  await p.keyboard.press('ArrowLeft');
  await p.keyboard.press('ArrowRight');
  assert.deepEqual(await practice(p), base);
  await p.keyboard.down('q');
  await p.keyboard.down('q');
  await p.keyboard.up('q');
  await waitForCount(p, 1);
  assert.deepEqual(await lastMove(p), { axis: 'y', layers: [1], turns: 1 });
  await p.keyboard.press('Shift+e');
  await waitForCount(p, 2);
  assert.deepEqual(await lastMove(p), { axis: 'x', layers: [1], turns: 1 });
  await p.keyboard.press('Alt+Shift+s');
  await waitForCount(p, 3);
  assert.deepEqual(await lastMove(p), { axis: 'z', layers: [0, 1], turns: 1 });
  await p.keyboard.press('Alt+z');
  await waitForCount(p, 4);
  assert.deepEqual(await lastMove(p), { axis: 'y', layers: [-1, 0], turns: 1 });
  console.log('PASS Classic keyboard, invalid shortcuts, all modifiers, key repeat and arrows');

  const beforeCancel = await practice(p);
  await grab();
  await drag(0.24, -0.07);
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  await p.mouse.up();
  assert.deepEqual(await practice(p), beforeCancel);
  const point = await stage(p);
  // Back-to-front on the visible top, then upward on the right face.
  await grab(point(0.00, -0.28));
  await p.mouse.move(...point(-0.31, -0.06), { steps: 4 });
  await p.mouse.up();
  await waitForCount(p, 5);
  assert.deepEqual(await lastMove(p), { axis: 'x', layers: [0], turns: 1 });
  await grab(point(0.27, 0.05));
  await p.mouse.move(...point(0.28, -0.37), { steps: 4 });
  await p.mouse.up();
  await waitForCount(p, 6);
  assert.deepEqual(await lastMove(p), { axis: 'z', layers: [0], turns: 1 });
  console.log('PASS focus-loss cancellation and picking the top and right faces');
  await p.close();
}

async function mobile(browser) {
  const p = await visit(browser, true);
  const cdp = await p.context().newCDPSession(p);
  const dispatch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x, y], index) => ({ x, y, id: index + 1 })),
  });
  const wide = p.getByTestId('touch-alt-button');
  const setSize = async (width, height) => {
    await p.setViewportSize({ width, height });
    // Allow the visual viewport and touch hit regions to settle after rotation.
    await p.waitForFunction(w => innerWidth === w && Math.round(visualViewport.width) === w, width);
    await p.waitForTimeout(800);
    assert.ok(await p.evaluate(() => document.querySelector('main').scrollWidth <= innerWidth));
    const box = await wide.boundingBox();
    assert.ok(box && box.x >= 0 && box.y + box.height <= height + 1);
    return stage(p);
  };
  await button(p, 'Cube Collection').tap();
  await p.locator('[data-style="gan356"]').tap();
  await screenshot(p, 'mobile-collection');
  await button(p, 'Use cube').tap();
  await p.locator('[data-start]').tap();
  await waitForCount(p, 0);
  let pos = await setSize(390, 844);
  const initial = await saved(p);
  assert.equal(initial.settings.cubeStyle, 'gan356');
  const begin = () => dispatch('touchStart', pos(-0.14, -0.11));
  const swipe = () => dispatch('touchMove', pos(0.23, -0.065));
  await begin();
  await dispatch('touchMove', pos(-0.06, -0.09));
  await dispatch('touchEnd');
  assert.deepEqual(await saved(p), initial);
  await begin();
  await swipe();
  await dispatch('touchCancel');
  assert.deepEqual(await saved(p), initial);
  await begin();
  await swipe();
  assert.equal(await count(p), 0);
  await screenshot(p, 'touch-drag');
  await dispatch('touchEnd');
  await waitForCount(p, 1);
  assert.deepEqual(await lastMove(p), { axis: 'y', layers: [1], turns: 1 });
  await wide.tap();
  assert.equal(await wide.getAttribute('aria-pressed'), 'true');
  await begin();
  await swipe();
  await dispatch('touchEnd');
  await waitForCount(p, 2);
  assert.deepEqual(await lastMove(p), { axis: 'y', layers: [0, 1], turns: 1 });
  await wide.tap();
  console.log('PASS touch short release, touchCancel, single-finger turn, touch Wide');
  const before = await practice(p);
  await begin();
  await dispatch('touchMove', pos(0, -0.09));
  await dispatch('touchStart', pos(0, -0.09), pos(-0.20, 0.14));
  await dispatch('touchMove', pos(0.22, -0.09), pos(0.02, 0.14));
  assert.match(await indicator(p).textContent(), /View right/);
  await screenshot(p, 'two-finger-view');
  await dispatch('touchEnd', pos(0.22, -0.09));
  await dispatch('touchEnd');
  const after = await practice(p);
  assert.deepEqual(after.cube, before.cube);
  assert.notDeepEqual(after.viewRot, before.viewRot);
  assert.deepEqual(after.undoStack, before.undoStack);
  assert.equal(after.moveCount, 2);
  await button(p, 'Reset viewing orientation').tap();
  await button(p, 'Game settings').tap();
  await button(p, 'Manual Mode').tap();
  await p.getByLabel(/Reduced Motion/).check();
  await button(p, 'Close settings').tap();
  assert.equal((await saved(p)).settings.reducedMotion, true);
  await p.locator('[data-key="Q"]').tap();
  await begin();
  await swipe();
  await dispatch('touchEnd');
  await waitForCount(p, 3);
  assert.match(await p.getByTestId('manual-prompt').textContent(), /starting/);
  await button(p, 'Hide control guide').tap();
  await button(p, 'Show control guide').waitFor();
  await wide.tap();
  assert.equal(await wide.getAttribute('aria-pressed'), 'true');
  pos = await setSize(390, 844);
  await begin();
  await swipe();
  await dispatch('touchEnd');
  await waitForCount(p, 4);
  assert.deepEqual(await lastMove(p), { axis: 'y', layers: [0, 1], turns: 1 });
  await wide.tap();
  await p.waitForTimeout(150);
  assert.equal(await wide.getAttribute('aria-pressed'), 'false');
  await screenshot(p, 'collapsed');
  await button(p, 'Show control guide').tap();
  console.log('PASS two-finger takeover is view only, Manual touch, reduced motion and collapsed Wide');
  pos = await setSize(740, 375);
  await screenshot(p, 'mobile-landscape');
  await begin();
  await swipe();
  await dispatch('touchEnd');
  await waitForCount(p, 5);
  pos = await setSize(320, 568);
  await screenshot(p, 'small-phone');
  await begin();
  await swipe();
  await dispatch('touchEnd');
  await waitForCount(p, 6);
  pos = await setSize(390, 844);
  await p.getByRole('tab', { name: 'Timed' }).tap();
  await button(p, 'Switch Mode').tap();
  await waitForCount(p, 0);
  const timer = p.getByTestId('timer-readout');
  const zero = await timer.textContent();
  await p.locator('[data-key="Q"]').tap();
  await begin();
  await swipe();
  await dispatch('touchCancel');
  await p.waitForTimeout(350);
  assert.equal(await timer.textContent(), zero);
  await begin();
  await swipe();
  await p.waitForTimeout(350);
  assert.equal(await timer.textContent(), zero);
  await dispatch('touchEnd');
  await waitForCount(p, 1);
  await p.waitForTimeout(400);
  assert.notEqual(await timer.textContent(), zero);
  await p.keyboard.press('Escape');
  await p.getByTestId('pause-modal').waitFor();
  await p.waitForTimeout(250);
  const paused = await timer.textContent();
  await p.waitForTimeout(350);
  assert.equal(await timer.textContent(), paused);
  await button(p, 'Resume').tap();
  await p.waitForTimeout(320);
  assert.notEqual(await timer.textContent(), paused);
  await button(p, 'Undo last move (Ctrl+Z)').tap();
  await p.getByTestId('assisted-indicator').waitFor();
  await p.close();
  console.log('PASS phone portrait, landscape, small screen, Timed release, pause/resume, assisted undo');
}

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: process.env.SOFTWARE_GL ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] : [],
  });
  try {
    console.log('Chromium', browser.version(), url);
    if (process.env.CHECK !== 'mobile') await desktop(browser);
    if (process.env.CHECK !== 'desktop') await mobile(browser);
    assert.deepEqual(errors, []);
    console.log('PASS no page exceptions or console errors');
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error, errors); process.exitCode = 1; });
