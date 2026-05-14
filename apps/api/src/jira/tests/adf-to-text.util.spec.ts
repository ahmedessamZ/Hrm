import { adfToText } from '../utils/adf-to-text.util';

const para = (text: string) => ({
  type: 'paragraph',
  content: [{ type: 'text', text }],
});

describe('adfToText', () => {
  it('returns null for null / undefined / non-object input', () => {
    expect(adfToText(null)).toBeNull();
    expect(adfToText(undefined)).toBeNull();
    expect(adfToText('plain string')).toBeNull();
  });

  it('returns null for empty doc', () => {
    expect(adfToText({ type: 'doc', version: 1, content: [] })).toBeNull();
  });

  it('flattens a single paragraph', () => {
    const adf = { type: 'doc', version: 1, content: [para('Hello world.')] };
    expect(adfToText(adf)).toBe('Hello world.');
  });

  it('joins multiple paragraphs with a blank line', () => {
    const adf = {
      type: 'doc',
      version: 1,
      content: [para('First.'), para('Second.')],
    };
    expect(adfToText(adf)).toBe('First.\n\nSecond.');
  });

  it('treats heading as plain text + blank line (level dropped)', () => {
    const adf = {
      type: 'doc',
      version: 1,
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Section A' }] },
        para('Body text.'),
      ],
    };
    expect(adfToText(adf)).toBe('Section A\n\nBody text.');
  });

  it('renders a link mark as "text (href)"', () => {
    const adf = {
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'click here',
              marks: [{ type: 'link', attrs: { href: 'https://example.com' } }],
            },
          ],
        },
      ],
    };
    expect(adfToText(adf)).toBe('click here (https://example.com)');
  });

  it('renders hardBreak as a newline within a paragraph', () => {
    const adf = {
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Line 1' },
            { type: 'hardBreak' },
            { type: 'text', text: 'Line 2' },
          ],
        },
      ],
    };
    expect(adfToText(adf)).toBe('Line 1\nLine 2');
  });

  it('renders a bulletList with two items', () => {
    const adf = {
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'bulletList',
          content: [
            { type: 'listItem', content: [para('Item one')] },
            { type: 'listItem', content: [para('Item two')] },
          ],
        },
      ],
    };
    expect(adfToText(adf)).toBe('- Item one\n- Item two');
  });

  it('renders an orderedList with numbered prefixes', () => {
    const adf = {
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'orderedList',
          content: [
            { type: 'listItem', content: [para('Alpha')] },
            { type: 'listItem', content: [para('Beta')] },
            { type: 'listItem', content: [para('Gamma')] },
          ],
        },
      ],
    };
    expect(adfToText(adf)).toBe('1. Alpha\n2. Beta\n3. Gamma');
  });

  it('renders a codeBlock with triple-backtick fences', () => {
    const adf = {
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'codeBlock',
          attrs: { language: 'typescript' },
          content: [{ type: 'text', text: 'const x = 1;' }],
        },
      ],
    };
    expect(adfToText(adf)).toBe('```\nconst x = 1;\n```');
  });

  it('skips unknown node types but recurses into their content', () => {
    const adf = {
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'panel', // unknown
          attrs: { panelType: 'info' },
          content: [para('Inside a panel.')],
        },
      ],
    };
    expect(adfToText(adf)).toBe('Inside a panel.');
  });

  it('drops non-link marks (e.g. strong/em)', () => {
    const adf = {
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'bold word', marks: [{ type: 'strong' }] },
          ],
        },
      ],
    };
    expect(adfToText(adf)).toBe('bold word');
  });

  it('combines link and strong marks: link wins (text + href)', () => {
    const adf = {
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'link',
              marks: [{ type: 'strong' }, { type: 'link', attrs: { href: 'https://x.io' } }],
            },
          ],
        },
      ],
    };
    expect(adfToText(adf)).toBe('link (https://x.io)');
  });

  it('collapses runs of more than 2 newlines to exactly 2', () => {
    const adf = {
      type: 'doc',
      version: 1,
      content: [para('A'), para('B'), para('C')],
    };
    const result = adfToText(adf)!;
    // Should be "A\n\nB\n\nC", never more than two newlines in a row.
    expect(/\n{3,}/.test(result)).toBe(false);
  });
});
