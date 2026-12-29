// The open panel, popup and full page mode in the browser's top layer (topLayer.ts), in React and in the Web
// Components (#590). An ancestor with a transform, a translate, rotate or scale, a perspective, a filter, a backdrop
// filter, paint or layout containment, a container type or will-change: transform gives a fixed box its own
// containing block, and a module placed under it opened squashed into it. In the top layer each form opens in the box
// it has on a plain page, the panel and the full page mode at y = 0 and as tall as the window, and Escape closes it:
// the chat's own layer is never taken for a site's popover (escapeOwner.ts). On a phone of 360 pixels the module
// takes the whole screen, and Back and Escape close it. The layers the chat opens above itself show above it: the
// lightbox of a question's image, and a modal <dialog> opened after it, as the connect window is.

import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

const TRAPS = [
  'transform: translateZ(0)', 'translate: 0 1px', 'rotate: 0deg', 'scale: 1', 'perspective: 500px',
  'filter: blur(0)', 'backdrop-filter: blur(8px)', 'contain: paint', 'contain: layout',
  'container-type: inline-size', 'will-change: transform',
];

const WINDOW = { width: 1024, height: 700 };

// A module as the test finds it: the page that shows it, its button, its layer and the ancestor the traps go on.
interface Module {
  name: string;
  path: string;
  opener: (page: Page) => Locator;
  layer: (page: Page) => Locator;
  trapped: string;
  fullHeight: boolean;
}

const element = (variant: string) => (page: Page) => page.locator(`aiconnect-chat[variant="${variant}"]`);

const MODULES: Module[] = [
  { name: 'React panel', path: '/?module=panel', opener: (page) => page.locator('.aic-launcher'),
    layer: (page) => page.locator('.aic-panel'), trapped: '.shop-head', fullHeight: true },
  { name: 'React popup', path: '/?module=popup', opener: (page) => page.locator('.aic-fab'),
    layer: (page) => page.locator('.aic-popup'), trapped: '.shop', fullHeight: false },
  { name: 'React page', path: '/?module=page', opener: (page) => page.locator('.aic-launcher'),
    layer: (page) => page.locator('.aic-page'), trapped: '.shop-head', fullHeight: true },
  { name: 'element panel', path: '/elements.html', opener: (page) => element('panel')(page).locator('.aic-launcher'),
    layer: (page) => element('panel')(page).locator('.aic-panel'), trapped: 'header', fullHeight: true },
  { name: 'element popup', path: '/elements.html', opener: (page) => element('popup')(page).locator('.aic-fab'),
    layer: (page) => element('popup')(page).locator('.aic-popup'), trapped: 'header', fullHeight: false },
  { name: 'element page', path: '/elements.html', opener: (page) => element('page')(page).locator('.aic-launcher'),
    layer: (page) => element('page')(page).locator('.aic-page'), trapped: 'header', fullHeight: true },
];

// The elements page holds its popup at the end of its body, so the test moves it into the header, beside the panel
// and the page, as a site that puts every element in its sticky header does.
async function visit(page: Page, { name, path }: Module) {
  await page.goto(path);
  if (name === 'element popup') {
    await page.evaluate(() => {
      document.querySelector('header')?.append(document.querySelector('aiconnect-chat[variant="popup"]') as Node);
    });
  }
}

// Waits for the layer to be on the screen and its opening animation to end: the animation's transform holds a fixed box
// inside the layer.
async function opened(layer: Locator) {
  await expect(layer).toBeVisible();
  await layer.evaluate((node) => Promise.all(node.getAnimations().map((animation) => animation.finished)));
}

// Opens the module and reads its box. The layer must sit in the top layer.
async function openedBox(page: Page, module: Module) {
  const layer = module.layer(page);
  await module.opener(page).click();
  await opened(layer);
  expect(await layer.evaluate((node) => node.matches(':popover-open'))).toBe(true);
  const box = await layer.boundingBox();
  return box ? [box.x, box.y, box.width, box.height].map(Math.round) : [];
}

function trap(page: Page, selector: string, style: string) {
  return page.locator(selector).first().evaluate((node, css) => node.setAttribute('style', css), style);
}

for (const module of MODULES) {
  test(`the ${module.name} opens in its own box under every ancestor that traps a fixed box, and Escape closes it`,
    async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize(WINDOW);
      await visit(page, module);
      const plain = await openedBox(page, module);
      if (module.fullHeight) {
        expect(plain[1]).toBe(0);
        expect(plain[3]).toBe(WINDOW.height);
      }
      await page.keyboard.press('Escape');
      await expect(module.layer(page)).toBeHidden();

      for (const style of TRAPS) {
        await trap(page, module.trapped, style);
        expect(await openedBox(page, module), style).toEqual(plain);
        await page.keyboard.press('Escape');
        await expect(module.layer(page), style).toBeHidden();
        await trap(page, module.trapped, '');
      }
    });
}

