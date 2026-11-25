// Juxt's Markdown importer omits images. Its native document format stores a
// componentResizableImage block and its PNG in the same project document.
type Mark = { type: string; attrs?: { href: string } };
type Node = { type: string; text?: string; content?: Node[]; attrs?: Record<string, unknown>; marks?: Mark[] };
type Element = { type: string | symbol; props: { children?: (string | Element)[]; href?: string; src?: string; alt?: string } };

export function journalDocument(markdown: string): string {
  const root = Bun.markdown.react(markdown, {}, { autolinks: false }) as Element;
  function nodes(element: Element | string, marks: Mark[] = []): Node[] {
    if (typeof element === 'string') return element ? [{ type: 'text', text: element, marks }] : [];
    const { type, props } = element;
    if (type === 'img') {
      if (!props.src?.startsWith('data:image/png;base64,')) throw Error('Ожидалось вложение PNG из прогона.');
      return [{ type: 'componentResizableImage', attrs: { src: props.src, alt: props.alt, width: '100%', align: 'center' } }];
    }
    if (type === 'strong') marks = [...marks, { type: 'bold' }];
    if (type === 'a' && props.href) marks = [...marks, { type: 'link', attrs: { href: props.href } }];
    const content = (props.children ?? []).flatMap(child => nodes(child, marks));
    if (type === 'p' && content.length === 1 && content[0].type === 'componentResizableImage') return content;
    if (type === 'p') return [{ type: 'paragraph', content }];
    if (type === 'ul') return [{ type: 'bulletList', content }];
    if (type === 'li') {
      const blocks: Node[] = [];
      let inline: Node[] | undefined;
      for (const child of content) {
        if (child.type === 'text' || child.type === 'hardBreak') {
          if (!inline) {
            inline = [];
            blocks.push({ type: 'paragraph', content: inline });
          }
          inline.push(child);
        } else {
          blocks.push(child);
          inline = undefined;
        }
      }
      if (blocks[0]?.type !== 'paragraph') blocks.unshift({ type: 'paragraph', content: [] });
      return [{ type: 'listItem', content: blocks }];
    }
    if (type === 'h2' || type === 'h3') return [{ type: 'heading', attrs: { level: Number(type.slice(1)) }, content }];
    if (type === 'br') return [{ type: 'hardBreak' }];
    return content;
  }
  return JSON.stringify({ type: 'doc', content: nodes(root) });
}
