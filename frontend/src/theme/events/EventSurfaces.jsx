import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';

export function EventInterior({ theme }) {
  return (
    <div className="event-interior">
      <div className="event-interior__inner">
        <span className="event-occasion">{theme.name}</span>
        <nav aria-label="Practice shortcuts" className="event-interior__links">
          <Link to="/pte-academic">PTE Academic</Link>
          <Link to="/pte-core">PTE Core</Link>
          <Link to="/pricing">Plans <ArrowUpRight aria-hidden="true" /></Link>
        </nav>
      </div>
    </div>
  );
}

export function EventWorkspace({ theme, title, subtitle, children, preview = false }) {
  const Heading = preview ? 'h2' : 'h1';
  return (
    <section className="event-workspace" data-event-workspace-preview={preview ? '' : undefined} aria-label={title}>
      <div className="event-workspace__art" aria-hidden="true">
        <img src={theme.eventDesign.scene} alt="" decoding="async" />
      </div>
      <div className="event-workspace__copy">
        <p className="event-occasion">{theme.name}</p>
        <Heading>{title}</Heading>
        {subtitle && <p className="event-workspace__summary">{subtitle}</p>}
        {children && <div className="event-workspace__actions">{children}</div>}
      </div>
    </section>
  );
}
