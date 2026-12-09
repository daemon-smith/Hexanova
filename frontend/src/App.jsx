import AdminPanel from './components/AdminPanel.jsx';
import HeroArtwork from './components/HeroArtwork.jsx';
import ProjectSubmission from './components/ProjectSubmission.jsx';
import CompanyDashboard from './components/CompanyDashboard.jsx';
import InfoOfferPage from './components/InfoOfferPage.jsx';
import EventDetails, { eventStatus } from './components/EventDetails.jsx';
import ChallengesPage from './components/ChallengesPage.jsx';
import { useEffect, useMemo, useState } from 'react';
import catalog from '../../data/catalog.json';
import Icon from './components/Icon.jsx';
import Modal from './components/Modal.jsx';
import AuthForm from './components/AuthForm.jsx';
import { api } from './lib/api.js';
import { filterChallenges, filterEvents, formatPrize } from './lib/catalog.js';

const steps = [
  { icon: 'brief', title: '1. Companies post briefs', description: 'Sponsors publish real projects, specify occupation and education requirements, and lock in the prize pool.' },
  { icon: 'award', title: '2. Winners continue the work', description: 'The winning participant claims the prize pool and transitions directly into continuing the project with the sponsoring team.' },
  { icon: 'screen', title: '3. Every entry connects with a real application', description: 'Participants can receive recommendation letters to strengthen their portfolio.' },
];
const tabs = ['All', 'Hackathons', 'Events', 'Webinars'];

function ChallengeCard({ challenge, onOpen }) {
  return <article className="challenge-card">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="category-tag">{challenge.category}</span>
      <span className="prize">{formatPrize(challenge.prize)} MMK <span className="ml-1 text-muted">Pool</span></span>
    </div>
    <h3 className="mt-5 text-xl font-semibold leading-snug tracking-tight">{challenge.title}</h3>
    <p className="mt-2 text-sm text-muted">{challenge.company} <span className="mx-1">·</span> Req: {challenge.requirements}</p>
    <p className="mt-5 flex-1 text-sm leading-relaxed text-muted">{challenge.description}</p>
    <div className="mt-6 flex items-center justify-between gap-3 border-t border-dashed border-[#c9c2bc] pt-4">
      <span className="flex items-center gap-1.5 text-xs text-muted"><Icon name="clock" width="14" height="14" />{challenge.daysLeft > 0 ? `${challenge.daysLeft} ${challenge.daysLeft === 1 ? 'day' : 'days'} left` : 'Closed'}</span>
      <button className="button-primary button-small" onClick={() => onOpen(challenge)}>View Brief</button>
    </div>
  </article>;
}

function EventCard({ event, onOpen }) {
  return <article className="event-card">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="event-tag">{event.category}</span>
      <span className="text-xs text-muted">{event.date}</span>
    </div>
    {event.external && <p className="mt-3 text-xs text-brown">{eventStatus(event)}</p>}<h3 className="mt-4 text-lg font-semibold leading-snug tracking-tight">{event.title}</h3>
    <p className="mt-3 flex-1 text-sm leading-relaxed text-muted">{event.description}</p>
    <button className="detail-link mt-6 self-start" onClick={() => onOpen(event)}>View detail</button>
  </article>;
}

function ParticipationForm({ challenge, onComplete }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      await api(`/challenges/${challenge.id}/applications`, { method: 'POST', body: Object.fromEntries(new FormData(event.currentTarget)) });
      onComplete();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <form className="mt-6 grid gap-4 border-t border-line pt-6" onSubmit={submit}>
    <h3 className="font-semibold">Your application</h3>
    <p className="text-sm text-muted">The challenge organiser can review your name, portfolio link, and application message.</p>
    <label className="field-label">Portfolio or project link<input name="portfolioUrl" type="url" placeholder="https://your-portfolio.com" required maxLength={2048} /></label>
    <label className="field-label">Tell the team about yourself<textarea name="motivation" rows={4} minLength={20} maxLength={2000} placeholder="Share your relevant experience and why this project interests you." required /><span className="text-xs font-normal text-muted">20–2,000 characters</span></label>
    {error && <p role="alert" className="error-message">{error}</p>}
    <button className="button-primary" disabled={busy}>{busy ? 'Submitting…' : 'Submit application'}</button>
  </form>;
}

