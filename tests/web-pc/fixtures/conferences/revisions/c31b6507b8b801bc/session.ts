import { observePrecondition } from '../../observed-precondition';
import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { participant } from '../../../../../../automation/runner/accounts';
import type { BrowserId } from '../../../../../../automation/runner/browsers';
import { browserIdForProject } from '../../../../../../automation/runner/selection';
import { withTestCleanup } from '../../../chat';
import { callModal, callView, participantName, withPair } from '../../../calls-and-stickers/call';
import { conference, confirmDevices, connectGroup } from '../../../calls-and-stickers/revisions/5aeb9f5a37916415/group-call';
import { groupTile, openGroup, ownedGroup, thirdName, type GroupOptions } from '../../group';

type Call = ReturnType<typeof conference>;
type Guests = { second: Page; third?: Page };
interface Meeting {
  first: Call;
  second: Call;
  secondPage: Page;
  thirdPage?: Page;
  group: string;
  restore: (action: () => Promise<void>) => void;
}

async function withGuests(browser: Browser, first: Page, browserId: BrowserId, three: boolean, body: (g: Guests) => Promise<void>) {
  await withPair(browser, first, async second => {
    if (!three) return body({ second });
    const name = thirdName();
    expect([participantName(1), participantName(2)]).not.toContain(name);
    const context = await participant(browser, 3, { browserId });
    try {
      context.setDefaultTimeout(10_000);
      context.setDefaultNavigationTimeout(20_000);
      const third = await context.newPage();
      await third.goto('/contacts');
      await third.getByTestId('header-profile-avatar').click();
      // Техдолг: .user-profile; проверен: уникален и работает; нужен testid собственной панели профиля.
      await expect(third.locator('.user-profile').getByText(name, { exact: true })).toBeVisible();
      await third.goto('/chats');
      await body({ second, third });
    } finally { await context.close(); }
  }, browserId);
}

async function acceptModerated(page: Page, group: string) {
  const incoming = callModal(page);
  const chat = page.getByTestId('chat-main');
  // Техдолг: .js-start-audio-call; проверен: уникален и работает; нужен testid присоединения из текущей группы.
  const join = chat.locator('.js-start-audio-call').filter({ visible: true });
  await expect.poll(async () => await incoming.answer.isVisible() || await join.isVisible(), { timeout: 20_000 }).toBe(true);
  if (await incoming.answer.isVisible()) {
    const target = incoming.modal.getByText(group, { exact: true }).or(incoming.modal.getByText(participantName(1), { exact: true }));
    await expect.poll(() => target.count()).toBeGreaterThan(0);
    await incoming.answer.click();
  } else {
    await expect(groupTile(page, group)).toHaveAttribute('data-state', 'active');
    await expect(join).toHaveAttribute('data-spika-title', 'Присоединиться к звонку');
    await join.click();
  }
}

export async function withMeeting(browser: Browser, page: Page, testInfo: TestInfo, options: GroupOptions,
  body: (fixture: Meeting) => Promise<void>) {
  await withGuests(browser, page, browserIdForProject(testInfo.project.name), options.hands !== undefined, async ({ second, third }) => {
    const group = ownedGroup(page, options);
    const firstCall = conference(page, group.name);
    const secondCall = conference(second, group.name);
    const restores: Array<() => Promise<void>> = [];
    await withTestCleanup({ page, testInfo, cleanup: async () => {
      const failures: unknown[] = [];
      const cleanup = async (job: () => Promise<void>) => {
        try { await job(); } catch (error) { failures.push(error); }
      };
      for (const restore of restores.reverse()) await cleanup(restore);
      if (await firstCall.view.isVisible()) await cleanup(() => firstCall.end());
      const modal = callModal(page);
      if (await modal.modal.filter({ has: page.getByText(group.name, { exact: true }) }).isVisible()) {
        await cleanup(() => modal.hangup.click());
      }
      const attendees = third ? [page, second, third] : [page, second];
      for (const attendee of attendees) await cleanup(async () => {
        await expect(callView(attendee)).toBeHidden({ timeout: 12_000 });
        await expect(callModal(attendee).modal).toBeHidden();
      });
      await cleanup(async () => {await group.remove(); observePrecondition('owned-group-removed',{removed:true,priorCleanupErrors:failures.length});});
      if (failures.length) throw new AggregateError(failures, failures.map(String).join('\n'));
    } }, async () => {
      await test.step('Предусловие. Создать отдельную тестовую группу и проверить её участников.', async () => {
        await Promise.all([confirmDevices(page, false), confirmDevices(second, options.hands === undefined)]);
        await group.create();
        await group.confirmMembers(second);
        if (third) {
          await third.goto('/chats');
          await openGroup(third, group.name);
        }
      });
      await test.step('Предусловие. Подключить требуемые роли к звонку именно созданной группы.', async () => {
        if (!third) return connectGroup(page, second, group.name);
        for (const p of [page, second, third]) {
          await expect(callModal(p).modal).toBeHidden();
          await expect(callView(p)).toBeHidden();
        }
        // Техдолг: .js-btn-conference-audiocall; проверен: уникален и работает; нужен testid запуска звонка с модерацией.
        const start = page.getByTestId('chat-main').locator('.js-btn-conference-audiocall').filter({ visible: true });
        await expect(start).toHaveAttribute('data-spika-title', 'Начать звонок с модерацией');
        await start.click();
        await Promise.all([acceptModerated(second, group.name), acceptModerated(third, group.name)]);
        // Foreground every role before waiting for all three: Firefox may defer device enumeration.
        for (const p of [page, second, third]) {
          await p.bringToFront();
          await expect(conference(p, group.name).view).toBeVisible({ timeout: 30_000 });
        }
        for (const p of [page, second, third]) await expect(conference(p, group.name).connected).toHaveText('3', { timeout: 30_000 });
      });
      await body({ first: firstCall, second: secondCall, secondPage: second, thirdPage: third, group: group.name, restore: fn => restores.push(fn) });
    });
  });
}

