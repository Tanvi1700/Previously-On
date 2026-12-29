(() => {
  const dataUri = "data:audio/mpeg;base64,SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYyLjMuMTAwAAAAAAAAAAAAAAD/+1DAAAAAAAAAAAAAAAAAAAAAAABJbmZvAAAADwAAAAIAAAJxAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr//////////////////////////////////////////////////////////////////wAAAABMYXZjNjIuMTEAAAAAAAAAAAAAAAAkBMAAAAAAAAACcTXlOTYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//tQxAAAChRbWTSXgAF9marDMUAAAWAAAqvBMVitHOe/N3wUQIMRoYyVT5zmmo4RyCbibibibibibi5kLLmXA0DQQxDFYrHkQHwfB8P1Ag75fznL+GOX93T7uXB/Jgg7AZ/hjp9wNUW6SscFrNEjcCSrleHLRZwETeWJZYhZaAcALpqtgM20AwRELtMjZaRkdAXCBZKFooN1VJPQ4pISkIWIaLl/8XKTRFiBGJFf/yKmReLxiXS7//pJGQlCQNf8ShIGip1YICgMYC4zbPq12P/7UsQFg8hoUxgdgwAAAAA0gAAABK3OZdxxx5j5oBCUWpzQUGAQCCkt/5wMAgpKDTjxUFTuDQNTywVOlZYGuCp3UDXEruHeVdyPW7s61UxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV";
  let audioContext;
  let decodedBuffer;

  async function play({ volume = 0.45, playbackRate = 1 } = {}) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    try {
      audioContext ||= new AudioContextClass();
      if (audioContext.state === "suspended") await audioContext.resume();

      if (!decodedBuffer) {
        const base64 = dataUri.split(",")[1];
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        decodedBuffer = await audioContext.decodeAudioData(bytes.buffer);
      }

      const source = audioContext.createBufferSource();
      const gain = audioContext.createGain();
      source.buffer = decodedBuffer;
      source.playbackRate.value = playbackRate;
      gain.gain.value = volume;
      source.connect(gain);
      gain.connect(audioContext.destination);
      source.start();
    } catch (error) {
      console.debug("SoundCN click-002 could not play", error);
    }
  }

  window.soundcnClick002 = { play };
})();