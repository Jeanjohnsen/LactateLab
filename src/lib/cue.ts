// Sound, vibration and a screen that stays on, for a phone lying next to the ergometer.

import { useEffect } from 'react'

let audio: AudioContext | null = null

/** Browsers only allow sound after a tap, so this is called from the start button. */
export function unlockSound() {
  try {
    audio ??= new AudioContext()
    void audio.resume()
  } catch {
    audio = null
  }
}

/** `times` beeps, and a buzz where the phone can. */
export function cue(times: number, seconds = 0.15) {
  navigator.vibrate?.(Array.from({ length: times * 2 - 1 }, (_, i) => (i % 2 ? 120 : seconds * 1000)))
  if (!audio) return
  for (let i = 0; i < times; i++) {
    const at = audio.currentTime + i * (seconds + 0.12)
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    tone.frequency.value = 880
    volume.gain.setValueAtTime(0.0001, at)
    volume.gain.exponentialRampToValueAtTime(0.5, at + 0.02)
    volume.gain.setValueAtTime(0.5, at + seconds - 0.03)
    volume.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
    tone.connect(volume).connect(audio.destination)
    tone.start(at)
    tone.stop(at + seconds)
  }
}

export function useScreenOn(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let ended = false
    const ask = () => {
      if (document.visibilityState !== 'visible') return
      navigator.wakeLock.request('screen').then(
        (l) => {
          if (ended) void l.release()
          else lock = l
        },
        () => undefined, // Refused on low battery. The clock is right again as soon as the screen is.
      )
    }
    ask()
    document.addEventListener('visibilitychange', ask)
    return () => {
      ended = true
      document.removeEventListener('visibilitychange', ask)
      void lock?.release()
    }
  }, [on])
}
