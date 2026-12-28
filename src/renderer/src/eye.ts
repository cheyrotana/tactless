const [WIDTH, HEIGHT] = [320, 240]
const EVERY_MS = 2000

/** Sends one small grey picture at a time until the returned function is called. None are kept. */
export function watch(look: (grey: string) => void, failed: () => void): () => void {
  const video = document.createElement('video')
  const canvas = new OffscreenCanvas(WIDTH, HEIGHT)
  const paint = canvas.getContext('2d', { willReadFrequently: true })!
  let stream: MediaStream | null = null
  let timer = 0
  let stopped = false
  const stop = (): void => {
    stopped = true
    clearInterval(timer)
    stream?.getTracks().forEach((track) => track.stop())
  }
  navigator.mediaDevices
    .getUserMedia({ video: { width: WIDTH, height: HEIGHT } })
    .then(async (camera) => {
      stream = camera
      if (stopped) return stop()
      camera.getVideoTracks()[0].onended = () => !stopped && failed()
      video.srcObject = camera
      video.muted = true
      await video.play()
      timer = window.setInterval(() => {
        paint.drawImage(video, 0, 0, WIDTH, HEIGHT)
        const { data } = paint.getImageData(0, 0, WIDTH, HEIGHT)
        let grey = ''
        for (let i = 0; i < data.length; i += 4)
          grey += String.fromCharCode((data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8)
        look(btoa(grey))
      }, EVERY_MS)
    })
    .catch(() => !stopped && failed())
  return stop
}