test('the panel, the popup and the page play their opening animation as they enter the top layer', async ({ page }) => {
  await page.setViewportSize(WINDOW);
  for (const [module, opener, layer, animation] of [['panel', '.aic-launcher', '.aic-panel', 'aic-slide-in'],
    ['popup', '.aic-fab', '.aic-popup', 'aic-pop-in'], ['page', '.aic-launcher', '.aic-page', 'aic-fade-up']]) {
    await page.goto(`/?module=${module}`);
    await page.locator(layer).evaluate((node) => {
      const started: string[] = [];

      node.addEventListener('animationstart', (event) => {
        // Descendants have their own animations, which bubble to the layer.
        if (event.target === node) {
          started.push((event as AnimationEvent).animationName);
        }
      });

      Object.assign(window, { started });
    });
    await page.locator(opener).click();
    await expect(page.locator(layer)).toBeVisible();
    const started = () => page.evaluate(() => (window as unknown as { started: string[] }).started);
    await expect.poll(started).toEqual([animation]);
  }
});

interface Watcher extends EventTarget {
  requestClose(): void;
}

// Wraps the browser's CloseWatcher, so the test plays Back with requestClose() on the last one the page made.
async function recordWatchers(page: Page) {
  await page.addInitScript(() => {
    const watched = window as unknown as { CloseWatcher: new () => Watcher; lastWatcher: Watcher | null };
    watched.lastWatcher = null;
    watched.CloseWatcher = class extends watched.CloseWatcher {
      constructor() {
        super();
        watched.lastWatcher = this;
      }
    };
  });
}

test.describe('on a phone of 360 pixels', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

  for (const module of MODULES) {
    test(`the ${module.name} under a backdrop filter takes the whole screen, and Back and Escape close it`, async ({
      page,
    }) => {
      await recordWatchers(page);
      await visit(page, module);
      await trap(page, module.trapped, 'backdrop-filter: blur(8px)');
      expect(await openedBox(page, module)).toEqual([0, 0, 360, 740]);
      await page.evaluate(() => (window as unknown as { lastWatcher: Watcher }).lastWatcher.requestClose());
      await expect(module.layer(page)).toBeHidden();

      await openedBox(page, module);
      await page.keyboard.press('Escape');
      await expect(module.layer(page)).toBeHidden();
    });
  }
});

// A PNG of one pixel, for the question's image.
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64',
);

// Whether the element the visitor would hit at (x, y) is inside `selector`.
function hits(page: Page, x: number, y: number, selector: string) {
  return page.evaluate(({ x, y, selector }) => Boolean(document.elementFromPoint(x, y)?.closest(selector)),
    { x, y, selector });
}

test('the lightbox of a question\'s image shows above the panel in the top layer', async ({ page }) => {
  await page.setViewportSize(WINDOW);
  await page.goto('/?module=panel&attachments');
  await trap(page, '.shop-head', 'backdrop-filter: blur(8px)');
  await page.locator('.aic-launcher').click();
  await opened(page.locator('.aic-panel'));
  await page.locator('.aic-composer input[type="file"]').setInputFiles({
    name: 'cover.png', mimeType: 'image/png', buffer: PIXEL,
  });
  const field = page.locator('.aic-field-input');
  await field.fill('Which book has this cover?');
  await field.press('Enter');
  await page.getByRole('button', { name: 'Open the image: cover.png' }).click();
  await expect(page.locator('.aic-lightbox')).toBeVisible();
  // The panel covers the window's right side, and the lightbox the whole window.
  expect(await hits(page, 900, 350, '.aic-lightbox')).toBe(true);
  expect(await hits(page, 200, 350, '.aic-lightbox')).toBe(true);
});

test('a modal dialog opened after the panel, as the connect window is, shows above it and takes Escape first',
  async ({ page }) => {
    await page.setViewportSize(WINDOW);
    await page.goto('/?module=panel');
    await trap(page, '.shop-head', 'backdrop-filter: blur(8px)');
    await page.locator('.aic-launcher').click();
    await expect(page.locator('.aic-panel')).toBeVisible();
    // Opened on a key of the page's own, which gives it the activation a click on a site's button would.
    await page.evaluate(() => {
      const dialog = document.createElement('dialog');
      dialog.id = 'site-dialog';
      dialog.style.width = '900px';
      dialog.style.height = '300px';
      dialog.textContent = 'Connect your AI';
      document.body.append(dialog);
      document.addEventListener('keydown', (event) => {
        if (event.key === 'F2') {
          dialog.showModal();
        }
      });
    });
    await page.keyboard.press('F2');
    await expect(page.locator('#site-dialog')).toBeVisible();
    expect(await hits(page, 900, 350, '#site-dialog')).toBe(true);

    await page.keyboard.press('Escape');
    await expect(page.locator('#site-dialog')).toBeHidden();
    await expect(page.locator('.aic-panel')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.aic-panel')).toBeHidden();
  });
