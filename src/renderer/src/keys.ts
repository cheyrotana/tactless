let audio: AudioContext | undefined
let noise: AudioBuffer | undefined

export function keySound(down: boolean, big: boolean): void {
  audio ??= new AudioContext()
  if (!noise) {
    noise = audio.createBuffer(1, audio.sampleRate * 0.05, audio.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  const start = audio.currentTime
  const long = down ? 0.045 : 0.025
  const pitch = (big ? 1300 : 2300) * (0.92 + Math.random() * 0.16) * (down ? 1 : 1.4)
  const click = audio.createBufferSource()
  const shape = audio.createBiquadFilter()
  const loudness = audio.createGain()
  click.buffer = noise
  shape.type = 'bandpass'
  shape.frequency.value = pitch
  shape.Q.value = 1.6
  loudness.gain.setValueAtTime(down ? 0.8 : 0.3, start)
  loudness.gain.exponentialRampToValueAtTime(0.001, start + long)
  click.connect(shape).connect(loudness).connect(audio.destination)
  click.start(start)
  if (!down) return
  const thock = audio.createOscillator()
  const body = audio.createGain()
  thock.frequency.setValueAtTime(big ? 130 : 190, start)
  thock.frequency.exponentialRampToValueAtTime(70, start + 0.06)
  body.gain.setValueAtTime(0.35, start)
  body.gain.exponentialRampToValueAtTime(0.001, start + 0.07)
  thock.connect(body).connect(audio.destination)
  thock.start(start)
  thock.stop(start + 0.08)
}
