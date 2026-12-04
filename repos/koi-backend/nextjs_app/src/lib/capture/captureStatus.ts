'use client';
import { useSyncExternalStore } from 'react';

/**
 * Batch 10 (2.7/2.9): authoritative capture status for this tab. Every camera session and microphone capture reports
 * its own state here; nothing else writes it. Read by the chat request (`device`) and the capture-status indicator.
 * No frames, audio or content pass through this module: only on/off per owner.
 */
const cameras = new Set<object>();
const mics = new Set<object>();
const listeners = new Set<() => void>();
const notify = () => { listeners.forEach(listener => listener()); };

export function reportCamera(owner: object, on: boolean): void {
  const had = cameras.has(owner);
  if (on && !had) cameras.add(owner); else if (!on && had) cameras.delete(owner); else return;
  notify();
}
export function reportMic(owner: object, recording: boolean): void {
  const had = mics.has(owner);
  if (recording && !had) mics.add(owner); else if (!recording && had) mics.delete(owner); else return;
  notify();
}
export const cameraLive = (): boolean => cameras.size > 0;
export const micLive = (): boolean => mics.size > 0;

/** The optional chat-request `device` field. `mic` is true for a voice turn (the clip came from the microphone). */
export function deviceStatus(voiceTurn: boolean): { camera: boolean; mic: boolean } {
  return { camera: cameraLive(), mic: voiceTurn || micLive() };
}

export function subscribeCapture(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useCaptureStatus(): { camera: boolean; mic: boolean } {
  const key = useSyncExternalStore(subscribeCapture, () => `${cameraLive() ? 1 : 0}${micLive() ? 1 : 0}`, () => '00');
  return { camera: key[0] === '1', mic: key[1] === '1' };
}

/** Test helper. */
export function resetCaptureStatus(): void { cameras.clear(); mics.clear(); notify(); }
