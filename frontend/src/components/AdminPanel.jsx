import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import Modal from './Modal.jsx';
import EventDetails from './EventDetails.jsx';
import CompanyReview from './CompanyReview.jsx';

export default function AdminPanel({ currentUserId, onPublished }) {
  const [users, setUsers] = useState([]);
  const [events, setEvents] = useState([]);
  const [challenges, setChallenges] = useState([]);
  const [deletingPost, setDeletingPost] = useState(null);
  const [tab, setTab] = useState('offers');
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState({});
  const error = errors[tab];
  const [deleting, setDeleting] = useState(null);
  const [confirmEmail, setConfirmEmail] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  async function deletePost() {
    setBusy(true); setDeleteError('');
    try {
      await api(`/admin/${deletingPost.type}/${deletingPost.id}/delete`, { method: 'POST' });
      const update = deletingPost.type === 'challenges' ? setChallenges : setEvents;
      update((rows) => rows.filter((row) => row.id !== deletingPost.id));
      setDeletingPost(null); setNotice('Post permanently deleted.');
      try { await onPublished(); }
      catch { setNotice('Post deleted. Refresh to update public listings.'); }
    } catch (err) { setDeleteError(err.message); }
    finally { setBusy(false); }
  }
  async function deleteUser(event) {
    event.preventDefault(); setBusy(true); setDeleteError('');
    try {
      await api(`/admin/users/${deleting.id}/delete`, { method: 'POST', body: { confirmEmail } });
      setUsers((rows) => rows.filter((row) => row.id !== deleting.id));
      setNotice('Account permanently deleted.'); setDeleting(null);
    } catch (err) { setDeleteError(err.message); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    let active = true;
    const sections = [
      ['accounts', '/admin/users', 'users', setUsers],
      ['offers', '/admin/events', 'events', setEvents],
      ['challenges', '/admin/challenges', 'challenges', setChallenges],
    ];
    Promise.allSettled(sections.map(async ([key, path, field, update]) => {
      try {
        const data = await api(path);
        if (active) update(data[field]);
      } catch (err) {
        if (active) setErrors((current) => ({ ...current, [key]: err.message === 'Endpoint not found.'
          ? 'This section requires the latest backend update. Please contact the site administrator.' : err.message }));
      }
    })).then(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  return <section className="mt-10 rounded-3xl bg-white p-6 sm:p-8">
    <h2 className="text-2xl font-semibold">Administration</h2>
    <div className="my-5 flex flex-wrap gap-3"><button className="button-secondary" aria-pressed={tab === 'offers'} onClick={() => setTab('offers')}>Info Offers ({events.length})</button><button className="button-secondary" aria-pressed={tab === 'challenges'} onClick={() => setTab('challenges')}>Skill Challenges ({challenges.length})</button><button className="button-secondary" aria-pressed={tab === 'accounts'} onClick={() => setTab('accounts')}>Accounts ({users.length})</button><button className="button-secondary" aria-pressed={tab === 'review'} onClick={() => setTab('review')}>Company review</button></div>
    {error && <p className="error-message my-4" role="alert">{error}</p>}
    {notice && <p className="my-4 text-sm text-brown" role="status">{notice}</p>}
    {tab === 'review' ? <CompanyReview onPublished={async () => {
      const [offers, briefs] = await Promise.all([api('/admin/events'), api('/admin/challenges'), onPublished()]);
      setEvents(offers.events); setChallenges(briefs.challenges);
    }} /> : loading ? <p className="mt-5">Loading...</p> : !error && (tab === 'offers' ? <>
      <div className="grid gap-4">{events.map((event) => <article key={event.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-canvas p-4"><div><h3 className="font-medium">{event.title}</h3><p className="mt-2 text-sm text-muted">{event.category} | {event.published ? 'Published' : 'Hidden'}</p></div><div className="flex flex-wrap items-center gap-4"><button className="button-secondary" onClick={() => setSelected(event)}>View details</button><button className="text-sm text-red-700 underline" aria-label={`Delete ${event.title}`} onClick={() => { setDeletingPost({ ...event, type: 'events' }); setDeleteError(''); }}>Delete post</button></div></article>)}</div>
      {!events.length && <p className="text-sm text-muted">No offers available.</p>}
    </> : tab === 'challenges' ? <>
      <div className="grid gap-4">{challenges.map((post) => <article key={post.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-canvas p-4"><div><h3 className="font-medium">{post.title}</h3><p className="mt-2 text-sm text-muted">{post.company} · {post.category} · Deadline: {post.deadline}</p></div><button className="text-sm text-red-700 underline" aria-label={`Delete ${post.title}`} onClick={() => { setDeletingPost({ ...post, type: 'challenges' }); setDeleteError(''); }}>Delete post</button></article>)}</div>
      {!challenges.length && <p className="text-sm text-muted">No challenges available.</p>}
    </> : <>
      <p className="my-4 text-sm text-muted">Latest 500 accounts. Passwords are never displayed.</p>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{['Name', 'Email', 'Role', 'Created', 'Action'].map((label) => <th className="p-3" key={label}>{label}</th>)}</tr></thead><tbody>{users.map((user) => <tr key={user.id} className="border-t border-[#eaded4]"><td className="p-3">{user.name}</td><td className="p-3">{user.email}</td><td className="p-3">{user.role}</td><td className="p-3">{user.created_at}</td><td className="p-3">{user.role !== 'admin' && Number(user.id) !== Number(currentUserId) ? <button className="text-red-700 underline underline-offset-4" onClick={() => { setDeleting(user); setConfirmEmail(''); setDeleteError(''); }}>Delete permanently</button> : <span className="text-muted">Protected</span>}</td></tr>)}</tbody></table></div>
    </>)}
    {selected && <Modal title={selected.title} onClose={() => setSelected(null)}><EventDetails event={selected} /></Modal>}
    {deletingPost && <Modal title="Permanently delete post?" onClose={() => { if (!busy) setDeletingPost(null); }}>
      <p className="mt-5 text-sm leading-relaxed text-muted">This will permanently delete “{deletingPost.title}”, its company submission if present, and all related {deletingPost.type === 'challenges' ? 'applications' : 'registrations'}. This cannot be undone.</p>
      {deleteError && <p role="alert" className="error-message mt-4">{deleteError}</p>}
      <div className="mt-5 flex flex-wrap gap-3"><button className="rounded-full bg-red-700 px-5 py-3 text-sm text-white" disabled={busy} onClick={deletePost}>{busy ? 'Deleting...' : 'Permanently delete'}</button><button className="button-secondary" disabled={busy} onClick={() => setDeletingPost(null)}>Cancel</button></div>
    </Modal>}
    {deleting && <Modal title="Permanently delete account?" onClose={() => { if (!busy) setDeleting(null); }}>
      <p className="mt-5 text-sm leading-relaxed text-muted">This will permanently delete {deleting.name}'s account, challenge applications, and event registrations from the database. This cannot be undone.</p>
      <form className="mt-5 grid gap-4" onSubmit={deleteUser}>
        <label className="field-label">Type {deleting.email} to confirm<input type="email" value={confirmEmail} onChange={(event) => setConfirmEmail(event.target.value)} required autoComplete="off" /></label>
        {deleteError && <p className="error-message" role="alert">{deleteError}</p>}
        <div className="flex flex-wrap gap-3"><button className="rounded-full bg-red-700 px-5 py-3 text-sm text-white" disabled={busy || confirmEmail !== deleting.email}>{busy ? 'Deleting...' : 'Permanently delete'}</button><button type="button" className="button-secondary" disabled={busy} onClick={() => setDeleting(null)}>Cancel</button></div>
      </form>
    </Modal>}
  </section>;
}
