import { createServer } from 'node:http';
import { once } from 'node:events';
import { expect, type BrowserContext, type Page } from '@playwright/test';
import { test } from '../../../../tests/web-pc/fixtures/calls-and-stickers/media-test';
import { confirmDevices } from '../../../../tests/web-pc/fixtures/calls-and-stickers/media-devices';
import { conference } from '../../../../tests/web-pc/fixtures/calls-and-stickers/revisions/5aeb9f5a37916415/group-call';
import { prepareMedia, remoteVideo } from '../../../../tests/web-pc/fixtures/conferences/revisions/c31b6507b8b801bc/session';

const workerDocument = '<!doctype html><meta charset="utf-8"><title>Media worker contract</title>';
const insecureUrl = 'http://media-probe.invalid/';

const worker = test.extend<{ origin: string }>({
  origin: async ({}, use) => {
    const server = createServer((_request, response) => {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end(workerDocument);
    });
    try {
      await once(server.listen(0, '127.0.0.1'), 'listening');
      const address = server.address();
      if (!address || typeof address === 'string') throw Error('Missing loopback listener');
      await use(`http://127.0.0.1:${address.port}`);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
      });
    }
  },
});

test('starts the configured worker browser', async ({ browser }, info) => {
  const engine = browser.browserType().name();
  const version = browser.version();
  console.log('R7_MEDIA_BROWSER ' + JSON.stringify({ project: info.project.name, engine, version }));
  expect(engine).toBe(info.project.use.browserName);
  expect(version).toMatch(/^\d+\.\d+/);
});

// Keep references to real tracks for a readyState read after the helper resolves.
async function observeTracks(page: Page, accelerateDeadline = false) {
  return page.evaluateHandle(accelerateDeadline => {
    const observed: { before: { kind: string; readyState: string }[]; tracks: MediaStreamTrack[] }[] = [];
    const getTracks = MediaStream.prototype.getTracks;
    MediaStream.prototype.getTracks = function (this: MediaStream) {
      const tracks = getTracks.call(this);
      const before = tracks.map(({ kind, readyState }) => ({ kind, readyState }));
      observed.push({ tracks, before });
      return tracks;
    };
    if (accelerateDeadline) {
      const browserWindow: Window = window;
      const setTimeout = browserWindow.setTimeout.bind(browserWindow);
      browserWindow.setTimeout = (handler: TimerHandler, delay?: number, ...args: unknown[]) => {
        if (delay === 15_000 && typeof handler === 'function') {
          queueMicrotask(() => handler(...args));
          return 0;
        }
        return setTimeout(handler, delay, ...args);
      };
    }
    return observed;
  }, accelerateDeadline);
}

type Capture = Awaited<ReturnType<typeof observeTracks>>;

function trackStates(capture: Capture) {
  return capture.evaluate(observed => observed.map(({ before, tracks }) => ({
    before: [...before].sort((a, b) => a.kind.localeCompare(b.kind)),
    after: tracks.map(({ kind, readyState }) => ({ kind, readyState })).sort((a, b) => a.kind.localeCompare(b.kind)),
  })));
}

function expectedTracks(video: boolean) {
  const kinds = video ? ['audio', 'video'] : ['audio'];
  return [{
    before: kinds.map(kind => ({ kind, readyState: 'live' })),
    after: kinds.map(kind => ({ kind, readyState: 'ended' })),
  }];
}

worker('captures and stops native tracks in independent participant contexts', async ({ browser, page, origin }, info) => {
  const otherContexts: BrowserContext[] = [];
  try {
    otherContexts.push(await browser.newContext());
    otherContexts.push(await browser.newContext());
    const contexts = [page.context(), ...otherContexts];
    expect(new Set(contexts).size).toBe(3);
    expect(contexts.every(context => context.browser() === browser)).toBe(true);
    await contexts[0].addCookies([{ name: 'participant', value: 'p1', url: origin }]);
    const [ownCookies, ...otherCookies] = await Promise.all(contexts.map(context => context.cookies(origin)));
    expect(ownCookies.map(cookie => cookie.value)).toEqual(['p1']);
    expect(otherCookies).toEqual([[], []]);

    const [, p2, p3] = await Promise.all([Promise.resolve(page), ...otherContexts.map(context => context.newPage())]);
    for (const participant of [page, p2, p3]) {
      await participant.goto(origin);
      expect(await participant.evaluate(() => isSecureContext && !!navigator.mediaDevices)).toBe(true);
    }
    if (browser.browserType().name() === 'firefox') {
      const storage = await page.evaluate(() => {
        try {
          localStorage.setItem('project-option-probe', 'value');
          return 'writable';
        } catch (error) {
          return error instanceof Error || error instanceof DOMException ? error.name : 'unknown';
        }
      });
      console.log('R7_MEDIA_FIREFOX_PREF ' + JSON.stringify({ storage }));
      expect(storage).toBe('TypeError');
    }

    await p2.route(insecureUrl, route => route.fulfill({ contentType: 'text/html', body: workerDocument }));
    await p2.goto(insecureUrl);
    expect(await p2.evaluate(() => ({ secure: isSecureContext, capture: !!navigator.mediaDevices })))
      .toEqual({ secure: false, capture: false });
    const captureUnavailable = browser.browserType().name() === 'chromium' && info.project.name !== 'chromium'
      ? "Permission can't be granted in current context"
      : 'MediaDevicesUnavailable';
    await expect(confirmDevices(p2, true)).rejects.toThrow(captureUnavailable);
    await p2.goto(origin);

    const [audio, audiovisual] = await Promise.all([observeTracks(page), observeTracks(p2)]);
    try {
      await Promise.all([confirmDevices(page, false), confirmDevices(p2, true)]);
      const [p1Tracks, p2Tracks] = await Promise.all([trackStates(audio), trackStates(audiovisual)]);
      expect(p1Tracks).toEqual(expectedTracks(false));
      expect(p2Tracks).toEqual(expectedTracks(true));
      console.log('R7_MEDIA_TRACKS ' + JSON.stringify({
        project: info.project.name, contexts: contexts.length, insecureCapture: 'rejected', p1Tracks, p2Tracks,
      }));
    } finally {
      await Promise.all([audio.dispose(), audiovisual.dispose()]);
    }
  } finally {
    await Promise.all(otherContexts.map(context => context.close()));
  }
});

