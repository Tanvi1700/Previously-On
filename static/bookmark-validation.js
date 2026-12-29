(() => {
  const maxPhoto = 10 * 1024 * 1024;
  const photo = document.getElementById('photo');
  function photoError(file) {
    if (!file) return 'Choose a JPG or PNG photo.';
    if (!/\.(jpe?g|png)$/i.test(file.name) || !['image/jpeg', 'image/png'].includes(file.type))
      return 'Only JPG and PNG photos are accepted.';
    if (!file.size || file.size > maxPhoto) return 'Choose a photo smaller than 10 MB.';
    return '';
  }
  photo?.addEventListener('change', event => {
    if (!photo.files.length) return;
    const error = photoError(photo.files[0]);
    if (error) {
      photo.value = '';
      document.getElementById('photoPreview').textContent = 'Choose a JPG or PNG';
      const status = document.getElementById('saveStatus');
      status.textContent = error;
      status.classList.add('error');
      event.stopImmediatePropagation();
    }
  }, true);

  window.validateBookmarkInput = (title, page, image, voice, method) => {
    if (!title || title.length > 200 || !/[\p{L}\p{N}]/u.test(title) || /[<>\p{C}]/u.test(title))
      return 'Enter a book title of up to 200 characters without markup or control characters.';
    if (method === 'page' && !/^[0-9]{1,5}$/.test(page) || method === 'page' && Number(page) < 1)
      return 'Enter a whole page number from 1 to 99999.';
    if (method === 'photo') return photoError(image);
    if (method === 'voice' && !voice) return 'Record a short voice note first.';
    return '';
  };

  window.recordingToWav = async blob => {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    const context = new AudioContextClass();
    try {
      const decoded = await context.decodeAudioData(await blob.arrayBuffer());
      if (decoded.duration > 30 || decoded.duration <= 0) throw Error('Keep voice notes under 30 seconds.');
      const rate = Math.min(48000, Math.max(8000, decoded.sampleRate));
      if (rate !== decoded.sampleRate) throw Error('Unsupported recording rate. Please try again.');
      const count = decoded.length;
      const buffer = new ArrayBuffer(44 + count * 2);
      const view = new DataView(buffer);
      const write = (offset, value) => [...value].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
      write(0, 'RIFF'); view.setUint32(4, 36 + count * 2, true); write(8, 'WAVE');
      write(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
      view.setUint16(22, 1, true); view.setUint32(24, rate, true);
      view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
      write(36, 'data'); view.setUint32(40, count * 2, true);
      const channels = Array.from({length: decoded.numberOfChannels}, (_, i) => decoded.getChannelData(i));
      for (let i = 0; i < count; i++) {
        const sample = Math.max(-1, Math.min(1, channels.reduce((sum, ch) => sum + ch[i], 0) / channels.length));
        view.setInt16(44 + i * 2, sample < 0 ? sample * 32768 : sample * 32767, true);
      }
      return new File([buffer], 'voice-note.wav', {type: 'audio/wav'});
    } finally { await context.close(); }
  };
})();
