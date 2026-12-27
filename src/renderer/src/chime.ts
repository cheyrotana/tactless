let audio: AudioContext | undefined

export function chime(): void {
  audio ??= new AudioContext()
  const start = audio.currentTime
  ;[659, 784, 1047].forEach((pitch, i) => {
    const tone = audio!.createOscillator()
    const loudness = audio!.createGain()
    const at = start + i * 0.16
    tone.type = 'triangle'
    tone.frequency.value = pitch
    loudness.gain.setValueAtTime(0, at)
    loudness.gain.linearRampToValueAtTime(0.3, at + 0.01)
    loudness.gain.exponentialRampToValueAtTime(0.001, at + 0.9)
    tone.connect(loudness).connect(audio!.destination)
    tone.start(at)
    tone.stop(at + 1)
  })
}