export async function prepareMedia(f: Meeting) {
  const camera = await f.second.mediaOn('camera');
  const microphone = await f.second.mediaOn('microphone');
  f.restore(() => f.second.setMedia('microphone', microphone));
  f.restore(() => f.second.setMedia('camera', camera));
  await f.second.setMedia('camera', true);
  await f.second.setMedia('microphone', true);
  await f.first.setGrid(true);
  const tileId = await f.first.visiblePeerTileId();
  await expect.poll(() => f.first.tileVisible(tileId)).toBe(true);
  const samples: { elapsedMs: number; state: RemoteVideoState }[] = [];
  const started = Date.now();
  try {
    await expect.poll(() => remoteVideo(f.first.grid, tileId, state => {
      if (samples.length < 20) samples.push({ elapsedMs: Date.now() - started, state });
    }), { message: 'П1 получил активное видео П2 до отключения устройств' }).toBe(true);
  } catch (error) {
    try { await test.info().attach('remote-video-state', {
      contentType: 'application/json', body: JSON.stringify({ samples }),
    }); } catch { /* Preserve the original product failure if evidence cannot be saved. */ }
    throw error;
  }
  const confirmedFrames = [...samples].reverse().find(sample => sample.state.frameProof);
  if (confirmedFrames) {
    try { await test.info().attach('remote-video-frames', {
      contentType: 'application/json', body: JSON.stringify(confirmedFrames),
    }); } catch { /* Optional evidence cannot change the confirmed product assertion. */ }
  }
  return tileId;
}

type FrameProof = { firstFrames: number; lastFrames: number; firstMediaTime: number; lastMediaTime: number };
type FrameSample = { frames: number | null; mediaTime: number | null; framesFinite: boolean; mediaTimeFinite: boolean };
type FrameObservation = { callbacks: number; first?: FrameSample; last?: FrameSample };
type RemoteVideoState = ({
  tileMatched: boolean;
  documentVisibility: DocumentVisibilityState;
  videos: { primary: boolean; width: number; height: number; readyState: number; paused: boolean;
    visible: boolean; currentTime: number; totalVideoFrames: number | null; droppedVideoFrames: number | null;
    rectWidth: number; rectHeight: number; intersectsViewport: boolean;
    state: string; tracks: { live: boolean; enabled: boolean; muted: boolean }[] }[];
} | { unavailable: true }) & { frameProof?: FrameProof; frameError?: string; frameObservation?: FrameObservation };