function AccountPanel({ user, onLogout }) {
  const [activity, setActivity] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('/me/activity').then(setActivity).catch((err) => setError(err.message)); }, []);
  async function logout() {
    setBusy(true);
    try { await api('/auth/logout', { method: 'POST' }); onLogout(); }
    catch (err) { setError(err.message); setBusy(false); }
  }
  return <div className="mt-5">
    <p className="font-medium">{user.name}</p><p className="mt-1 text-sm text-muted">{user.email}</p>
    {error && <p role="alert" className="error-message mt-4">{error}</p>}
    {!activity && !error && <p className="mt-6 text-sm text-muted">Loading your activity…</p>}
    {activity && <div className="my-6 grid gap-6">
      <div><h3 className="mb-3 font-semibold">Challenge applications</h3>{activity.applications.length ? <ul className="grid gap-2">{activity.applications.map((item) => <li key={item.id} className="rounded-xl bg-canvas p-4 text-sm"><strong className="block">{item.title}</strong><span className="mt-1 block capitalize text-muted">{item.status}</span>{user.role === 'member' && <ProjectSubmission item={item} onSaved={async () => setActivity(await api('/me/activity'))} />}</li>)}</ul> : <p className="text-sm text-muted">No applications yet. Find a challenge that fits your skills.</p>}</div>
      <div><h3 className="mb-3 font-semibold">Event registrations</h3>{activity.events.length ? <ul className="grid gap-2">{activity.events.map((item) => <li key={item.id} className="rounded-xl bg-canvas p-4 text-sm"><strong className="block">{item.title}</strong><span className="mt-1 block text-muted">{item.date}</span></li>)}</ul> : <p className="text-sm text-muted">Your registered events will appear here.</p>}</div>
    </div>}
    <button className="button-secondary mt-5 w-full" onClick={logout} disabled={busy}>{busy ? 'Signing out…' : 'Sign out'}</button>
  </div>;
}

