import { afterAll, beforeAll, expect, test } from 'bun:test';
import { chromium, firefox, webkit, expect as webExpect, type Browser, type Page } from '@playwright/test';
import { browserProfile, coreBrowserIds } from '../runner/browsers';
import { cardTitle } from '../../tests/web-pc/fixtures/collaborative-documents/revisions/9bd03446b20fdebb/document-card-title';
import { observeCallReactionAttempt } from '../../tests/web-pc/fixtures/calls-and-stickers/call-reactions';
import { reactions } from '../../tests/web-pc/fixtures/group-numbers/rendered-message-reactions';

import type { PeerChat } from '../../tests/web-pc/fixtures/chat';
import { inspectNamedPacks, stickerPicker } from '../../tests/web-pc/fixtures/message-composer/sticker-picker';
import { observeStickerCatalog } from '../../tests/web-pc/fixtures/message-composer/sticker-catalog';
import { confirmedAutoWordName } from '../../tests/web-pc/fixtures/shared-files/automatic-word';

let browser: Browser;
beforeAll(async () => {
  const requested = process.env.R7_ASSERTION_BROWSER;
  if (!requested) {
    browser = await chromium.launch();
    return;
  }
  const id = coreBrowserIds.find(id => id === requested);
  if (!id) throw Error(`Unknown assertion browser: ${requested}`);
  const profile = browserProfile(id, {});
  browser = await { chromium, firefox, webkit }[profile.engine].launch({ channel: profile.channel });
});
afterAll(async () => { await browser?.close(); });

async function withPage(body: (page: Page) => Promise<void>) {
  const context = await browser.newContext();
  try { await body(await context.newPage()); }
  finally { await context.close(); }
}

test('a Word card is verified by its rendered text-document icon', () => withPage(async page => {
  await page.setContent(`<div data-option="r7-document"><div class="r7DocumentFragment__QFvcN">
    <span class="title__ncK0H">TEST_Документ.docx</span>
    <svg class="fileIconByMimeType__yk8fv text__nH7Rd"><circle r="9" cx="10" cy="10"/></svg>
  </div></div>`);
  const row = page.locator('[data-option="r7-document"]');
  expect(await cardTitle(row, 'TEST_Документ.docx', 'doc')).toBe('TEST_Документ.docx');
}), 60_000);

test('a reaction palette elsewhere cannot satisfy the menu of the selected message', () => withPage(async page => {
  await page.setContent(`<div data-testid="message-bubble-wrapper">
    <div data-testid="message-bubble" oncontextmenu="event.preventDefault(); document.getElementById('context-menu-wrapper').hidden=false">
      <span data-testid="message-text">TEST_Реакции_один</span>
    </div>
  </div>
  <ul><li><button>👍</button></li></ul>
  <div id="context-menu-wrapper" hidden><div><ul data-testid="context-menu"><li>Ответить</li></ul></div></div>`);
  const message = reactions(page, 'TEST_Реакции_один');
  await message.open();
  expect(await message.palette.isVisible()).toBe(false);
}), 60_000);

test('the blocked call action rejects a delayed palette outside the call view', () => withPage(async page => {
  await page.setContent(`<div id="sender"><button class="js-tools-reactions conference-tools__link--disabled"
    onclick="setTimeout(() => document.body.insertAdjacentHTML('beforeend', '<div class=reactions-panel-container>👍</div>'), 120)">Реакции</button></div>
    <div id="recipient"></div>`);
  expect(await observeCallReactionAttempt(page.locator('#sender'), page.locator('#recipient'), 'П2')).toEqual({paletteAppeared: true, recipientReactionAppeared: false});
}), 60_000);

test('an apparently disabled focusable control must not send a reaction on Enter', () => withPage(async page => {
  await page.setContent(`<div id="sender"><button class="js-tools-reactions conference-tools__link--disabled"
    onkeydown="if(event.key==='Enter') document.getElementById('recipient').innerHTML='<div data-testid=reaction-nameplate>П2</div>'">Реакции</button></div>
    <div id="recipient"></div>`);
  expect(await observeCallReactionAttempt(page.locator('#sender'), page.locator('#recipient'), 'П2')).toEqual({paletteAppeared: false, recipientReactionAppeared: true});
}), 60_000);

