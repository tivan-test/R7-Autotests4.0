export type NativeNode = {
  type: string; text?: string; content?: NativeNode[]; attrs?: { src?: string; alt?: string; level?: number };
  marks?: { type: string; attrs?: { href: string } }[];
};
export function readNativeMarkdown(node: NativeNode): string {
  const children = (node.content ?? []).map(readNativeMarkdown);
  switch (node.type) {
    case 'doc': return children.join('\n\n');
    case 'bulletList': return children.join('\n');
    case 'listItem': return '- ' + children.join('\n');
    case 'heading': return '#'.repeat(node.attrs!.level!) + ' ' + children.join('');
    case 'paragraph': return children.join('');
    case 'hardBreak': return '\n';
    case 'componentResizableImage': return `![${node.attrs!.alt}](${node.attrs!.src})`;
    case 'text': return (node.marks ?? []).reduce((s, mark) => mark.type === 'bold' ? `**${s}**` : `[${s}](${mark.attrs!.href})`, node.text!);
    default: throw Error('Unexpected fixture node: ' + node.type);
  }
}
