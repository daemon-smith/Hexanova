import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import OfferPoster from './OfferPoster.jsx';

const fieldNames = {
  imageUrl: 'Announcement image URL',
  category: 'Category', description: 'Description', requirements: 'Requirements',
  prize: 'Prize pool (MMK)', deadline: 'Application deadline', deliverables: 'Deliverables',
  skills: 'Skills', date: 'Event date', location: 'Location', details: 'Offer details', applicationUrl: 'Registration URL',
};

function ReviewActions({ disabled, onDecision }) {
  return <div className="mt-4 flex flex-wrap gap-3">
    <button className="button-primary" disabled={disabled} onClick={() => onDecision('approved')}>Approve</button>
    <button className="button-secondary" disabled={disabled} onClick={() => onDecision('rejected')}>Reject</button>
  </div>;
}

export default function CompanyReview({ onPublished }) {
  const [queue, setQueue] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    api('/admin/company-review').then((data) => { if (active) setQueue(data); })
      .catch((err) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, []);

  async function review(group, id, decision) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api(`/admin/company-review/${group}/${id}`, { method: 'POST', body: { decision } });
      setQueue((current) => ({ ...current, [group]: current[group].filter((entry) => String(entry.user_id ?? entry.id) !== String(id)) }));
      setNotice(result.message);
      if (group === 'posts' && decision === 'approved') {
        try { await onPublished(); }
        catch { setError('The post is published. Refresh to see the updated public listings.'); }
      }
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <div className="grid gap-6 [overflow-wrap:anywhere]">
    {error && <p className="error-message" role="alert">{error}</p>}
    {notice && <p className="text-sm text-brown" role="status">{notice}</p>}
    {!queue && !error && <p className="text-sm text-muted">Loading review queue…</p>}
    {queue && <>
      <section className="grid gap-3">
        <h3 className="text-lg font-semibold">Company verification</h3>
        {!queue.companies.length && <p className="text-sm text-muted">No companies waiting for review.</p>}
        {queue.companies.map((company) => <article key={company.user_id} className="rounded-xl bg-canvas p-4">
          <h4 className="font-medium">{company.company_name}</h4>
          <p className="my-2 text-sm text-muted">{company.email}</p>
          <a className="text-sm text-brown underline" href={company.website} target="_blank" rel="noreferrer">{company.website}</a>
          <ReviewActions disabled={busy} onDecision={(decision) => review('companies', company.user_id, decision)} />
        </article>)}
      </section>
      <section className="grid gap-3">
        <h3 className="text-lg font-semibold">Post review</h3>
        {!queue.posts.length && <p className="text-sm text-muted">No posts waiting for review.</p>}
        {queue.posts.map((post) => <article key={post.id} className="rounded-xl bg-canvas p-4">
          <h4 className="font-medium">{post.payload.title}</h4>
          {post.kind === 'offer' && post.payload.imageUrl && <OfferPoster event={post.payload} />}
          <p className="mt-1 text-sm text-muted">{post.company_name} · {post.kind === 'challenge' ? 'Skill Challenge' : 'Info Offer'}</p>
          <dl className="mt-3 grid gap-2 text-sm">
            {Object.entries(fieldNames).filter(([key]) => post.payload[key] != null).map(([key, label]) => <div key={key}>
              <dt className="font-medium">{label}</dt>
              <dd className="whitespace-pre-wrap">{Array.isArray(post.payload[key]) ? post.payload[key].join('\n') : post.payload[key]}</dd>
            </div>)}
          </dl>
          <ReviewActions disabled={busy} onDecision={(decision) => review('posts', post.id, decision)} />
        </article>)}
      </section>
    </>}
  </div>;
}
