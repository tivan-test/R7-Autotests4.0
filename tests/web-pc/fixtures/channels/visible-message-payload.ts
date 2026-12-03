import { type Locator } from '@playwright/test';
import { readVisibleTexts } from '../rendered-text';

export function readVisibleMessageTexts(fragments: Locator) {
  // MessageFragmentStatus adds these labels inside MessageFragmentText.
  const metadata = '[data-testid="message-status-send-time"], [data-testid="message-status-changed"]';
  return fragments.filter({ visible: true }).evaluateAll(readVisibleTexts, metadata);
}

// MessageFragmentText also renders message metadata. Match the sent text node and its visible range.
export function visiblePayload(fragment: Locator, payload: string) {
  return fragment.evaluate((root, expected) => {
    const nodes = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
      if (node.textContent?.trim() !== expected || !node.parentElement?.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      if (Array.from(range.getClientRects()).some(rect => rect.width > 0 && rect.height > 0)) return true;
    }
    return false;
  }, payload);
}
