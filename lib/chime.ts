// A short three-note chime for "time to queue", made with Web Audio (no
// sound file). Browsers only allow sound after someone has clicked the page
// once, so on a TV click the display once after opening it.
let ctx: AudioContext | null = null

export async function playChime(volume = 0.25): Promise<boolean> {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') await ctx.resume()
    if (ctx.state !== 'running') return false
    const start = ctx.currentTime + 0.05
    ;[659.25, 830.61, 987.77].forEach((freq, i) => {
      const osc = ctx!.createOscillator()
      const gain = ctx!.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      const t = start + i * 0.22
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(volume, t + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6)
      osc.connect(gain).connect(ctx!.destination)
      osc.start(t)
      osc.stop(t + 0.65)
    })
    return true
  } catch {
    return false
  }
}