test('a hard-disabled native control is accepted without forcing its click handler', () => withPage(async page => {
  await page.setContent(`<div id="sender"><button class="js-tools-reactions" disabled
    onclick="document.body.insertAdjacentHTML('beforeend', '<div class=reactions-panel-container>👍</div>')">Реакции</button></div>
    <div id="recipient"></div>`);
  expect(await observeCallReactionAttempt(page.locator('#sender'), page.locator('#recipient'), 'П2')).toEqual({paletteAppeared: false, recipientReactionAppeared: false});
}), 60_000);

test('a visible pointer-disabled call control allows its ordinary trusted input attempt', () => withPage(async page => {
  await page.setContent(`<div id="sender" onclick="if (event.isTrusted) this.dataset.attempt='trusted'">
    <button class="js-tools-reactions conference-tools__link--disabled" aria-disabled="true" style="pointer-events:none">Реакции</button>
  </div><div id="recipient"></div>`);
  const sender = page.locator('#sender');
  expect(await observeCallReactionAttempt(sender, page.locator('#recipient'), 'П2')).toEqual({ paletteAppeared: false, recipientReactionAppeared: false });
  expect(await sender.getAttribute('data-attempt')).toBe('trusted');
}), 60_000);

test('a missing call reaction control fails until the visible control is restored', () => withPage(async page => {
  await withPage(async recipientPage => {
    await page.setContent(`<div id="sender">
      <button>Микрофон</button>
      <div id="control-slot" onclick="if(event.isTrusted) this.dataset.attempt='trusted'">
        <button class="js-tools-reactions conference-tools__link--disabled" aria-disabled="true"
          style="pointer-events:none">Реакции</button>
      </div>
      <template id="removed"></template>
    </div>`);
    await recipientPage.setContent('<div id="recipient" style="min-height:20px">Управление П1</div>');
    const sender = page.locator('#sender');
    const recipient = recipientPage.locator('#recipient');
    const control = sender.locator('.js-tools-reactions');
    const attempt = () => observeCallReactionAttempt(sender, recipient, 'П2');
    await page.bringToFront();
    await webExpect(control).toBeVisible();
    await control.evaluate(button => document.querySelector('template')!.content.append(button));
    await webExpect(sender.getByRole('button', { name: 'Микрофон' })).toBeVisible();
    await webExpect(control).toHaveCount(0);
    let failure: Error | undefined;
    try {
      await attempt();
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      failure = error;
    }
    expect(failure?.message).toContain('Ожидается одна видимая кнопка реакции в звонке');
    expect(await sender.locator('#control-slot').getAttribute('data-attempt')).toBeNull();

    await page.locator('#control-slot').evaluate(slot => slot.append(document.querySelector('template')!.content));
    await webExpect(control).toBeVisible();
    expect(await attempt()).toEqual({ paletteAppeared: false, recipientReactionAppeared: false });
    expect(await sender.locator('#control-slot').getAttribute('data-attempt')).toBe('trusted');
  });
}), 60_000);

test('the same message palette is visible before permission changes and disappears when disabled', () => withPage(async page => {
  await page.setContent(`<div data-testid="messages-list" style="width:500px;height:300px;padding:40px"><div data-testid="message-bubble-wrapper">
    <div data-testid="message-bubble" oncontextmenu="event.preventDefault(); document.getElementById('context-menu-wrapper').hidden=false">
      <span data-testid="message-text">TEST_Реакции_точное</span>
    </div><button><span>🔥</span><span>2</span></button>
  </div></div>
  <div id="context-menu-wrapper" hidden><div>
    <div><ul class="reactions__qOU86"><li><button>👍</button></li></ul></div>
    <ul data-testid="context-menu"><li>Ответить</li></ul>
  </div></div><script>
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') document.getElementById('context-menu-wrapper').hidden = true;
    });
    document.addEventListener('click', event => {
      const menu = document.getElementById('context-menu-wrapper');
      if (!menu.contains(event.target)) menu.hidden = true;
    });
  </script>`);
  const message = reactions(page, 'TEST_Реакции_точное');
  await message.open();
  await webExpect(message.palette).toBeVisible();
  await message.close();
  await page.evaluate(() => document.querySelector('.reactions__qOU86')?.remove());
  await message.open();
  await webExpect(message.palette).toBeHidden();
  await message.count('🔥', 2);
}), 60_000);

type StickerMutation = 'none' | 'swapped thumbnails' | 'swapped grid art' | 'inert click with both grids visible';
const packNames = ['MONSTER', 'PANDA'];

