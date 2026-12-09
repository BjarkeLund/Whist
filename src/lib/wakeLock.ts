// Keeps the screen on while a game is being played. Does nothing where the browser doesn't support it.

/** Start keeping the screen awake. Returns a function that stops it. */
export function keepScreenAwake(): () => void {
  if (!('wakeLock' in navigator)) return () => {}
  let lock: WakeLockSentinel | null = null
  let stopped = false

  const request = async () => {
    if (stopped || document.visibilityState !== 'visible') return
    try {
      lock = await navigator.wakeLock.request('screen')
    } catch {
      // Not allowed right now (e.g. low battery mode). Try again next time the app is shown.
    }
  }
  // The lock is dropped whenever the app is hidden, so ask again when it comes back.
  const onVisible = () => void request()

  document.addEventListener('visibilitychange', onVisible)
  void request()

  return () => {
    stopped = true
    document.removeEventListener('visibilitychange', onVisible)
    void lock?.release().catch(() => {})
    lock = null
  }
}
