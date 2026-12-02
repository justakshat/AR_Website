import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import React, { StrictMode } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import type { Experience } from '../lib/types';

const loadScript = mock(async () => {});
mock.module('../lib/browser-ar', () => ({ loadScript }));
const Scanner = (await import('../components/scanner')).default;
const globals = globalThis as unknown as Record<string, unknown>;
const original = Object.fromEntries(['window', 'document', 'navigator', 'fetch', 'IS_REACT_ACT_ENVIRONMENT'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
type Media = { getTracks: () => { stop: ReturnType<typeof mock> }[] };
const tracks: { stop: ReturnType<typeof mock> }[] = [];
function stream(): Media { const track = { stop: mock(() => {}) }; tracks.push(track); return { getTracks: () => [track] }; }
function player() {
  const element = { paused: true, muted: true, currentTime: 0, width: 0, height: 0, videoWidth: 960, videoHeight: 720, srcObject: null as Media | null, play: mock(async () => {}), pause: mock(() => {}), load: mock(() => {}) };
  element.play = mock(async () => { element.paused = false; }); element.pause = mock(() => { element.paused = true; });
  return element;
}
let camera = player(); let video = player();
let doc: EventTarget & { hidden: boolean };
let browser: EventTarget & { isSecureContext: boolean; setTimeout: typeof setTimeout; MINDAR: unknown };
let getUserMedia = mock(async () => stream());
let matches = false;
class FakeController {
  static instances: FakeController[] = [];
  worker = { terminate: mock(() => {}) };
  dispose = mock(() => {});
  dummyRun = mock(() => {});
  addImageTargetsFromBuffer = mock(() => {});
  detect = mock(async () => ({ featurePoints: [] }));
  match = mock(async () => ({ modelViewTransform: matches ? [[1]] : null }));
  constructor() { FakeController.instances.push(this); }
}
let view: ReactTestRenderer | undefined;
const experience: Experience = { id: 'a'.repeat(32), title: 'A private title', message: 'A private message', imageUrl: '/image.jpg', targetUrl: '/target.mind', videoUrl: '/video.mp4', active: true, createdAt: '', updatedAt: '' };
async function mount(strict = false) {
  await act(async () => { view = create(strict ? <StrictMode><Scanner experience={experience} /></StrictMode> : <Scanner experience={experience} />, { createNodeMock: element => element.type === 'video' ? element.props.className === 'camera-feed' ? camera : video : null }); });
  await flush();
}
async function flush(ms = 15) { await act(async () => { await new Promise(resolve => setTimeout(resolve, ms)); }); }
function screen() { return JSON.stringify(view?.toJSON()); }
beforeEach(() => {
  tracks.length = 0; matches = false; FakeController.instances.length = 0; camera = player(); video = player();
  getUserMedia = mock(async () => stream()); loadScript.mockClear();
  doc = Object.assign(new EventTarget(), { hidden: false });
  browser = Object.assign(new EventTarget(), { isSecureContext: true, setTimeout, MINDAR: { IMAGE: { Controller: FakeController } } });
  for (const [key, value] of Object.entries({ window: browser, document: doc, navigator: { mediaDevices: { getUserMedia } }, fetch: mock(async () => new Response(new Uint8Array([1, 2, 3]))), IS_REACT_ACT_ENVIRONMENT: true })) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
});
afterEach(async () => { if (view) await act(async () => view?.unmount()); view = undefined; });
afterAll(() => { for (const [key, descriptor] of Object.entries(original)) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globals[key]; } });

describe('QR opens directly in the scanner', () => {
  test('opens the rear camera automatically and shows only scanner controls', async () => {
    await mount();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(getUserMedia).toHaveBeenCalledWith({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 960 }, height: { ideal: 720 } } });
    expect(screen()).toContain('Scan your photo');
    for (const text of ['Start scanning', 'Open studio', experience.title, experience.message]) expect(screen()).not.toContain(text);
    expect(view!.root.findAllByType('a')).toHaveLength(0);
  });
  test('does not open two camera streams during Strict Mode setup', async () => {
    await mount(true);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(FakeController.instances).toHaveLength(1);
  });
  test('recognizes a photo, stops the camera, and keeps video playing independently', async () => {
    matches = true;
    await mount(); await flush(100);
    expect(screen()).toContain('stage-playing');
    expect(video.play).toHaveBeenCalledTimes(1);
    expect(tracks[0].stop).toHaveBeenCalledTimes(1);
    expect(FakeController.instances[0].worker.terminate).toHaveBeenCalledTimes(1);
    matches = false; await flush(100);
    expect(video.paused).toBe(false);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });
  test('releases a camera granted after the page was hidden', async () => {
    let grant: (value: Media) => void = () => {};
    getUserMedia.mockImplementation(() => new Promise(resolve => { grant = resolve; }));
    await mount();
    await act(async () => { doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange')); });
    await act(async () => { grant(stream()); });
    expect(tracks[0].stop).toHaveBeenCalledTimes(1);
    expect(FakeController.instances).toHaveLength(0);
    expect(screen()).toContain('Photo scanner paused');
  });
  test('shows a camera retry after permission denial, then starts on a tap', async () => {
    getUserMedia.mockRejectedValueOnce(new DOMException('Denied', 'NotAllowedError'));
    await mount();
    expect(screen()).toContain('Camera access was denied');
    const retry = view!.root.findAllByType('button')[0];
    await act(async () => retry.props.onClick()); await flush();
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect(screen()).toContain('Scan your photo');
  });
  test('stops scanning in the background and resumes without another landing screen', async () => {
    await mount();
    await act(async () => { doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange')); });
    expect(tracks[0].stop).toHaveBeenCalledTimes(1);
    await act(async () => { doc.hidden = false; doc.dispatchEvent(new Event('visibilitychange')); }); await flush();
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect(screen()).toContain('Scan your photo');
  });
  test('resumes video after returning from the browser page cache without rescanning', async () => {
    matches = true; await mount(); await flush(100);
    expect(video.paused).toBe(false);
    await act(async () => browser.dispatchEvent(new Event('pagehide')));
    expect(video.paused).toBe(true);
    await act(async () => browser.dispatchEvent(new Event('pageshow')));
    expect(video.paused).toBe(false);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });
});
