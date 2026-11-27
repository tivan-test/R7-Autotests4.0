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
      const header = Buffer.from(props.src.slice('data:image/png;base64,'.length, 'data:image/png;base64,'.length + 44), 'base64');
      const width = header.length >= 24 && header.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) &&
        header.toString('ascii', 12, 16) === 'IHDR' ? header.readUInt32BE(16) : 0;
      return [{ type: 'componentResizableImage', attrs: { src: props.src, alt: props.alt,
        width: width > 0 && width <= 100_000 ? `min(100%, ${width}px)` : '100%', align: 'center' } }];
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

// Serialize the small set of blocks emitted by the former Markdown text stage.
// Only used to recognize a closed text-only record before attaching its original PNGs.
export function initialDiffReadback(markdown:string):string | undefined {
  if (!/^(?:- Expected {1,}- \d+)\n\+ Received {1,}\+ \d+$/m.test(markdown)) return;
  function render(node:Node):string {
    const text=(node.content ?? []).map(render);
    switch(node.type) {
      case 'doc': return text.join('\n\n');
      case 'heading': return '#'.repeat(Number(node.attrs?.level))+' '+text.join('');
      case 'bulletList': return text.join('\n');
      case 'listItem': return '- '+text.join('\n');
      case 'paragraph': return text.join('');
      case 'hardBreak': return '\n';
      case 'text': return (node.marks ?? []).reduce((v,m)=>m.type==='bold' ? '**'+v+'**' : '['+v+']('+m.attrs?.href+')',node.text ?? '');
      default: throw Error('Неизвестный узел текстового журнала.');
    }
  }
  return render(JSON.parse(journalDocument(markdown)));
}
