export function siren(): () => void {
  const audio = new AudioContext()
  const tone = audio.createOscillator()
  const loudness = audio.createGain()
  const swing = audio.createOscillator()
  const depth = audio.createGain()
  tone.type = 'square'
  tone.frequency.value = 900
  swing.type = 'square'
  swing.frequency.value = 2
  depth.gain.value = 260
  loudness.gain.value = 0.6
  swing.connect(depth).connect(tone.frequency)
  tone.connect(loudness).connect(audio.destination)
  tone.start()
  swing.start()
  return () => void audio.close()
}