export async function remoteVideo(grid: Call['grid'], id: string, observe?: (state: RemoteVideoState) => void) {
  const result = await grid.evaluate(async (grid, { id, collect }): Promise<{
    active: boolean; diagnostic?: RemoteVideoState; error?: string;
  }> => {
    const tile = document.getElementById(id);
    const tileMatched = !!tile && grid.contains(tile);
    const videos = tileMatched ? [...tile!.querySelectorAll('video')] : [];
    let active = videos.some(video => video.id.endsWith('-video') && video.videoWidth > 0 &&
      video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && !video.paused && video.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
    let frameProof: FrameProof | undefined, frameError: string | undefined;
    let frameObservation: FrameObservation | undefined;
    if (!active) {
      const video = videos.find(video => video.id.endsWith('-video') && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        !video.paused && video.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
      if (video) {
        if (collect) frameObservation = { callbacks: 0 };
        // WebKit can paint a late-added RTC camera track while both reported dimensions stay zero.
        // Require two fresh native presentation callbacks; a frozen visible frame is not proof of camera-off.
        const outcome = await new Promise<{ active: boolean; proof?: FrameProof; error?: string }>(resolve => {
          let callback: number | undefined, done = false;
          const finish = (value: { active: boolean; proof?: FrameProof; error?: string }) => {
            if (done) return;
            done = true;
            window.clearTimeout(timer);
            try { if (callback !== undefined) video.cancelVideoFrameCallback(callback); }
            catch { /* The observation is already finished; preserve its result. */ }
            resolve(value);
          };
          const timer = window.setTimeout(() => finish({ active: false, error: 'Visible video did not present two fresh frames' }), 1000);
          const stream = video.srcObject;
          if (!(stream instanceof MediaStream)) {
            finish({ active: false, error: 'Visible video stream could not be verified' }); return;
          }
          const tracks = stream.getVideoTracks();
          const track = tracks[0];
          if (typeof video.requestVideoFrameCallback !== 'function' || tracks.length !== 1 ||
            track.readyState !== 'live' || !track.enabled || track.muted) {
            finish({ active: false, error: 'Visible video stream could not be verified' });
            return;
          }
          let first: { frames: number; time: number } | undefined;
          const frame = (_now: number, metadata: VideoFrameCallbackMetadata) => {
            try {
              if (frameObservation) {
                // Keep failed observations distinguishable without recording a stream or participant ID.
                frameObservation.callbacks++;
                const framesFinite = Number.isFinite(metadata.presentedFrames), mediaTimeFinite = Number.isFinite(metadata.mediaTime);
                const sample = { frames: framesFinite ? metadata.presentedFrames : null,
                  mediaTime: mediaTimeFinite ? metadata.mediaTime : null, framesFinite, mediaTimeFinite };
                frameObservation.first ??= sample;
                frameObservation.last = sample;
              }
              if (!video.isConnected || document.getElementById(id) !== tile || !video.id.endsWith('-video') ||
                !grid.contains(tile) || !tile!.contains(video) || video.paused ||
                video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
                !video.checkVisibility({ visibilityProperty: true, opacityProperty: true })) {
                finish({ active: false, error: 'Observed video changed; rescan the current tile' }); return;
              }
              if (video.srcObject !== stream || stream.getVideoTracks().length !== 1 || stream.getVideoTracks()[0] !== track ||
                track.readyState !== 'live' || !track.enabled || track.muted) {
                finish({ active: false, error: 'Visible video stream changed during frame observation' }); return;
              }
              if (first && metadata.presentedFrames > first.frames && metadata.mediaTime > first.time) {
                finish({ active: true, proof: { firstFrames: first.frames, lastFrames: metadata.presentedFrames,
                  firstMediaTime: first.time, lastMediaTime: metadata.mediaTime } }); return;
              }
              first ??= { frames: metadata.presentedFrames, time: metadata.mediaTime };
              callback = video.requestVideoFrameCallback(frame);
            } catch { finish({ active: false, error: 'Native video frame observation unavailable' }); }
          };
          callback = video.requestVideoFrameCallback(frame);
        });
        active = outcome.active; frameProof = outcome.proof; frameError = outcome.error;
      }
    }
    if (!collect) return { active, error: frameError };
    try {
      return { active, error: frameError, diagnostic: { tileMatched, frameProof, frameError, frameObservation,
        documentVisibility: document.visibilityState, videos: videos.map(video => {
        const quality = video.getVideoPlaybackQuality?.();
        const rect = video.getBoundingClientRect();
        return { primary: video.id.endsWith('-video'), width: video.videoWidth, height: video.videoHeight,
          readyState: video.readyState, paused: video.paused,
          visible: video.checkVisibility({ visibilityProperty: true, opacityProperty: true }), currentTime: video.currentTime,
          totalVideoFrames: quality?.totalVideoFrames ?? null, droppedVideoFrames: quality?.droppedVideoFrames ?? null,
          rectWidth: rect.width, rectHeight: rect.height,
          intersectsViewport: rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.bottom > 0 && rect.left < innerWidth && rect.top < innerHeight,
          state: ['play', 'stop'].includes(video.dataset.state ?? '') ? video.dataset.state! : 'other',
          tracks: video.srcObject instanceof MediaStream ? video.srcObject.getVideoTracks().map(track => ({
            live: track.readyState === 'live', enabled: track.enabled, muted: track.muted,
          })) : [],
        };
      }) } };
    } catch { return { active, error: frameError, diagnostic: { unavailable: true, frameProof, frameError, frameObservation } }; }
  }, { id, collect: !!observe });
  if (result.diagnostic) observe?.(result.diagnostic);
  // expect.poll retries an indeterminate value, but an exception would end the original wait early.
  // Neither .toBe(true) nor .toBe(false) may accept missing frame evidence.
  if (result.error) return undefined;
  return result.active;
}