worker('stops native tracks delivered after the acquisition deadline', async ({ page, origin }, info) => {
  await page.goto(origin);
  const late = await observeTracks(page, true);
  try {
    await expect(confirmDevices(page, true)).rejects.toThrow('MediaAcquisitionTimeout');
    await expect.poll(() => trackStates(late)).toEqual(expectedTracks(true));
    console.log('R7_MEDIA_LATE_TRACKS ' + JSON.stringify({ project: info.project.name, tracks: await trackStates(late) }));
  } finally {
    await late.dispose();
  }
});


worker('VIDEO-BASELINE waits for playing video in the same participant tile', async ({ browser, page, origin }, info) => {
  const group = 'Synthetic call';
  const peer = 'Synthetic peer';
  const peerName = process.env.R7_USER2_FULL_NAME;
  const tileId = 'participant-p2';
  const context = await browser.newContext();
  const restores: (() => Promise<void>)[] = [];
  try {
    process.env.R7_USER2_FULL_NAME = peer;
    const secondPage = await context.newPage();
    await page.goto(origin);
    await page.setContent(`<section id="callingview">
      <h1>${group}</h1>
      <div id="js-conference-video" class="conference-window__container--mosaic-video">
        <div id="${tileId}" class="conference-participant"><span>${peer}</span></div>
      </div>
      <strong class="js-conference-participants-count">2</strong>
      <button id="show-video">Start playback</button>
    </section>`);
    await secondPage.setContent(`<section id="callingview"><h1>${group}</h1>
      <button class="js-tools-camera" onclick="this.classList.toggle('conference-tools__link--camera')">Camera</button>
      <button class="js-tools-microphone" onclick="this.classList.toggle('conference-tools__link--microphone')">Microphone</button>
    </section>`);
    const first = conference(page, group);
    const second = conference(secondPage, group);
    const fixture = { first, second, secondPage, group, restore: (action: () => Promise<void>) => restores.push(action) };
    const tile = first.grid.locator('#' + tileId);
    await expect(tile.getByText(peer, { exact: true })).toBeVisible();
    await expect(tile.locator('video')).toHaveCount(0);
    await expect(prepareMedia(fixture)).rejects.toThrow('П1 получил активное видео П2');
    expect(await first.tileVisible(tileId)).toBe(true);
    expect(await remoteVideo(first.grid, tileId)).toBe(false);

    await confirmDevices(page, true);
    const capture = await page.evaluateHandle(() => navigator.mediaDevices.getUserMedia({ audio: true, video: true }));
    try {
      await capture.evaluate((stream, tileId) => {
        const video = document.createElement('video');
        video.id = tileId + '-video';
        video.muted = true;
        video.defaultMuted = true;
        video.playsInline = true;
        video.width = 320;
        video.height = 240;
        video.controls = true;
        document.getElementById(tileId)!.append(video);
        video.srcObject = stream;
        document.getElementById('show-video')!.addEventListener('click', () => {
          void video.play();
        }, { once: true });
      }, tileId);
      await page.bringToFront();
      const [preparedTile] = await Promise.all([prepareMedia(fixture), page.getByRole('button', { name: 'Start playback' }).click()]);
      expect(preparedTile).toBe(tileId);
      const video = tile.locator('video');
      await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).currentTime)).toBeGreaterThan(0);
      expect(await remoteVideo(first.grid, tileId)).toBe(true);
      const playback = await video.evaluate(element => {
        const { videoWidth, videoHeight, readyState, currentTime } = element as HTMLVideoElement;
        return { videoWidth, videoHeight, readyState, currentTime };
      });

      await second.setMedia('camera', false);
      await second.setMedia('microphone', false);
      await capture.evaluate(stream => stream.getTracks().forEach(track => track.stop()));
      await video.evaluate(element => (element as HTMLVideoElement).pause());
      await expect.poll(() => remoteVideo(first.grid, tileId)).toBe(false);
      expect(await first.tileVisible(tileId)).toBe(true);
      await expect(first.connected).toHaveText('2');
      console.log('R7_MEDIA_VIDEO_BASELINE ' + JSON.stringify({ project: info.project.name, states: ['name-only rejected', 'playing', 'stopped and visible'], playback, participants: 2 }));
    } finally {
      await capture.evaluate(stream => stream.getTracks().forEach(track => track.stop()));
      await capture.dispose();
    }
  } finally {
    try {
      for (const restore of restores.reverse()) await restore();
    } finally {
      if (peerName === undefined) delete process.env.R7_USER2_FULL_NAME;
      else process.env.R7_USER2_FULL_NAME = peerName;
      await context.close();
    }
  }
});
