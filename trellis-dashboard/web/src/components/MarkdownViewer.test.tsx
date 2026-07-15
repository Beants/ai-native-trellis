import { describe, it, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MarkdownViewer } from './MarkdownViewer';

describe('MarkdownViewer', () => {
  it('renders plain markdown heading and paragraph', () => {
    render(<MarkdownViewer content={'# Title\n\nbody text'} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Title');
    expect(screen.getByText('body text')).toBeInTheDocument();
  });

  it('renders GFM table as <table>', () => {
    const md = '| A | B |\n|---|---|\n| 1 | 2 |\n';
    const { container } = render(<MarkdownViewer content={md} />);
    expect(container.querySelector('table')).toBeInTheDocument();
    expect(container.querySelectorAll('th').length).toBe(2);
    expect(container.querySelectorAll('td').length).toBe(2);
  });

  it('renders mermaid code block into .mermaid container', async () => {
    const md = '```mermaid\ngraph LR\n  A --> B\n```\n';
    const { container } = render(<MarkdownViewer content={md} />);
    await waitFor(() => {
      expect(container.querySelector('.mermaid')).toBeInTheDocument();
    });
  });

  it('renders inline KaTeX formula with .katex class', async () => {
    const md = 'Inline $E = mc^2$ here';
    const { container } = render(<MarkdownViewer content={md} />);
    await waitFor(() => {
      expect(container.querySelector('.katex')).toBeInTheDocument();
    });
  });

  it('renders block KaTeX formula with .katex-display class', async () => {
    const md = '$$\n\\int_0^1 x^2 dx = \\frac{1}{3}\n$$';
    const { container } = render(<MarkdownViewer content={md} />);
    await waitFor(() => {
      expect(container.querySelector('.katex-display')).toBeInTheDocument();
    });
  });

  it('renders code block with hljs class via rehype-highlight', () => {
    const md = '```typescript\nconst x: number = 1;\n```';
    const { container } = render(<MarkdownViewer content={md} />);
    const code = container.querySelector('code');
    expect(code?.className).toMatch(/hljs/);
    expect(code?.className).toMatch(/language-typescript/);
  });

  it('does not use dangerouslySetInnerHTML on the viewer root', () => {
    const { container } = render(<MarkdownViewer content="# hi" />);
    const root = container.querySelector('[data-testid="markdown-viewer"]');
    expect(root?.hasAttribute('dangerouslySetInnerHTML')).toBe(false);
  });

  it('renders empty string without errors', () => {
    const { container } = render(<MarkdownViewer content="" />);
    expect(container.querySelector('[data-testid="markdown-viewer"]')).toBeInTheDocument();
  });
});
