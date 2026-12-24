import { useEffect, useRef, useState } from 'react';
import { CyanBarsLoader } from '../../../PTEDashboard/shared/CyanBarsLoader';
import { PUCK_BASE_PREVIEW_PARAM } from './puckEditorRoute';
import usePuckPreviewTheme from './usePuckPreviewTheme';

export default function BuiltInPagePreview({ path }) {
  const resizeObserver = useRef(null);
  const [previewDocument, setPreviewDocument] = useState();
  usePuckPreviewTheme(previewDocument);

  useEffect(() => () => resizeObserver.current?.disconnect(), []);

  function fitPage({ currentTarget: frame }) {
    resizeObserver.current?.disconnect();
    setPreviewDocument(frame.contentDocument);
    const body = frame.contentDocument?.body;
    if (!body) return;

    const resize = () => {
      const height = Math.ceil(body.getBoundingClientRect().height);
      if (height > 0) frame.style.height = `${height}px`;
    };
    resizeObserver.current = new ResizeObserver(resize);
    resizeObserver.current.observe(body);
    resize();
  }

  return (
    <details open className="border-b border-[var(--puck-color-border)] bg-[var(--puck-color-surface)] text-[color:var(--puck-color-text)]">
      <summary className="cursor-pointer bg-[var(--puck-color-surface-subtle)] px-5 py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--puck-color-focus-ring)]">
        Existing page <span className="ml-2 text-xs font-normal text-[color:var(--puck-color-text-muted)]">View only</span>
      </summary>
      {previewDocument === undefined && <CyanBarsLoader compact label="Loading existing public page content" />}
      <iframe
        src={`${path}?${PUCK_BASE_PREVIEW_PARAM}=1`}
        title="Existing public page content"
        onLoad={fitPage}
        className="block h-px w-full border-0"
      />
    </details>
  );
}
