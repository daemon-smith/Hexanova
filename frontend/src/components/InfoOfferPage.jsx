import { useMemo, useState } from 'react';
import Icon from './Icon.jsx';
import OfferPoster from './OfferPoster.jsx';
import { eventStatus } from './EventDetails.jsx';

export default function InfoOfferPage({ events, onOpen }) {
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const visible = useMemo(() => events.filter((event) =>
    (category === 'All' || event.category === category) &&
    `${event.title} ${event.location} ${event.description}`.toLowerCase().includes(query.trim().toLowerCase()),
  ), [events, category, query]);

  return <div className="page-container info-offer-page">
    <p className="text-sm font-medium text-brown">Discover. Connect. Grow.</p>
    <h1 className="section-title mt-3">Info Offer</h1>
    <p className="briefs-intro">Hackathons, events & opportunities for your next chapter.</p>
    <div className="info-page-toolbar">
      <div className="filter-tabs" role="group" aria-label="Filter opportunities">{['All', 'Hackathons', 'Events', 'Webinars'].map((tab) => <button key={tab} className={`filter-tab ${category === tab ? 'active' : ''}`} aria-pressed={category === tab} onClick={() => setCategory(tab)}>{tab}</button>)}</div>
      <label className="search-field"><Icon name="search" /><span className="sr-only">Search opportunities</span><input type="search" placeholder="Search events or locations…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    </div>
    <p className="mt-6 text-sm text-muted" aria-live="polite">Showing {visible.length} {visible.length === 1 ? 'opportunity' : 'opportunities'}</p>
    <div className="info-page-grid">{visible.map((event) => <article key={event.id} className="info-page-card">
      <OfferPoster event={event} />
      <div className="flex flex-wrap items-center justify-between gap-3"><span className="event-tag">{event.category}</span><span className="text-xs text-brown">{eventStatus(event)}</span></div>
      <h2 className="mt-6 text-2xl font-semibold leading-snug tracking-tight">{event.title}</h2>
      <p className="mt-4 text-sm font-medium">{event.date}</p>
      <p className="mt-2 text-sm text-muted">{event.location}</p>
      <p className="mt-5 flex-1 text-sm leading-relaxed text-muted">{event.description}</p>
      <div className="mt-7 flex items-center justify-between gap-3 border-t border-[#eaded4] pt-5"><span className="text-sm text-brown">{event.admission || 'Free admission'}</span><button className="button-primary button-small" onClick={() => onOpen(event)}>View details</button></div>
    </article>)}</div>
    {!visible.length && <div className="empty-state"><h2>No matching opportunities</h2><p>Try another category or search.</p><button className="button-secondary mt-4" onClick={() => { setCategory('All'); setQuery(''); }}>Show all opportunities</button></div>}
  </div>;
}
