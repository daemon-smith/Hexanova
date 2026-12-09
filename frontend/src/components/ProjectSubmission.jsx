import { useState } from 'react';
import { api } from '../lib/api.js';

export function ProjectDetails({ item }) {
  if (!item.project_updated_at) return <p className="mt-3 text-sm text-muted">Project not submitted yet.</p>;
  return <div className="mt-4 grid gap-2 text-sm">
    <p className="font-semibold">Project submitted</p>
    <p className="whitespace-pre-wrap break-words">{item.project_description}</p>
    {/^https?:\/\//i.test(item.project_url || '') && <a className="text-brown underline" href={item.project_url} target="_blank" rel="noopener noreferrer">View project</a>}
    {item.file_name && <a className="text-brown underline" href={`/api/applications/${item.id}/project/file`}>Download project ({item.file_name})</a>}
    <p className="text-muted">Last updated: {item.project_updated_at} (Myanmar time)</p>
  </div>;
}

export default function ProjectSubmission({ item, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  async function submit(event) {
    event.preventDefault();
    const body = new FormData(event.currentTarget);
    const file = body.get('projectFile');
    if (file?.size > 5 * 1024 * 1024) { setError('Choose a file up to 5 MB.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await api(`/applications/${item.id}/project`, { method: 'POST', body });
      setEditing(false); setNotice(result.message);
      try { await onSaved(); } catch { setNotice('Project saved. Refresh to see your updated submission.'); }
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <div className="mt-3">
    <p className="text-xs text-muted">Submission deadline: {item.deadline} (Myanmar time)</p>
    <ProjectDetails item={item} />
    {notice && <p className="mt-3 text-brown" role="status">{notice}</p>}
    {error && <p className="error-message mt-3" role="alert">{error}</p>}
    {Number(item.can_submit) === 1 ? editing ? <form onSubmit={submit} className="mt-4 grid gap-4">
      <label className="field-label">Project link<input name="projectUrl" type="url" maxLength={2048} defaultValue={item.project_url || ''} placeholder="Figma, GitHub, or demo URL" /></label>
      <label className="field-label">Project file (optional)<input name="projectFile" type="file" accept=".pdf,.zip" /></label>
      <p className="text-xs text-muted">Provide a link or a PDF/ZIP file up to 5 MB. {item.file_name ? 'Your existing file is kept unless you choose a replacement.' : 'Make sure the company can access your link.'}</p>
      <label className="field-label">Explain your work<textarea name="description" rows={4} required minLength={10} maxLength={4000} defaultValue={item.project_description || ''} /></label>
      <div className="flex gap-3"><button className="button-primary" disabled={busy}>{busy ? 'Saving...' : 'Submit project'}</button><button type="button" className="button-secondary" disabled={busy} onClick={() => { setEditing(false); setError(''); }}>Cancel</button></div>
    </form> : <button className="button-secondary mt-3" onClick={() => setEditing(true)}>{item.project_updated_at ? 'Update project' : 'Submit project'}</button> : <p className="mt-3 text-muted">Project submissions are closed.</p>}
  </div>;
}
