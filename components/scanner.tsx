'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Experience } from '@/lib/types';
import { loadScript, type DetectionController } from '@/lib/browser-ar';
import { Icon } from './brand';
type Engine = { controller: DetectionController; stopped: boolean; busy: boolean; disposed: boolean; timer?: ReturnType<typeof setTimeout> };
function dispose(engine: Engine) {
  if (engine.disposed || engine.busy) return;
  engine.disposed = true; engine.controller.dispose(); engine.controller.worker.terminate();
}
type Stage = 'loading' | 'scanning' | 'playing' | 'paused' | 'error';
export default function Scanner({ experience }: { experience: Experience }) {
  const [stage, setStage] = useState<Stage>('loading');
  const [error, setError] = useState('');
  const [muted, setMuted] = useState(true);
  const [needsPlay, setNeedsPlay] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const cameraVideo = useRef<HTMLVideoElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const engine = useRef<Engine | null>(null);
  const cameraStream = useRef<MediaStream | null>(null);
  const generation = useRef(0);
  const didFind = useRef(false);
  const stageRef = useRef<Stage>('loading');
  const wasPlaying = useRef(false);
  const starting = useRef(false);
  const setScreen = useCallback((next: Stage) => { stageRef.current = next; setStage(next); }, []);
  const stopCamera = useCallback(() => {
    const current = engine.current;
    engine.current = null;
    if (current) { current.stopped = true; clearTimeout(current.timer); dispose(current); }
    cameraStream.current?.getTracks().forEach(track => track.stop()); cameraStream.current = null;
    if (cameraVideo.current) { cameraVideo.current.pause(); cameraVideo.current.srcObject = null; }
  }, []);
  const fail = useCallback((message: string) => {
    generation.current++; starting.current = false; stopCamera();
    setError(message); setScreen('error');
  }, [setScreen, stopCamera]);
  const play = useCallback(async () => {
    try { await video.current?.play(); setNeedsPlay(false); }
    catch { setNeedsPlay(true); }
  }, []);
  const start = useCallback(async () => {
    if (starting.current) return;
    starting.current = true;
    const run = ++generation.current;
    didFind.current = false; setError(''); setNeedsPlay(false);
    stopCamera();
    video.current?.pause();
    if (video.current) { video.current.currentTime = 0; video.current.muted = true; }
    setMuted(true); setScreen('loading');
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) { fail('Open this link in Safari or Chrome over a secure HTTPS connection to use the camera.'); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 960 }, height: { ideal: 720 } } });
      // A permission prompt can resolve after the user closes the scanner.
      if (generation.current !== run || !cameraVideo.current) { stream.getTracks().forEach(track => track.stop()); return; }
      cameraStream.current = stream;
      const input = cameraVideo.current;
      input.srcObject = stream;
      await input.play();
      if (generation.current !== run) return;
      input.width = input.videoWidth; input.height = input.videoHeight;
      const [, response] = await Promise.all([
        loadScript('/vendor/mindar-image.prod.js', true),
        fetch(experience.targetUrl, { signal: AbortSignal.timeout(30_000) }),
      ]);
      if (generation.current !== run) return;
      if (!response.ok) throw new Error('Could not load the photo scanner. Please retry.');
      const buffer = await response.arrayBuffer();
      if (generation.current !== run) return;
      if (!window.MINDAR?.IMAGE.Controller) throw new Error('Photo recognition could not load. Please reload this page.');
      const controller = new window.MINDAR.IMAGE.Controller({ inputWidth: input.videoWidth, inputHeight: input.videoHeight });
      const current: Engine = { controller, stopped: false, busy: false, disposed: false };
      engine.current = current;
      controller.addImageTargetsFromBuffer(buffer);
      controller.dummyRun(input);
      starting.current = false; setScreen('scanning');
      let hits = 0;
      // Recognition only: no 3D renderer or continuous tracking is needed for fullscreen playback.
      const detect = async () => {
        if (current.stopped || generation.current !== run) { dispose(current); return; }
        current.busy = true;
        try {
          const { featurePoints } = await controller.detect(input);
          if (current.stopped || generation.current !== run) return;
          const match = await controller.match(featurePoints, 0);
          if (current.stopped || generation.current !== run) return;
          hits = match.modelViewTransform ? hits + 1 : 0;
          if (hits >= 2 && !didFind.current) {
            didFind.current = true; setScreen('playing'); void play(); stopCamera();
          }
        } catch { if (!current.stopped && generation.current === run) fail('Photo recognition was interrupted. Please try scanning again.'); }
        finally { current.busy = false; if (current.stopped) dispose(current); }
        if (!current.stopped && generation.current === run) current.timer = setTimeout(() => void detect(), 80);
      };
      void detect();
    } catch (reason) {
      if (run === generation.current) fail(reason instanceof DOMException && reason.name === 'NotAllowedError' ? 'Camera access was denied. Allow camera access in Safari or Chrome settings, then try again.' : reason instanceof Error ? reason.message : 'The scanner could not start. Please retry.');
    }
  }, [experience.targetUrl, fail, play, setScreen, stopCamera]);
  useEffect(() => {
    // Delay by one task so Strict Mode can cancel its first setup before asking for camera permission.
    const timer = window.setTimeout(() => { void start(); }, 0);
    const run = generation;
    const opening = starting;
    return () => { clearTimeout(timer); run.current++; opening.current = false; stopCamera(); };
  }, [start, stopCamera]);
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        wasPlaying.current = !!video.current && !video.current.paused;
        video.current?.pause();
        if (stageRef.current === 'scanning' || stageRef.current === 'loading') { generation.current++; starting.current = false; stopCamera(); setScreen('paused'); }
      } else if (stageRef.current === 'paused') void start();
      else if (stageRef.current === 'playing' && wasPlaying.current) void play();
    };
    const onPageHide = () => {
      if (video.current && !video.current.paused) wasPlaying.current = true;
      generation.current++; starting.current = false; stopCamera(); video.current?.pause();
      if (stageRef.current === 'scanning' || stageRef.current === 'loading') setScreen('paused');
    };
    const onPageShow = () => {
      if (document.hidden) return;
      if (stageRef.current === 'paused') void start();
      else if (stageRef.current === 'playing' && wasPlaying.current) void play();
    };
    document.addEventListener('visibilitychange', onVisibility); window.addEventListener('pagehide', onPageHide); window.addEventListener('pageshow', onPageShow);
    const player = video.current;
    const generationRef = generation;
    return () => { generationRef.current++; stopCamera(); player?.pause(); document.removeEventListener('visibilitychange', onVisibility); window.removeEventListener('pagehide', onPageHide); window.removeEventListener('pageshow', onPageShow); };
  }, [play, setScreen, start, stopCamera]);
  useEffect(() => {
    if (stage !== 'loading') return;
    const timer = window.setTimeout(() => fail('The camera is taking too long to start. Check camera permission and your connection, then retry.'), 45_000);
    return () => clearTimeout(timer);
  }, [stage, fail]);
  return <main className={`experience stage-${stage}`}>
    <div className="camera-container" aria-hidden="true"><video ref={cameraVideo} autoPlay muted playsInline className="camera-feed" /></div>
    <div className="memory-backdrop" aria-hidden="true" style={{ backgroundImage: `url(${experience.imageUrl})` }} />
    <video ref={video} className="memory-video" src={stage === 'playing' ? experience.videoUrl : undefined} poster={experience.imageUrl} playsInline loop muted={muted} preload="metadata" controls={false} onWaiting={() => setBuffering(true)} onPlaying={() => setBuffering(false)} onError={() => { if (stageRef.current === 'playing') { setError('This video could not play. Check your connection or ask the creator for an H.264 MP4.'); setNeedsPlay(true); } }} />
    {(stage === 'error' || stage === 'paused') && <section className="scanner-message" role={stage === 'error' ? 'alert' : 'status'}><Icon name="scan" size={42} /><h1>{stage === 'error' ? 'Couldn’t open the scanner' : 'Photo scanner paused'}</h1><p>{stage === 'error' ? error : 'Resume to scan your photo.'}</p><button className="button primary" onClick={() => void start()}><Icon name="scan" />{stage === 'error' ? 'Try again' : 'Resume scanning'}</button></section>}
    {(stage === 'loading' || stage === 'scanning') && <div className="scan-ui scanner-only"><div className="scan-top"><span>{stage === 'loading' ? 'Opening camera…' : 'Scan your photo'}</span></div><div className="viewfinder" aria-hidden="true"><span /><span /><span /><span />{stage === 'scanning' && <div className="scan-line" />}</div><div className="scan-help" role="status">{stage === 'loading' ? <><span className="spinner" /><p>Allow camera access to scan your photo.</p></> : <p>Point your camera at the photo.<br />Hold steady.</p>}</div></div>}
    {stage === 'playing' && <div className="player-ui"><div className="player-top scanner-player-top"><button className="icon-button" onClick={() => { const next = !muted; setMuted(next); if (video.current) video.current.muted = next; void play(); }} aria-label={muted ? 'Enable sound' : 'Mute sound'}><Icon name={muted ? 'mute' : 'volume'} /></button></div>{buffering && !needsPlay && <div className="player-center"><span className="spinner" /><p>Loading video…</p></div>}{needsPlay && <div className="player-center">{error && <p role="alert">{error}</p>}<button className="button primary" onClick={() => { if (video.current?.error) video.current.load(); void play(); }}><Icon name="play" /> Tap to play</button></div>}<div className="player-bottom">{muted && <button className="button sound-pill" onClick={() => { setMuted(false); if (video.current) video.current.muted = false; void play(); }}><Icon name="volume" size={18} /> Tap for sound</button>}<button className="button player-rescan" onClick={() => { video.current?.pause(); void start(); }}><Icon name="refresh" size={18} /> Scan again</button></div></div>}
  </main>;
}