async function withStickerPacks(page: Page, mutation: StickerMutation, check: (packs: Awaited<ReturnType<typeof inspectNamedPacks>>) => Promise<void>) {
  const files = new Map([
    ['MONSTER-cover', '#f00'], ['MONSTER-1', '#f33'], ['MONSTER-2', '#f66'],
    ['PANDA-cover', '#00f'], ['PANDA-1', '#33f'], ['PANDA-2', '#66f'],
  ]);
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === '/api/v2/stickers') {
      return Response.json({ data: { stickers: packNames.map(name => ({
        name, mainTitlePic: '/art/' + name + '-cover',
        list: [{ smallPic: '/art/' + name + '-1' }, { smallPic: '/art/' + name + '-2' }],
      })) } });
    }
    const color = files.get(path.replace('/art/', ''));
    if (color) {
      return new Response('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><circle cx="10" cy="10" r="10" fill="' + color + '"/></svg>', {
        headers: { 'Content-Type': 'image/svg+xml' },
      });
    }
    return new Response(`<div class="root__aH6Fj">
      <ul data-testid="tabs"><li>Стикеры</li></ul><div id="grid"></div>
      <ul id="footer" style="display:flex;gap:20px"><li class="item__yxM1H">Недавние</li></ul>
    </div>`, { headers: { 'Content-Type': 'text/html; charset=UTF-8' } });
  } });
  const catalog = observeStickerCatalog(page);
  try {
    await page.goto(server.url.href);
    await page.evaluate(async ({ names, mutation }) => {
      await fetch('/api/v2/stickers');
      async function image(id: string) {
        const response = await fetch('/art/' + id);
        const element = document.createElement('img');
        element.src = URL.createObjectURL(await response.blob());
        await element.decode();
        return element;
      }
      const grid = document.getElementById('grid')!;
      const footer = document.getElementById('footer')!;
      for (const [index, name] of names.entries()) {
        const other = names[1 - index];
        const heading = document.createElement('div'), row = document.createElement('div'), cells = document.createElement('div');
        heading.textContent = name;
        heading.dataset.pack = row.dataset.pack = name;
        heading.hidden = row.hidden = index !== 0 && mutation !== 'inert click with both grids visible';
        const artwork = mutation === 'swapped grid art' ? other : name;
        for (const number of [1, 2]) {
          const button = document.createElement('button');
          button.append(await image(artwork + '-' + number));
          cells.append(button);
        }
        row.append(cells);
        grid.append(heading, row);
        const thumb = document.createElement('li');
        thumb.className = 'item__yxM1H' + (index === 0 ? ' active__DMDTY' : '');
        thumb.append(await image((mutation === 'swapped thumbnails' ? other : name) + '-cover'));
        thumb.onclick = () => {
          document.body.dataset.clicked = name;
          if (mutation !== 'inert click with both grids visible') {
            for (const element of grid.querySelectorAll<HTMLElement>('[data-pack]')) {
              element.hidden = element.dataset.pack !== name;
            }
          }
        };
        footer.append(thumb);
      }
    }, { names: packNames, mutation });
    const packs = await inspectNamedPacks(stickerPicker({ page } as PeerChat), catalog);
    expect(await page.locator('body').getAttribute('data-clicked')).toBeNull();
    await check(packs);
  } finally { catalog.dispose(); await server.stop(true); }
}

test('a named footer asset opens its matching first grid even with an icon-only recent control', () => withPage(async page => {
  await withStickerPacks(page, 'none', async packs => {
    expect(await packs.shown('MONSTER')).toBe(true);
    expect(await packs.selected('MONSTER')).toBe(true);
    await packs.choose('PANDA');
    expect(await packs.shown('PANDA')).toBe(true);
    await packs.choose('MONSTER');
    expect(await packs.shown('MONSTER')).toBe(true);
  });
}), 60_000);

for (const mutation of ['swapped thumbnails', 'swapped grid art', 'inert click with both grids visible'] as const) {
  test('sticker navigation rejects ' + mutation, () => withPage(async page => {
    await withStickerPacks(page, mutation, async packs => {
      await packs.choose('PANDA');
      expect(await packs.shown('PANDA')).toBe(false);
    });
  }), 60_000);
}

test('the document name comes from the confirmation description and preserves the formatted date', () => withPage(async page => {
  await page.setContent(`<div role="dialog"><h2>Документ создан</h2>
    <p>Документ "Документ_27.11.2026_09:10:45.docx" создан и может быть отправлен в чат "Документ_01.01.2020_00:00:00"</p>
  </div>`);
  expect(await confirmedAutoWordName(page.getByRole('dialog'))).toBe('Документ_27.11.2026_09:10:45');
}), 60_000);
