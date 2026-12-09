import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import Icon from './Icon.jsx';
import { formatPrize } from '../lib/catalog.js';

const categories = ['All Briefs', 'UI/UX Design', 'Frontend & Web', 'System and Backend', 'Full Stack'];

export default function ChallengesPage({ challenges, onOpen }) {
  const [category, setCategory] = useState('All Briefs');
  const [winners, setWinners] = useState([]);
  const [winnerError, setWinnerError] = useState('');
  useEffect(() => {
    let active = true;
    api('/winners').then((data) => { if (active) setWinners(data.winners); })
      .catch(() => { if (active) setWinnerError('Winner announcements could not be loaded. Please refresh to try again.'); });
    return () => { active = false; };
  }, []);
  const visible = challenges.filter((item) => category === 'All Briefs' || item.category === category);
  const ranked = [...challenges].sort((a, b) => b.prize - a.prize || a.daysLeft - b.daysLeft);
  return <div className="briefs-page page-container">
    <h1 className="section-title">{challenges.length} Active Skill Challenges</h1>
    <section className="my-8" aria-label="Winner announcements">
      <h2 className="text-xl font-semibold">Winner announcements</h2>
      {winnerError ? <p className="mt-3 text-sm text-muted" role="status">{winnerError}</p> : winners.length ? <div className="mt-4 grid gap-4 sm:grid-cols-2">{winners.map((item) => <article key={item.id} className="rounded-2xl bg-white p-6"><p className="font-semibold text-brown">Winner: {item.winner}</p><h3 className="mt-2 font-medium">{item.title}</h3><p className="mt-2 text-sm text-muted">{item.company}</p></article>)}</div> : <p className="mt-3 text-sm text-muted">No winners announced yet.</p>}
    </section>
    <p className="briefs-intro">Explore reviewed company briefs, compare prize pools, and find projects that match your skills.</p>
    <div className="briefs-filters" role="group" aria-label="Challenge category">{categories.map((item) => <button key={item} className={`filter-tab ${category === item ? 'active' : ''}`} aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}</div>
    <div className="briefs-layout">
      <div className="briefs-list" aria-live="polite">{visible.map((item) => <article className="brief-card" key={item.id}>
        <div className="flex flex-wrap items-start justify-between gap-4"><h2 className="text-lg font-semibold">{item.title}</h2><span className="prize font-mono">{formatPrize(item.prize)} MMK Pool</span></div>
        <p className="mt-4 flex items-center gap-2 text-sm text-muted"><Icon name="brief" width="16" height="16" />{item.company}</p>
        <div className="brief-qualifications"><span><Icon name="brief" />{item.requirements.split(' · ')[0]}</span><span><Icon name="user" />{item.requirements.split(' · ')[1] || 'Open to All'}</span><span><Icon name="award" />{item.continuation || 'Project continuation'}</span></div>
        <p className="brief-description">{item.description}</p>
        <div className="brief-card-bottom"><span className="text-xs text-muted">{item.daysLeft} days left</span><button className="button-primary button-small" onClick={() => onOpen(item)}>View Brief</button></div>
      </article>)}{!visible.length && <div className="empty-state"><h2>No open briefs in this category</h2><p>Check back for new opportunities.</p><button className="button-secondary mt-4" onClick={() => setCategory('All Briefs')}>Show all briefs</button></div>}</div>
      <aside className="briefs-sidebar"><h2 className="text-center text-lg font-semibold">Top Pool and Deadlines</h2><div className="mt-8 grid gap-6">{ranked.map((item) => <button key={item.id} className="ranked-brief" onClick={() => onOpen(item)}><span><strong>{item.title}</strong><span>{item.company} · {item.daysLeft} days left</span></span><span className="font-mono">{formatPrize(item.prize)} MMK</span></button>)}</div></aside>
    </div>
  </div>;
}