export default function App() {
  const [route, setRoute] = useState(window.location.hash);
  useEffect(() => {
    const update = () => { setRoute(window.location.hash); };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  const isChallengePage = route === '#skill-challenges';
  const isInfoPage = route === '#info-offer';
  const isDashboard = route === '#dashboard';
  useEffect(() => {
    setModal(null);
    if (isChallengePage || isInfoPage || isDashboard) window.scrollTo(0, 0);
    else if (route) requestAnimationFrame(() => document.getElementById(route.slice(1))?.scrollIntoView());
  }, [route, isChallengePage, isInfoPage, isDashboard]);
  const [challenges, setChallenges] = useState(catalog.challenges);
  const [events, setEvents] = useState(catalog.events);
  const [connection, setConnection] = useState('loading');
  const [user, setUser] = useState(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [modal, setModal] = useState(null);
  const [resumeModal, setResumeModal] = useState(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    let active = true;
    api('/session').then(async (session) => {
      if (!active) return;
      setUser(session.user);
      const [challengeData, eventData] = await Promise.all([api('/challenges'), api('/events')]);
      if (!active) return;
      setChallenges(challengeData.challenges); setEvents(eventData.events); setUser(session.user); setConnection('connected');
    }).catch(() => { if (active) setConnection('offline'); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 6500);
    return () => clearTimeout(timer);
  }, [notice]);

  const matchingChallenges = useMemo(() => filterChallenges(challenges, query), [challenges, query]);
  const visibleChallenges = matchingChallenges.slice(0, 6);
  const visibleEvents = useMemo(() => filterEvents(events, category).slice(0, 3), [events, category]);

  async function refreshListings() {
    const [challengeData, eventData] = await Promise.all([api('/challenges'), api('/events')]);
    setChallenges(challengeData.challenges);
    setEvents(eventData.events);
  }

  function openModal(next) { setActionError(''); setResumeModal(null); setModal(next); }
  function requireLogin() { setResumeModal(modal); setModal({ type: 'auth' }); }
  function authSuccess(nextUser) { setUser(nextUser); setModal(resumeModal); if (!resumeModal) window.location.hash = '#dashboard'; setResumeModal(null); setNotice(`Welcome, ${nextUser.name.split(' ')[0]}!`); }
  async function registerEvent(event) {
    if (!user) return requireLogin();
    setBusy(true); setActionError('');
    try {
      await api(`/events/${event.id}/registrations`, { method: 'POST' });
      setModal(null); setNotice('You’re registered. Find this event in your account.');
    } catch (err) { setActionError(err.message); }
    finally { setBusy(false); }
  }

  return <>
    <a className="skip-link" href="#main">Skip to content</a>
    <header className="site-header page-container">
      <div className="nav-shell">
        <a className="flex items-center gap-3" href="#home" aria-label="SkillUp home"><span className="brand-logo"><img src="/logo.jpg" width="52" height="52" alt="" /></span><span className="text-2xl font-semibold tracking-tight">SkillUp</span></a>
        <nav aria-label="Main navigation" className={`desktop-nav ${isChallengePage ? 'challenge-nav-active' : isInfoPage ? 'info-nav-active' : ''}`}><a href="#how-it-works">How It Works</a><a href="#skill-challenges">Skill Challenges</a><a href="#info-offer">Info Offer</a></nav>
        <div className="flex items-center gap-3 sm:gap-6"><button className="signin-button" onClick={() => user ? (window.location.hash = '#dashboard') : openModal({ type: 'auth' })}>{user ? <><Icon name="user" width="17" height="17" /><span className="max-w-24 truncate">Dashboard</span></> : 'Sign In'}</button><a className="button-primary nav-challenge" href="#skill-challenges">Challenge</a><button className="icon-button mobile-menu-button" aria-label={mobileMenu ? 'Close navigation' : 'Open navigation'} aria-expanded={mobileMenu} aria-controls="mobile-navigation" onClick={() => setMobileMenu(!mobileMenu)}><Icon name={mobileMenu ? 'close' : 'menu'} /></button></div>
      </div>
      {mobileMenu && <nav id="mobile-navigation" aria-label="Mobile navigation" className="mobile-nav">{[['How It Works', '#how-it-works'], ['Skill Challenges', '#skill-challenges'], ['Info Offer', '#info-offer']].map(([label, href]) => <a key={href} href={href} onClick={() => setMobileMenu(false)}>{label}</a>)}</nav>}
    </header>

    <main id="main">
      {isDashboard ? <div className="page-container py-12">
        <h1 className="section-title">Your Dashboard</h1>
        {connection === 'loading' ? <p className="mt-6">Loading your account...</p> : user ? <>
          <div className="mt-6 rounded-3xl bg-white p-6 sm:p-8"><AccountPanel key={user.id} user={user} onLogout={() => { setUser(null); window.location.hash = '#home'; }} /></div>
          {user.role === 'company' && <CompanyDashboard key={user.id} onDeleted={refreshListings} />}
          {user.role === 'admin' && <AdminPanel currentUserId={user.id} onPublished={refreshListings} />}
        </> : <div className="mt-6 rounded-3xl bg-white p-8"><p>Sign in to view your applications and account.</p><button className="button-primary mt-5" onClick={() => openModal({ type: 'auth' })}>Sign in</button></div>}
      </div> : isChallengePage ? <ChallengesPage challenges={challenges} onOpen={(item) => openModal({ type: 'challenge', item })} /> : isInfoPage ? <InfoOfferPage events={events} onOpen={(item) => openModal({ type: 'event', item })} /> : <>
      <section id="home" className="hero page-container">
        <div className="hero-content">
          <div className="hero-badges"><span className="hero-badge peach-badge">Verified Companies & Prize Pools</span><span className="hero-badge lilac-badge">Recommendation Letters</span></div>
          <h1>Where real company<br className="hidden sm:block" /> projects meet proven talent.</h1>
          <p className="hero-description">Companies post reviewed challenges with clear requirements and listed prize pools. Explore company projects alongside curated hackathons, engineering events, and webinars.</p>
          <a className="button-primary hero-cta" href="#skill-challenges">Explore Challenges</a>
        </div>
        <HeroArtwork />
      </section>

      <section id="how-it-works" className="section section-how">
        <div className="page-container">
          <h2 className="section-title">How SkillUp Works</h2>
          <p className="section-description">A transparent workflow built for both companies and challengers.</p>
          <div className="steps-grid">{steps.map((step) => <article className="step-card" key={step.icon}><span className="step-icon"><Icon name={step.icon} width="27" height="27" /></span><h3 className="mt-4 text-lg font-medium leading-snug">{step.title}</h3><p className="mt-3 text-sm leading-relaxed text-muted">{step.description}</p></article>)}</div>
        </div>
      </section>

      <section id="challenges" className="section section-challenges">
        <div className="page-container">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center"><h2 className="section-title">Featured Skill Challenges</h2><label className="search-field"><Icon name="search" width="17" height="17" /><span className="sr-only">Search challenge briefs</span><input type="search" placeholder="Search briefs…" value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
          <p aria-live="polite" className="section-description">Showing {visibleChallenges.length}{matchingChallenges.length > 6 ? ` of ${matchingChallenges.length}` : ''} open company {matchingChallenges.length === 1 ? 'challenge' : 'challenges'}</p>
          <div className="challenges-grid">{visibleChallenges.map((challenge) => <ChallengeCard key={challenge.id} challenge={challenge} onOpen={(item) => openModal({ type: 'challenge', item })} />)}</div>
          {!visibleChallenges.length && <div className="empty-state"><Icon name="search" width="28" height="28" /><h3>No matching challenges</h3><p>Try a role, company, or skill like “design” or “frontend”.</p><button className="button-secondary mt-4" onClick={() => setQuery('')}>Clear search</button></div>}
          <a className="button-secondary mt-8 inline-flex" href="#skill-challenges">View all challenges</a>
        </div>
      </section>

      <section id="home-info-offer" className="section section-events">
        <div className="page-container">
          <h2 className="section-title">Info Offer: Hackathons, Events & Webinars</h2>
          <div className="event-toolbar"><p className="section-description">Stay connected with upcoming engineering events, hackathons, and live webinars.</p><div className="filter-tabs" role="group" aria-label="Filter events">{tabs.map((tab) => <button key={tab} aria-pressed={category === tab} onClick={() => setCategory(tab)} className={category === tab ? 'filter-tab active' : 'filter-tab'}>{tab}</button>)}</div></div>
          <div className="events-grid" aria-live="polite">{visibleEvents.map((event) => <EventCard key={event.id} event={event} onOpen={(item) => openModal({ type: 'event', item })} />)}</div>
          {!visibleEvents.length && <p className="mt-8 text-sm text-muted" role="status">No offers in this category yet.</p>}
          <a className="button-secondary mt-8 inline-flex" href="#info-offer">View all offers</a>
        </div>
      </section>
      </>}
    </main>

    <footer className="border-t border-[#eaded4] py-6 text-center text-sm text-muted">
      <div className="page-container">© 2026 SkillUp</div>
    </footer>

    {connection === 'offline' && <div className="preview-notice" role="status">Design preview · Sample content is shown while the PHP API is offline.</div>}
    {notice && <div className="toast" role="status"><Icon name="check" /><span>{notice}</span><button aria-label="Dismiss notification" onClick={() => setNotice('')}><Icon name="close" width="16" height="16" /></button></div>}

    {modal?.type === 'auth' && <Modal key="auth" title="Your next chapter starts here." onClose={() => setModal(null)}><AuthForm onSuccess={authSuccess} /></Modal>}
    {modal?.type === 'account' && user && <Modal key="account" title="Your SkillUp account" onClose={() => setModal(null)}><AccountPanel user={user} onLogout={() => { setUser(null); setModal(null); setNotice('You’ve been signed out.'); }} /></Modal>}
    {modal?.type === 'challenge' && <Modal key={`challenge-${modal.item.id}`} title={modal.item.title} onClose={() => setModal(null)}>
      <div className="mt-5 flex flex-wrap gap-3"><span className="category-tag">{modal.item.category}</span><span className="category-tag">{formatPrize(modal.item.prize)} MMK Pool</span></div>
      <p className="mt-5 font-medium">{modal.item.company}</p><p className="mt-1 text-sm text-muted">{modal.item.requirements}</p>
      <p className="mt-5 text-sm leading-relaxed text-muted">{modal.item.description}</p>
      <h3 className="mt-6 font-semibold">What to prepare</h3><ul className="mt-3 grid gap-2">{modal.item.deliverables.map((item) => <li className="flex items-start gap-2 text-sm text-muted" key={item}><Icon name="check" className="mt-0.5 shrink-0 text-brown" width="16" height="16" />{item}</li>)}</ul>
      <div className="mt-5 flex flex-wrap gap-2">{modal.item.skills.map((skill) => <span className="rounded-full bg-canvas px-3 py-1 text-xs" key={skill}>{skill}</span>)}</div>
      {connection !== 'connected' ? <p className="mt-6 rounded-xl bg-canvas p-4 text-sm text-muted">This is a sample brief. Applications become available when the PHP API and database are connected.</p> : modal.item.daysLeft <= 0 ? <p className="mt-6 text-sm text-muted">Applications for this challenge have closed.</p> : user && user.role !== 'member' ? <p className="mt-6 text-sm text-muted">Only member accounts can participate in Skill Challenges.</p> : user ? <ParticipationForm challenge={modal.item} onComplete={() => { setModal(null); setNotice('Application submitted. You can track it in your account.'); }} /> : <button className="button-primary mt-7 w-full" onClick={requireLogin}>Sign in to apply</button>}
    </Modal>}
    {modal?.type === 'event' && <Modal key={`event-${modal.item.id}`} title={modal.item.title} onClose={() => setModal(null)}>
      <EventDetails event={modal.item} />
    </Modal>}
  </>;
}
