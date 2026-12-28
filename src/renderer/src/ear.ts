import { Ear, type Heard } from '../../shared/hands'

const SAMPLES = 256

/** Listens until the returned function is called. The sound stays in this window and is never kept. */
export function listen(heard: (what: Heard) => void, failed: () => void): () => void {
  const audio = new AudioContext()
  let stream: MediaStream | null = null
  let stopped = false
  navigator.mediaDevices
    .getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false }
    })
    .then((microphone) => {
      stream = microphone
      if (stopped) return stream.getTracks().forEach((track) => track.stop())
      const ear = new Ear()
      const reader = audio.createScriptProcessor(SAMPLES, 1, 1)
      reader.onaudioprocess = ({ inputBuffer, playbackTime }) => {
        const wave = inputBuffer.getChannelData(0)
        let sum = 0
        let crossings = 0
        for (let i = 0; i < wave.length; i++) {
          sum += wave[i] * wave[i]
          if (i && wave[i] >= 0 !== wave[i - 1] >= 0) crossings++
        }
        const loud = Math.sqrt(sum / wave.length)
        const what = ear.hear(playbackTime * 1000, loud, crossings / wave.length)
        if (what) heard(what)
      }
      audio.createMediaStreamSource(stream).connect(reader).connect(audio.destination)
    })
    .catch(failed)
  return () => {
    stopped = true
    stream?.getTracks().forEach((track) => track.stop())
    void audio.close()
  }
}
