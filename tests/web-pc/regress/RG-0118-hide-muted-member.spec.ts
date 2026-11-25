// Источник: Ввод ручных tests, строка 3c53d1f8-2336-4bd4-9446-5f4f49317eb7
// Редакция: 6fcfc9e564b60f43dd1dbd9d35e537700f48fc80026478c1e745c11d039f480c
import { expect, test } from '@playwright/test';
import { withTestCleanup } from '../fixtures/chat';
import { callModal, withPair } from '../fixtures/calls-and-stickers/call';
import { checkpoint } from '../fixtures/calls-and-stickers/diagnostic';
import { conference, confirmDevices, connectGroup, ownedGroup } from '../fixtures/calls-and-stickers/revisions/27cdda669d13b44b/group-call';

test.use({ channel: 'chromium', launchOptions: { args: ['--use-fake-device-for-media-stream'] } });

test('RG-0118 Скрыть плитку П2 при выключенных камере и микрофоне', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  test.setTimeout(150_000);
  checkpoint('group-opening-contexts');
  await withPair(browser, page, async second => {
    checkpoint('group-profiles-verified');
    const group = ownedGroup(page);
    const firstCall = conference(page, group.name);
    const secondCall = conference(second, group.name);
    let original: { camera: boolean; microphone: boolean } | undefined;
    let tileId: string;
    await withTestCleanup({ page, testInfo, cleanup: async () => {
      checkpoint('group-cleanup-start');
      const errors: unknown[] = [];
      async function attempt(action: () => Promise<void>) {
        try { await action(); } catch (error) { errors.push(error); }
      }
      if (original && await secondCall.view.isVisible()) {
        const media = original;
        await attempt(() => secondCall.setMedia('camera', media.camera));
        await attempt(() => secondCall.setMedia('microphone', media.microphone));
      }
      if (await firstCall.view.isVisible()) {
        await attempt(() => firstCall.end());
        await attempt(() => expect(secondCall.view).toBeHidden());
      } else {
        const ours = callModal(page).modal.filter({ has: page.getByText(group.name, { exact: true }) });
        if (await ours.isVisible()) await attempt(() => callModal(page).hangup.click());
      }
      checkpoint('group-removing-own-group');
      await attempt(() => group.remove());
      checkpoint('group-cleanup-end');
      if (errors.length) throw new AggregateError(errors, errors.map(String).join('\n'));
    } }, async () => {
      await test.step('Предусловие. Подготовить медиапотоки и отдельную обычную группу для П1 и П2.', async () => {
        checkpoint('group-acquiring-devices');
        await Promise.all([confirmDevices(page, false), confirmDevices(second, true)]);
        checkpoint('group-creating');
        await group.create();
        checkpoint('group-created');
        await group.confirmMembers(second);
        checkpoint('group-members-verified');
      });
      await test.step('Предусловие. П1 и П2 вошли в звонок группы, плитка П2 видна при включённых камере и микрофоне.', async () => {
        checkpoint('group-dialing');
        const trace = process.env.R7_W05_DIAG === '1' ? await page.evaluateHandle(() => {
          const events: { event: string; trusted: boolean; onStart: boolean; onTooltip: boolean; bubbled: boolean }[] = [];
          const abort = new AbortController();
          const record = (event: Event, bubbled: boolean) => {
            if (events.length >= 12) return;
            const path = event.composedPath().filter((el): el is Element => el instanceof Element);
            events.push({ event: event.type, trusted: event.isTrusted, onStart: path.some(el => el.matches('.js-btn-audiocall')),
              onTooltip: path.some(el => el.matches('.js-tooltip-wrapper')), bubbled });
          };
          for (const name of ['pointerdown', 'pointerup', 'click']) {
            document.addEventListener(name, event => record(event, false), { capture: true, passive: true, signal: abort.signal });
            document.addEventListener(name, event => record(event, true), { passive: true, signal: abort.signal });
          }
          return { events, abort };
        }) : undefined;
        try { await connectGroup(page, second, group.name); }
        finally {
          if (trace) {
            const events = await trace.evaluate(t => { t.abort.abort(); return t.events; });
            console.log('R7_W05_DIAG ' + JSON.stringify({ point: 'group-native-input', state: { events } }));
            await trace.dispose();
          }
        }
        checkpoint('group-connected');
        original = { camera: await secondCall.mediaOn('camera'), microphone: await secondCall.mediaOn('microphone') };
        await secondCall.setMedia('camera', true);
        await secondCall.setMedia('microphone', true);
        await firstCall.setGrid(true);
        tileId = await firstCall.visiblePeerTileId();
        await expect.poll(() => firstCall.tileVisible(tileId)).toBe(true);
        await firstCall.setGrid(false);
      });
      await test.step('1. На П2 выключить камеру.', async () => {
        await secondCall.setMedia('camera', false);
        await expect.poll(() => secondCall.mediaOn('microphone')).toBe(true);
      });
      await test.step('2. На П2 выключить микрофон.', async () => {
        await secondCall.setMedia('microphone', false);
        await expect.poll(() => secondCall.mediaOn('camera')).toBe(false);
      });
      await test.step('3. На П1 открыть сетку участников.', async () => {
        await firstCall.setGrid(true);
        // Ожидание 1: После шага 3 плитка П2 скрыта в сетке П1, хотя П2 остаётся в звонке.
        await expect(firstCall.grid).toBeVisible();
        try {
          await expect.poll(() => firstCall.tileVisible(tileId), { timeout: 12_000 }).toBe(false);
        } finally {
          if (process.env.R7_W05_DIAG === '1') {
            const state = { peerTileVisible: await firstCall.tileVisible(tileId),
              peerNameVisible: await firstCall.grid.getByText(process.env.R7_USER2_FULL_NAME!.trim(), { exact:true }).isVisible(),
              peerCamera: await secondCall.mediaOn('camera'), peerMicrophone: await secondCall.mediaOn('microphone'),
              ownerCount: Number(await firstCall.connected.innerText()), peerCount: Number(await secondCall.connected.innerText()),
              ownerConnected: await firstCall.view.isVisible(), peerConnected: await secondCall.view.isVisible() };
            console.log('R7_W05_DIAG ' + JSON.stringify({point:'group-authored-mosaic',state}));
          }
        }
        await expect(firstCall.grid.getByText(process.env.R7_USER2_FULL_NAME!.trim(), { exact: true })).toBeHidden();
        await expect(firstCall.connected).toHaveText('2');
        await expect(secondCall.view).toBeVisible();
        await expect(secondCall.connected).toHaveText('2');
      });
    });
  });
});
