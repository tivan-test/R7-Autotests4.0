import type { Page } from '@playwright/test';

// Диагностика только читает отображённое состояние. Записываем разрешённые признаки, без текста чатов, имен, URL или идентификаторов устройств.
export async function diagnostic(page: Page, point: string, error?: unknown) {
  if (process.env.R7_W05_DIAG !== '1') return;
  try {
    const state = await page.evaluate(async ({ own, peer }) => {
      const present = (node: Element) => node.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
        node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0;
      const visible = (selector: string) => [...document.querySelectorAll(selector)].filter(present);
      const labels = (node: Element) => {
        const value = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
        return { own: value === own, peer: value === peer };
      };
      const safeTitle = (node: Element) => {
        const title = node.getAttribute('data-spika-title') ?? '';
        return /^(Начать звонок(?: без модерации| с модерацией)?|Завершить звонок|Присоединиться к звонку)$/i.test(title) ? title : (title ? 'другое' : 'нет');
      };
      const picker = [...document.querySelectorAll('[data-testid="tabs"]')].find(t =>
        [...t.children].some(tab => tab.textContent?.trim() === 'Стикеры'))?.parentElement;
      const rolls = picker ? [...picker.querySelectorAll('*')].filter(n => n.scrollHeight > n.clientHeight + 25 && n.clientHeight > 0 && /auto|scroll/.test(getComputedStyle(n).overflowY)) : [];
      const headers = picker ? [...picker.querySelectorAll('*')].filter(n => !n.childElementCount && /^(MONSTER|PANDA)$/i.test(n.textContent?.trim() ?? '')) : [];
      const packs = picker ? [...picker.querySelectorAll('ul li')].filter(n => n.querySelector('img') && !n.querySelector('button')) : [];
      const maps = headers.map(header => {
        const r = header.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { pack: header.textContent?.trim().toUpperCase(), onScreen: hit === header || !!hit && header.contains(hit) };
      });
      const constraints: Record<string, string> = {};
      for (const perm of ['microphone', 'camera'] as const) {
        try { constraints[perm] = (await navigator.permissions.query({ name: perm as PermissionName })).state; }
        catch { constraints[perm] = 'unknown'; }
      }
      const devices = await navigator.mediaDevices?.enumerateDevices().then(list => list.map(device => device.kind)).catch(() => []);
      return {
        secure: isSecureContext, mediaApi: !!navigator.mediaDevices, constraints, devices,
        picker: { activeThumbnails: packs.map(li => li.classList.contains('active__DMDTY')), headers: maps,
          scroll: rolls.map(n => ({ top: Math.round(n.scrollTop), height: n.clientHeight, max: n.scrollHeight - n.clientHeight })) },
        header: visible('[data-testid="chat-main"] .js-item-link').map(safeTitle),
        call: visible('.calls-modal-wrapper').map(modal => ({
          names: [...modal.querySelectorAll('.calls-modal__name')].map(labels),
          outgoing: /Исходящий/i.test(modal.textContent ?? ''), incoming: /Входящий/i.test(modal.textContent ?? ''),
          matchesOutgoing: /Исходящий звонок/i.test(modal.textContent ?? ''),
          end: [...modal.querySelectorAll('.js-finish-call')].some(present),
          answer: [...modal.querySelectorAll('.js-start-audio-call')].some(present),
        })), conference: visible('#callingview').length,
        availableHangups: visible('.js-finish-call').length,
        anyModal: visible('[data-testid="modal"],.popup--confirmation').length,
      };
    }, { own: process.env.R7_USER1_FULL_NAME?.trim(), peer: process.env.R7_USER2_FULL_NAME?.trim() });
    const exception = error instanceof Error ? (error.message.match(/MediaAcquisitionTimeout|NotSupportedError|NotFoundError|NotAllowedError|NotReadableError|OverconstrainedError|SecurityError|TypeError/) ?? ['unspecified'])[0] : undefined;
    console.log('R7_W05_DIAG ' + JSON.stringify({ point, exception, state }));
  } catch { console.log('R7_W05_DIAG ' + JSON.stringify({ point, unavailable: true })); }
}

export function checkpoint(point: string) {
  if (process.env.R7_W05_DIAG === '1') console.log('R7_W05_DIAG ' + JSON.stringify({ point, state: {} }));
}
