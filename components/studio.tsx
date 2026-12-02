'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { upload } from '@vercel/blob/client';
import QRCode from 'qrcode';
import { Brand, Icon } from './brand';
import { compileImage, prepareImage } from '@/lib/browser-ar';
import { MAX_IMAGE_BYTES, MAX_VIDEO_BYTES, type Experience } from '@/lib/types';

async function api(url: string, options?: RequestInit) {
  const response = await fetch(url, options);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'Something went wrong. Please try again.');
  return body;
}
function json(method: string, body: unknown): RequestInit { return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }; }
function randomId() { return crypto.randomUUID().replaceAll('-', ''); }
function experienceUrl(id: string) { return `${(process.env.NEXT_PUBLIC_SITE_URL || window.location.origin).replace(/\/$/, '')}/e/${id}`; }

export default function Studio({ authenticated, local, configured }: { authenticated: boolean; local: boolean; configured: boolean }) {
  const [signedIn, setSignedIn] = useState(authenticated);
  const [password, setPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [records, setRecords] = useState<Experience[]>([]);
  const [loading, setLoading] = useState(authenticated);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Experience | 'new' | null>(null);
  const [qr, setQr] = useState<Experience | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setRecords(await api('/api/experiences')); } catch (reason) { setError((reason as Error).message); } finally { setLoading(false); }
  }, []);
  useEffect(() => { if (signedIn) { let active = true; fetch('/api/experiences').then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.error); return data; }).then(data => { if (active) setRecords(data); }).catch(reason => { if (active) setError(reason.message); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; } }, [signedIn]);
  async function login(event: React.FormEvent) {
    event.preventDefault(); setLoginBusy(true); setError('');
    try { await api('/api/session', json('POST', { password })); setPassword(''); setSignedIn(true); setLoading(true); }
    catch (reason) { setError((reason as Error).message); } finally { setLoginBusy(false); }
  }
  async function toggle(record: Experience) {
    setToggling(record.id); setError('');
    try { const updated = await api('/api/experiences', json('PATCH', { ...record, active: !record.active })); setRecords(current => current.map(r => r.id === updated.id ? updated : r)); }
    catch (reason) { setError((reason as Error).message); } finally { setToggling(null); }
  }
  if (!signedIn) return <main className="login-page"><Brand /><section className="login-card"><span className="login-lock"><Icon name="lock" size={26} /></span><span className="eyebrow">Creator studio</span><h1>Your memories<br />start here.</h1><p>Sign in to create and manage your photo experiences.</p><form onSubmit={login}><label htmlFor="password">Studio password</label><input id="password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" maxLength={256} disabled={!configured} />{error && <p className="error" role="alert">{error}</p>}{!configured && <p className="error">Admin setup is required. Follow the environment setup in the project README.</p>}<button className="button primary" disabled={loginBusy || !configured}>{loginBusy ? 'Signing in…' : 'Open my studio'}</button></form><span className="login-footnote"><Icon name="lock" size={14} /> Your studio is password protected.</span></section></main>;
  const filtered = records.filter(record => record.title.toLowerCase().includes(search.toLowerCase()));
  return <main className="studio">
    <aside className="sidebar"><Brand /><div className="sidebar-label">WORKSPACE</div><div className="sidebar-active"><Icon name="image" /> Experiences <span>{records.length}</span></div><div className="sidebar-bottom"><div className="sidebar-tip"><Icon name="spark" /><p>Small photographs.<br />Extraordinary stories.</p></div><button onClick={async () => { await api('/api/session', { method: 'DELETE' }); setSignedIn(false); setRecords([]); }} className="logout">Sign out</button></div></aside>
    <div className="studio-main"><header className="studio-top"><span>Creator studio</span><div className="studio-avatar">A</div></header><div className="studio-content"><div className="studio-heading"><div><span className="eyebrow">Your collection</span><h1>Living memories<span>.</span></h1><p>A photograph is only the beginning.</p></div><button className="button dark" onClick={() => setEditing('new')}><Icon name="plus" size={20} /> New experience</button></div>
      {local && <div className="local-banner"><Icon name="lock" size={18} /><span>Local workspace · Experiences are saved on this computer. Connect Vercel Blob for your hosted site.</span></div>}
      <div className="collection-toolbar"><h2>All experiences <span>{records.length}</span></h2><input type="search" aria-label="Search experiences" placeholder="Find a memory…" value={search} onChange={e => setSearch(e.target.value)} /></div>
      {error && <div className="error error-row" role="alert">{error}<button onClick={() => void load()}>Retry</button></div>}
      {loading ? <div className="empty-state"><span className="spinner dark-spinner" /><p>Opening your collection…</p></div> : !records.length ? <div className="empty-state"><div className="empty-art"><Icon name="image" size={46} /><span><Icon name="spark" size={24} /></span></div><h2>Your first memory is waiting.</h2><p>Add a photograph and its video.<br />We’ll give you a QR code that connects them.</p><button className="button dark" onClick={() => setEditing('new')}><Icon name="plus" size={18} /> Create your first experience</button><div className="empty-steps"><span>Upload a photo</span><span>Add a video</span><span>Share the QR</span></div></div> : <div className="experience-grid">{filtered.map(record => <article className="experience-card" key={record.id}><div className="card-photo"><img src={`/api/assets/${record.id}/image`} alt={record.title} loading="lazy" /><span className={`status-badge ${record.active ? '' : 'paused'}`}>{record.active ? 'Ready to scan' : 'Paused'}</span><a className="card-open" href={`/e/${record.id}`} target="_blank" rel="noreferrer" aria-label={`Open ${record.title}`}><Icon name="external" size={18} /></a></div><div className="card-body"><h3>{record.title}</h3><p>{record.message || 'A memory, ready to come alive.'}</p><div className="card-meta"><span>{new Date(record.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span><button className="text-button" disabled={toggling === record.id} onClick={() => void toggle(record)}>{toggling === record.id ? 'Saving…' : record.active ? 'Pause' : 'Activate'}</button></div><div className="card-actions"><button onClick={() => setQr(record)}><Icon name="qr" size={18} /> Get QR</button><button onClick={() => setEditing(record)}>Edit experience</button></div></div></article>)}</div>}
      {!loading && records.length > 0 && !filtered.length && <p className="no-results">No memories found. Try a different name.</p>}
      <div className="studio-footer"><Icon name="phone" size={17} /><span>One link for iPhone and Android. No app installation needed.</span></div>
    </div></div>
    {editing && <ExperienceForm local={local} existing={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={record => { setRecords(current => [record, ...current.filter(r => r.id !== record.id)]); setEditing(null); setQr(record); }} />}
    {qr && <QRDialog record={qr} onClose={() => setQr(null)} />}
  </main>;
}

function ExperienceForm({ existing, local, onClose, onSaved }: { existing?: Experience; local: boolean; onClose: () => void; onSaved: (record: Experience) => void }) {
  const [id] = useState(() => existing?.id || randomId());
  const [title, setTitle] = useState(existing?.title || '');
  const [message, setMessage] = useState(existing?.message || '');
  const [photo, setPhoto] = useState<File | null>(null);
  const [video, setVideo] = useState<File | null>(null);
  const [preview, setPreview] = useState(existing ? `/api/assets/${existing.id}/image` : '');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [step, setStep] = useState('');
  const [error, setError] = useState('');
  const urls = useRef<string[]>([]);
  const draft = useRef({ photo: null as File | null, video: null as File | null, imageUrl: existing?.imageUrl || '', targetUrl: existing?.targetUrl || '', videoUrl: existing?.videoUrl || '' });
  useEffect(() => { const allocated = urls.current; return () => allocated.forEach(url => URL.revokeObjectURL(url)); }, []);
  useEffect(() => { if (!busy) return; const warn = (event: BeforeUnloadEvent) => event.preventDefault(); window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn); }, [busy]);
  useEffect(() => { const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) onClose(); }; document.addEventListener('keydown', onKey); return () => document.removeEventListener('keydown', onKey); }, [busy, onClose]);
  async function uploadFile(file: File, ext: string) {
    const pathname = `assets/${id}/${crypto.randomUUID()}.${ext}`;
    const contentType = ext === 'mp4' ? 'video/mp4' : ext === 'jpg' ? 'image/jpeg' : 'application/octet-stream';
    if (local) {
      const response = await fetch(`/api/media/${pathname}`, { method: 'PUT', headers: { 'Content-Type': contentType }, body: file });
      const result = await response.json(); if (!response.ok) throw new Error(result.error); return result.url as string;
    }
    const result = await upload(pathname, file, { access: 'private', handleUploadUrl: '/api/upload', contentType, multipart: true, onUploadProgress: event => setProgress(Math.round(event.percentage)) });
    return result.url;
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError('');
    if ((!photo && !existing) || (!video && !existing)) { setError('Choose both a photograph and a video.'); return; }
    setBusy(true); setProgress(0);
    try {
      if (photo && draft.current.photo !== photo) {
        setStep('Preparing your photograph');
        const prepared = await prepareImage(photo);
        setStep('Learning to recognize your photograph');
        const target = await compileImage(prepared.image, value => setProgress(Math.round(value)));
        setProgress(0); setStep('Uploading your photograph');
        const imageUrl = await uploadFile(prepared.file, 'jpg');
        setStep('Saving scan data');
        const targetUrl = await uploadFile(target, 'mind');
        Object.assign(draft.current, { photo, imageUrl, targetUrl });
      }
      if (video && draft.current.video !== video) {
        setProgress(0); setStep('Uploading your video');
        draft.current.videoUrl = await uploadFile(video, 'mp4'); draft.current.video = video;
      }
      setStep('Creating your experience'); setProgress(100);
      const record = await api('/api/experiences', json(existing ? 'PATCH' : 'POST', { id, title, message, imageUrl: draft.current.imageUrl, targetUrl: draft.current.targetUrl, videoUrl: draft.current.videoUrl, active: existing?.active ?? true }));
      onSaved(record);
    } catch (reason) { setError((reason as Error).message); } finally { setBusy(false); }
  }
  return <div className="modal-backdrop"><section className="modal create-modal" role="dialog" aria-modal="true" aria-labelledby="form-title"><header className="modal-heading"><div><span className="eyebrow">Make it personal</span><h2 id="form-title">{existing ? 'Edit your experience' : 'A new living memory'}</h2></div><button className="icon-button light" onClick={onClose} disabled={busy} aria-label="Close"><Icon name="close" /></button></header><form onSubmit={submit}><div className="form-fields"><label htmlFor="title">Experience name</label><input autoFocus id="title" required maxLength={100} placeholder="e.g. Rahul & Priya · Our story" value={title} disabled={busy} onChange={e => setTitle(e.target.value)} /><label htmlFor="message">A little message <span>optional</span></label><textarea id="message" rows={2} maxLength={300} placeholder="A special moment, just for you." value={message} disabled={busy} onChange={e => setMessage(e.target.value)} />
    <div className="upload-grid"><label className="upload-field" htmlFor="photo"><span className="upload-title"><Icon name="image" size={18} /> Photograph</span><div className={`drop-area ${preview ? 'has-photo' : ''}`}>{preview ? <img src={preview} alt="Selected photograph" /> : <Icon name="image" size={32} />}<strong>{photo ? photo.name : existing ? 'Replace photograph' : 'Choose a photograph'}</strong><span>JPG, PNG, WebP · up to 12 MB</span></div><input className="file-input" id="photo" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e => { const file = e.target.files?.[0]; if (!file) return; if (file.size > MAX_IMAGE_BYTES) { setError('Choose a photo smaller than 12 MB.'); e.target.value = ''; return; } setPhoto(file); const url = URL.createObjectURL(file); urls.current.push(url); setPreview(url); setError(''); }} /></label><label className="upload-field" htmlFor="video"><span className="upload-title"><Icon name="video" size={18} /> Your video</span><div className="drop-area"><Icon name={video || existing ? 'check' : 'video'} size={32} /><strong>{video ? video.name : existing ? 'Replace video' : 'Choose a video'}</strong><span>{video ? `${(video.size / 1024 / 1024).toFixed(1)} MB selected` : 'MP4 · up to 250 MB'}</span></div><input className="file-input" id="video" type="file" accept="video/mp4,.mp4" disabled={busy} onChange={e => { const file = e.target.files?.[0]; if (!file) return; if (file.size > MAX_VIDEO_BYTES || !/\.mp4$/i.test(file.name)) { setError('Choose an MP4 video smaller than 250 MB.'); e.target.value = ''; return; } setVideo(file); setError(''); }} /></label></div><p className="form-hint"><Icon name="spark" size={16} /> Use a sharp, detailed photograph. Portrait H.264 MP4 videos work best.</p>{busy && <div className="progress-box" role="status"><div><span>{step}</span><strong>{progress}%</strong></div><progress max={100} value={progress} /><p>Keep this tab open. Photo preparation can take a minute.</p></div>}{error && <p className="error" role="alert">{error}</p>}</div><div className="modal-footer"><button type="button" className="button subtle" onClick={onClose} disabled={busy}>Cancel</button><button className="button dark" disabled={busy || !title.trim()}>{busy ? <><span className="spinner" /> Creating…</> : <><Icon name={existing ? 'check' : 'spark'} size={18} />{existing ? 'Save changes' : 'Create experience'}</>}</button></div></form></section></div>;
}

