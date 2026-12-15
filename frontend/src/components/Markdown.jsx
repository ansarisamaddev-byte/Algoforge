import { useEffect, useId, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { Link } from 'react-router-dom';
import { slugify, textOf } from '../lib/markdown';

function MermaidDiagram({ chart }) {
  const id = useId().replace(/:/g, '');
  const [theme, setTheme] = useState(() => (
    document.documentElement.classList.contains('dark') ? 'dark' : 'default'
  ));
  const [svg, setSvg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      setTheme(root.classList.contains('dark') ? 'dark' : 'default');
    });
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setSvg('');
    setError('');

    import('mermaid').then(({ default: mermaid }) => {
      if (cancelled) return;
      mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme });
      return mermaid.render(`mermaid-${id}`, chart).then(({ svg: renderedSvg }) => {
        if (!cancelled) setSvg(renderedSvg);
      });
    }).catch((renderError) => {
      if (!cancelled) setError(renderError instanceof Error ? renderError.message : String(renderError));
    });

    return () => {
      cancelled = true;
    };
  }, [chart, id, theme]);

  if (error) {
    return (
      <div className="my-6 border border-line bg-card p-4" role="alert">
        <p className="mb-3 text-sm text-forge">Diagram failed to render: {error}</p>
        <pre className="overflow-x-auto text-sm"><code>{chart}</code></pre>
      </div>
    );
  }

  return (
    <div
      className="my-6 overflow-x-auto border border-line bg-card p-4 [&_svg]:mx-auto [&_svg]:h-auto [&_svg]:max-w-full"
      aria-busy={!svg}
      aria-label="Mermaid diagram"
    >
      {svg
        ? <div dangerouslySetInnerHTML={{ __html: svg }} />
        : <p className="text-sm text-fg-3">Rendering diagram…</p>}
    </div>
  );
}

const heading = (Tag) =>
  function Heading({ children }) {
    return <Tag id={slugify(textOf(children))} className="scroll-mt-24">{children}</Tag>;
  };

const components = {
  h2: heading('h2'),
  h3: heading('h3'),
  a({ href = '', children }) {
    if (href.startsWith('/')) return <Link to={href}>{children}</Link>;
    const external = /^https?:/.test(href);
    return <a href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{children}</a>;
  },
  table: ({ children }) => <div className="overflow-x-auto"><table>{children}</table></div>,
  img: ({ src, alt }) => <img src={src} alt={alt || ''} loading="lazy" />,
  // Code blocks reuse the homepage terminal look.
  pre({ children }) {
    const code = Array.isArray(children) ? children[0] : children;
    const lang = /language-([\w-]+)/.exec(code?.props?.className || '')?.[1];
    if (lang === 'mermaid') {
      return <MermaidDiagram chart={String(code.props.children).trim()} />;
    }

    return (
      <div className="border border-line bg-card">
        <div className="bg-panel border-b border-line px-4 py-2 flex items-center justify-between font-mono text-xs text-fg-3">
          <span className="flex items-center gap-1.5" aria-hidden="true">
            <span className="w-2 h-2 bg-line" /><span className="w-2 h-2 bg-line" /><span className="w-2 h-2 bg-line" />
          </span>
          <span>{lang || 'text'}</span>
        </div>
        <pre className="overflow-x-auto p-4 text-[13px] leading-relaxed font-mono text-fg">{children}</pre>
      </div>
    );
  },
};

export default function Markdown({ children }) {
  return (
    <div className="article">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeHighlight, { detect: false, ignoreMissing: true }]]}
        components={components}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
