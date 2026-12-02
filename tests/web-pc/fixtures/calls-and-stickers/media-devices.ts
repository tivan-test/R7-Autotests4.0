import { expect, type Page } from '@playwright/test';
import { diagnostic } from './diagnostic';

export async function confirmDevices(page: Page, video: boolean) {
  const context = page.context();
  // Juggler cannot grant camera or microphone. Firefox uses the media worker preferences.
  if (context.browser()?.browserType().name() !== 'firefox') {
    await context.grantPermissions(video ? ['camera', 'microphone'] : ['microphone'], { origin: new URL(page.url()).origin });
  }
  const devices = await page.evaluate(async video => {
    if (!navigator.mediaDevices) throw Error('MediaDevicesUnavailable');
    const probe = navigator.mediaDevices.getUserMedia({ audio: true, video }).then(stream => {
      const tracks = stream.getTracks();
      try {
        return tracks.filter(track => track.readyState === 'live').map(track => track.kind).sort();
      } finally {
        // The native request can resolve after the timeout, so release it here.
        tracks.forEach(track => track.stop());
      }
    });
    let timer: number | undefined;
    try {
      return await Promise.race([probe, new Promise<never>((_resolve, reject) => {
        timer = window.setTimeout(() => reject(Error('MediaAcquisitionTimeout')), 15_000);
      })]);
    } finally {
      window.clearTimeout(timer);
    }
  }, video).catch(async error => {
    await diagnostic(page, video ? 'media-p2' : 'media-p1', error);
    throw error;
  });
  expect(devices, 'Браузер получил тестовые медиапотоки').toEqual(video ? ['audio', 'video'] : ['audio']);
}