function QRDialog({ record, onClose }: { record: Experience; onClose: () => void }) {
  const [qr, setQr] = useState('');
  const [url, setUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [local, setLocal] = useState(false);
  useEffect(() => {
    let active = true;
    const link = experienceUrl(record.id);
    QRCode.toDataURL(link, { width: 1024, margin: 4, errorCorrectionLevel: 'M', color: { dark: '#111314', light: '#ffffff' } }).then(data => { if (active) { setQr(data); setUrl(link); setLocal(/localhost|127\.0\.0\.1/.test(link)); } }).catch(() => { if (active) setError('Could not generate the QR code. Please reopen this dialog.'); });
    return () => { active = false; };
  }, [record.id]);
  useEffect(() => { const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); }; document.addEventListener('keydown', onKey); return () => document.removeEventListener('keydown', onKey); }, [onClose]);
  return <div className="modal-backdrop"><section className="modal qr-modal" role="dialog" aria-modal="true" aria-labelledby="qr-title"><button className="icon-button light modal-close" onClick={onClose} aria-label="Close"><Icon name="close" /></button><span className="success-circle"><Icon name="check" size={26} /></span><span className="eyebrow">Ready to make someone smile</span><h2 id="qr-title">Share the magic.</h2><p>{record.title}</p><div className="qr-art">{qr ? <img src={qr} alt={`QR code for ${record.title}`} /> : <span className="spinner dark-spinner" />}</div>{local && <p className="local-qr-note">This QR opens localhost. Deploy to Vercel, then download it again before printing or testing on another phone.</p>}{!record.active && <p className="error">This experience is paused. Activate it before sharing.</p>}{error && <p className="error" role="alert">{error}</p>}<a href={qr || undefined} download={`ar-scan-${record.id}.png`} className={`button dark ${!qr ? 'disabled' : ''}`}><Icon name="download" size={18} /> Download QR code</a><button className="button subtle" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setError('Could not copy. Select and copy the link below.'); } }} disabled={!url}><Icon name={copied ? 'check' : 'copy'} size={18} />{copied ? 'Link copied' : 'Copy experience link'}</button><input className="share-url" aria-label="Experience link" readOnly value={url} onFocus={e => e.target.select()} /><a href={`/e/${record.id}`} target="_blank" rel="noreferrer" className="text-button qr-preview">Preview experience <Icon name="external" size={14} /></a></section></div>;
}
