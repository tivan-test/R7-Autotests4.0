import { expect, type Locator } from '@playwright/test';

function watchAppearance(root: Locator, selector: string, text?: string, inDocument = false) {
  return root.evaluateHandle((scope, { selector, text, inDocument }) => {
    const element = inDocument ? scope.ownerDocument.body : scope;
    const matches = (candidate: Element) => candidate.matches(selector) && (text === undefined
      || (candidate.textContent?.trim() === text && candidate.checkVisibility({ visibilityProperty: true })));
    const present = () => Array.from(element.querySelectorAll(selector)).some(matches);
    let seen = present();
    const observer = new MutationObserver(records => {
      seen ||= present() || records.some(record => Array.from(record.addedNodes).some(node =>
        node instanceof Element && (matches(node) || Array.from(node.querySelectorAll(selector)).some(matches))));
    });
    observer.observe(element, { childList: true, subtree: true, attributes: true, characterData: true });
    return { seen: () => seen || present(), stop: () => observer.disconnect() };
  }, { selector, text, inDocument });
}

export async function observeCallReactionAttempt(senderCall: Locator, recipientCall: Locator, senderName: string) {
  // Техдолг: .js-tools-reactions; проверен: уникален и работает; ConferenceHeaderView управляет отправкой реакций.
  const action = senderCall.locator('.js-tools-reactions').filter({ visible: true });
  // Техдолг: .reactions-panel-container; проверен: ConferenceHeaderView добавляет панель в document.body.
  const [palette, recipientReaction] = await Promise.all([
    watchAppearance(senderCall, '.reactions-panel-container', undefined, true),
    watchAppearance(recipientCall, '[data-testid="reaction-nameplate"]', senderName),
  ]);
  try {
    expect(await palette.evaluate(probe => probe.seen())).toBe(false);
    expect(await recipientReaction.evaluate(probe => probe.seen())).toBe(false);
    const controls = await action.evaluateAll(elements => elements.map(element => {
      if (element.matches(':disabled')) return null;
      if (!element.classList.contains('conference-tools__link--disabled')) throw Error('Действие отправки реакции выглядит доступным.');
      const rect = element.getBoundingClientRect();
      const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
      const hit = document.elementFromPoint(x, y);
      const pointerDisabled = getComputedStyle(element).pointerEvents === 'none';
      const controlArea = element.parentElement;
      if (!hit || (!element.contains(hit) && !(pointerDisabled && controlArea?.contains(hit)))) {
        throw Error('Элемент реакции в звонке перекрыт.');
      }
      const keyboard = element instanceof HTMLElement && element.tabIndex >= 0
        && element.matches('[tabindex], button, input, select, textarea, a[href], summary, [contenteditable="true"]');
      return { x, y, keyboard };
    }));
    expect(controls, 'Ожидается одна видимая кнопка реакции в звонке').toHaveLength(1);
    const [control] = controls;
    if (control) {
      await senderCall.page().mouse.click(control.x, control.y);
      if (control.keyboard) {
        await action.press('Enter');
        await senderCall.page().keyboard.press('Space');
      }
    }
    // The watchers record even a panel or reaction that disappears during this observation.
    const [paletteAppeared, recipientReactionAppeared] = await Promise.all([palette, recipientReaction].map(handle => handle.evaluate(async probe => {
      await new Promise<void>(resolve => setTimeout(resolve, 1000));
      return probe.seen();
    })));
    return { paletteAppeared, recipientReactionAppeared };
  } finally {
    await Promise.all([palette, recipientReaction].map(async handle => {
      await handle.evaluate(probe => probe.stop());
      await handle.dispose();
    }));
  }
}
