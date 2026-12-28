const [WIDTH, HEIGHT] = [320, 240]
const EVERY_MS = 2000
const AGAIN_MS = 3000
const HOPELESS = ['NotAllowedError', 'NotFoundError']

/** Sends one small grey picture at a time until the returned function is called. None are kept. */
export function watch(look: (grey: string) => void, failed: () => void): () => void {
  const canvas = new OffscreenCanvas(WIDTH, HEIGHT)
  const paint = canvas.getContext('2d', { willReadFrequently: true })!
  let stream: MediaStream | null = null
  let looking = 0
  let waiting = 0
  let stopped = false
  const close = (): void => {
    clearInterval(looking)
    stream?.getTracks().forEach((track) => track.stop())
    stream = null
  }
  const again = (): void => {
    close()
    if (!stopped) waiting = window.setTimeout(() => void start(), AGAIN_MS)
  }
  const start = async (): Promise<void> => {
    waiting = 0
    const video = document.createElement('video')
    try {
      const camera = await navigator.mediaDevices.getUserMedia({
        video: { width: WIDTH, height: HEIGHT }
      })
      stream = camera
      if (stopped) return close()
      let ended = false
      // Another app can take the camera, and sleep stops it.
      camera.getVideoTracks()[0].onended = () => {
        ended = true
        if (stream === camera) again()
      }
      video.srcObject = camera
      video.muted = true
      await video.play()
      if (stopped || ended) return
    } catch (error) {
      if (stopped || waiting) return
      if (HOPELESS.includes((error as Error).name)) return failed()
      return again()
    }
    looking = window.setInterval(() => {
      paint.drawImage(video, 0, 0, WIDTH, HEIGHT)
      const { data } = paint.getImageData(0, 0, WIDTH, HEIGHT)
      let grey = ''
      for (let i = 0; i < data.length; i += 4)
        grey += String.fromCharCode((data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8)
      look(btoa(grey))
    }, EVERY_MS)
  }
  void start()
  return () => {
    stopped = true
    clearTimeout(waiting)
    close()
  }
}
