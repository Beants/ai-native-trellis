import { useEffect, useId, useState } from 'react';
import mermaid from 'mermaid';

mermaid.initialize({ startOnLoad: false });

export function MermaidBlock({ code }: { code: string }) {
  const id = useId().replace(/[:]/g, '_');
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    mermaid
      .render(`mermaid-${id}`, code)
      .then(({ svg }) => {
        if (!cancelled) setSvg(svg);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [id, code]);

  if (failed) {
    return (
      <div className="mermaid">
        <pre className="text-xs overflow-auto bg-neutral-50 p-2 rounded">{code}</pre>
      </div>
    );
  }

  return (
    <div
      className="mermaid"
      data-testid={`mermaid-${id}`}
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    >
      {!svg && <pre className="text-xs overflow-auto bg-neutral-50 p-2 rounded">{code}</pre>}
    </div>
  );
}
