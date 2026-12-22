import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight, BookOpen, ClipboardCheck, GraduationCap, Layers } from 'lucide-react';
import { useStoredAuthUser } from '../../hooks/useStoredAuthUser';
import { getDashboardHomePath } from '../../utils/auth';

const destinations = [
  { title: 'PTE Academic', description: 'Practice for study, work and migration.', to: '/pte-academic', Icon: GraduationCap },
  { title: 'PTE Core', description: 'Prepare for the Canadian immigration test.', to: '/pte-core', Icon: BookOpen },
  { title: 'Scored mock tests', description: 'Try exam-style practice under timed conditions.', to: '/pte-academic-mock-test', Icon: ClipboardCheck },
  { title: 'Compare plans', description: 'See what is included in each plan.', to: '/pricing', Icon: Layers },
];

function EventDestinations() {
  return (
    <section className="event-destinations" aria-labelledby="event-destinations-heading">
      <div className="event-destinations__heading">
        <h2 id="event-destinations-heading">Choose how you practice</h2>
      </div>
      <div className="event-destinations__grid">
        {destinations.map(({ title, description, to, Icon }) => (
          <Link to={to} className="event-destination" key={to}>
            <span className="event-destination__icon"><Icon aria-hidden="true" /></span>
            <span className="event-destination__text">
              <strong>{title}</strong>
              <span>{description}</span>
            </span>
            <ArrowRight aria-hidden="true" className="event-destination__arrow" />
          </Link>
        ))}
      </div>
    </section>
  );
}

export default function EventLandingPage({ theme, sections }) {
  const user = useStoredAuthUser();
  const { eventDesign: design, name } = theme;
  const primaryPath = user ? getDashboardHomePath(user) : '/signup';
  const primaryLabel = user ? 'Open dashboard' : 'Start practicing';
  const contentOrder = [design.leadSection, ...Object.keys(sections).filter((key) => key !== design.leadSection)];

  return (
    <div className="event-landing">
      <section className="event-stage" aria-labelledby="event-home-title">
        <div className="event-stage__shell">
          <div className="event-stage__scene" aria-hidden="true">
            <img src={design.scene} alt="" fetchPriority="high" decoding="async" />
          </div>
          <div className="event-stage__copy">
            <p className="event-stage__occasion">{name}</p>
            <h1 id="event-home-title">{design.headline}</h1>
            <p className="event-stage__intro">{design.introduction}</p>
            <div className="event-stage__actions">
              <Link to={primaryPath} className="event-action event-action--primary">
                {primaryLabel} <ArrowRight aria-hidden="true" />
              </Link>
              <a href="#event-destinations-heading" className="event-action event-action--outline">
                Explore PTE <ArrowDown aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </section>

      <EventDestinations />

      <div className="event-editorial">
        {contentOrder.map((section, index) => (
          <div className="event-editorial__section" data-event-section={section} key={section}>
            {sections[section]}
            {index === 1 && (
              <aside className="event-interlude" aria-label={name}>
                <div className="event-interlude__content">
                  <h2>{design.greeting}</h2>
                  <Link to={primaryPath} className="event-action event-action--primary">{primaryLabel} <ArrowRight aria-hidden="true" /></Link>
                </div>
                <img src={design.artwork} alt="" loading="lazy" decoding="async" />
              </aside>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
