import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import Modal from './Modal.jsx';

const challengeCategories = ['UI/UX Design', 'Frontend & Web', 'System and Backend', 'Full Stack'];
const offerCategories = ['Hackathons', 'Events', 'Webinars'];
const approvalLabels = { pending: 'Pending review', approved: 'Approved', rejected: 'Rejected' };

function PostForm({ kind, onSubmitted }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const challenge = kind === 'challenge';
  const categories = challenge ? challengeCategories : offerCategories;

  async function submit(event) {
    event.preventDefault();
    const body = { kind, ...Object.fromEntries(new FormData(event.currentTarget)) };
    setBusy(true);
    setError('');
    try {
      const result = await api('/company/submissions', { method: 'POST', body });
      await onSubmitted(result.message);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <form className="mt-6 grid max-w-2xl gap-4" onSubmit={submit}>
    <label className="field-label">Title<input name="title" required minLength={3} maxLength={200} /></label>
    <label className="field-label">Category<select name="category" defaultValue="" required><option value="" disabled>Select a category</option>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
    <label className="field-label">Description<textarea name="description" rows={3} required minLength={10} maxLength={2000} /></label>
    {challenge ? <>
      <label className="field-label">Requirements<input name="requirements" required minLength={2} maxLength={255} /></label>
      <label className="field-label">Prize pool (MMK)<input name="prize" type="number" required min={1} max={4294967295} step={1} /></label>
      <label className="field-label">Application deadline<input name="deadline" type="date" required /></label>
      <label className="field-label">Deliverables (one per line)<textarea name="deliverables" rows={3} required maxLength={800} /></label>
      <label className="field-label">Skills (one per line)<textarea name="skills" rows={3} required maxLength={800} /></label>
    </> : <>
      <label className="field-label">Event date<input name="date" type="date" required /></label>
      <label className="field-label">Location or online platform<input name="location" required minLength={2} maxLength={255} /></label>
      <label className="field-label">Offer details<textarea name="details" rows={5} required minLength={10} maxLength={2500} /></label>
      <label className="field-label">Registration link (optional)<input name="applicationUrl" type="url" maxLength={2048} /></label>
    </>}
    {error && <p role="alert" className="error-message">{error}</p>}
    <button disabled={busy} className="button-primary justify-self-start">{busy ? 'Submitting…' : 'Submit for review'}</button>
  </form>;
}

export default function CompanyDashboard({ onDeleted }) {
  const [dashboard, setDashboard] = useState(null);
  const [kind, setKind] = useState('challenge');
  const [formVersion, setFormVersion] = useState(0);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  async function deletePost() {
    setDeleteBusy(true); setDeleteError('');
    try {
      const result = await api(`/company/submissions/${deleting.id}/delete`, { method: 'POST' });
      setDeleting(null); setNotice(result.message);
      try {
        setDashboard(await api('/company/dashboard'));
        await onDeleted?.();
        setError('');
      } catch { setError('The post was deleted. Refresh to update your listings.'); }
    } catch (err) { setDeleteError(err.message); }
    finally { setDeleteBusy(false); }
  }

  useEffect(() => {
    let active = true;
    api('/company/dashboard').then((data) => { if (active) setDashboard(data); })
      .catch((err) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, []);

  async function onSubmitted(message) {
    setNotice(message);
    setFormVersion((version) => version + 1);
    try { setDashboard(await api('/company/dashboard')); setError(''); }
    catch { setError('The post was submitted. Refresh to update your submissions.'); }
  }

  return <section className="mt-10 grid gap-7 rounded-3xl bg-white p-6 sm:p-8">
    <h2 className="text-2xl font-semibold">Company Dashboard</h2>
    {error && <p role="alert" className="error-message">{error}</p>}
    {notice && <p role="status" className="text-sm text-brown">{notice}</p>}
    {!dashboard && !error && <p className="text-sm text-muted">Loading your company…</p>}
    {dashboard && <>
      <div className="rounded-xl bg-canvas p-4">
        <p className="font-semibold">{dashboard.profile.company_name}</p>
        <p className="mt-1 text-sm text-muted">Company verification: {approvalLabels[dashboard.profile.status]}</p>
        {dashboard.profile.status === 'pending' && <p className="mt-2 text-sm">You can submit posts after an admin verifies your company.</p>}
        {dashboard.profile.status === 'rejected' && <p className="mt-2 text-sm">Contact the site administrator about your company verification.</p>}
      </div>
      {dashboard.profile.status === 'approved' && <>
        <section>
          <h3 className="text-xl font-semibold">Submit a post</h3>
          <label className="field-label mt-4 max-w-xs">Post type<select value={kind} onChange={(event) => setKind(event.target.value)}><option value="challenge">Skill Challenge</option><option value="offer">Info Offer</option></select></label>
          <PostForm key={`${kind}-${formVersion}`} kind={kind} onSubmitted={onSubmitted} />
        </section>
        <section className="grid gap-3">
          <h3 className="text-xl font-semibold">Your submissions</h3>
          {!dashboard.posts.length && <p className="text-sm text-muted">No submissions yet.</p>}
          {dashboard.posts.map((post) => <div key={post.id} className="rounded-xl bg-canvas p-4"><p className="font-medium break-words">{post.title}</p><p className="mt-1 text-sm text-muted">{post.kind === 'challenge' ? 'Skill Challenge' : 'Info Offer'} · {post.status === 'approved' ? 'Published' : approvalLabels[post.status]}</p><button className="mt-3 text-sm text-red-700 underline underline-offset-4" onClick={() => { setDeleting(post); setDeleteError(''); }}>Delete post<span className="sr-only">: {post.title}</span></button></div>)}
        </section>
        <section className="grid gap-3">
          <h3 className="text-xl font-semibold">Challenge applications</h3>
          {!dashboard.applications.length && <p className="text-sm text-muted">No applications yet.</p>}
          {dashboard.applications.map((item) => <article key={item.id} className="rounded-xl bg-canvas p-4 [overflow-wrap:anywhere]">
            <h4 className="font-medium">{item.name} · {item.title}</h4>
            <p className="my-2 whitespace-pre-wrap text-sm">{item.motivation}</p>
            {/^https?:\/\//i.test(item.portfolio_url) && <a className="text-sm text-brown underline" href={item.portfolio_url} target="_blank" rel="noreferrer">Open portfolio</a>}
          </article>)}
        </section>
      </>}
    </>}
    {deleting && <Modal title="Permanently delete post?" onClose={() => { if (!deleteBusy) setDeleting(null); }}>
      <p className="mt-5 text-sm leading-relaxed text-muted">This will permanently delete “{deleting.title}”{deleting.status === 'approved' ? ` from the public listings, along with all related ${deleting.kind === 'challenge' ? 'applications' : 'registrations'}` : ' from your submissions'}. This cannot be undone.</p>
      {deleteError && <p role="alert" className="error-message mt-4">{deleteError}</p>}
      <div className="mt-5 flex flex-wrap gap-3"><button className="rounded-full bg-red-700 px-5 py-3 text-sm text-white" disabled={deleteBusy} onClick={deletePost}>{deleteBusy ? 'Deleting...' : 'Permanently delete'}</button><button className="button-secondary" disabled={deleteBusy} onClick={() => setDeleting(null)}>Cancel</button></div>
    </Modal>}
  </section>;
}
