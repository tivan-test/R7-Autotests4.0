// Passed to Locator.evaluateAll, so the text and its visibility come from the live DOM.
export function readVisibleTexts(elements: Element[], excludedSelector?: string) {
  return elements.map(element => {
    const nodes = document.createTreeWalker(element, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, node =>
      node instanceof Element && excludedSelector && node.matches(excludedSelector)
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    );
    const range = document.createRange();
    const parts: string[] = [];
    for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
      const child = node;
      const lineBreak = child instanceof HTMLBRElement;
      if (!lineBreak && child.nodeType !== Node.TEXT_NODE) continue;
      const owner = lineBreak ? child : child.parentElement;
      if (!owner?.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      if (lineBreak) {
        parts.push('\n');
      } else {
        range.selectNodeContents(child);
        if (Array.from(range.getClientRects()).some(rect => rect.width > 0 && rect.height > 0)) {
          parts.push(child.textContent ?? '');
        }
      }
    }
    return parts.join('');
  });
}
