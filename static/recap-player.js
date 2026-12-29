// Unlock playback during the user's tap, before the recap API responds.
class RecapPlayer {
  constructor(audio, onUpdate, onState) {
    this.audio = audio;
    this.onUpdate = onUpdate;
    this.onState = onState;
    this.context = null;
    this.source = null;
    this.buffer = null;
    this.key = '';
    this.offset = 0;
    this.started = 0;
    this.frame = 0;
    this.generation = 0;
    this.playing = false;
    this.native = false;
    audio.addEventListener('timeupdate', () => { if (this.native) onUpdate(); });
    audio.addEventListener('ended', () => {
      if (this.native) { this.playing = false; this.offset = 0; onState('ended'); }
    });
  }
  unlock() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    try {
      this.context ||= new AudioContextClass();
      if (this.context.state === 'suspended') this.context.resume().catch(() => {});
    } catch { /* Native audio remains available. */ }
  }
  get currentTime() {
    if (this.native) return this.audio.currentTime || 0;
    return this.offset + (this.playing ? this.context.currentTime - this.started : 0);
  }
  get duration() {
    return this.native ? this.audio.duration : this.buffer?.duration || 0;
  }
  tick() {
    this.onUpdate();
    if (this.playing && !this.native) this.frame = requestAnimationFrame(() => this.tick());
  }
  pause() {
    if (!this.playing) return;
    this.offset = this.currentTime;
    this.playing = false;
    cancelAnimationFrame(this.frame);
    if (this.native) this.audio.pause();
    if (this.source) {
      this.source.onended = null;
      this.source.stop();
      this.source.disconnect();
      this.source = null;
    }
    this.onState('paused');
  }
  reset() {
    this.generation++;
    this.pause();
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    this.offset = 0;
    this.native = false;
  }
  async play(base64, mime = 'audio/mpeg') {
    if (this.playing) return;
    const generation = ++this.generation;
    if (this.context) {
      try {
        if (this.context.state === 'suspended') await this.context.resume();
        if (this.context.state !== 'running') throw Error('Audio needs a tap.');
        if (this.key !== base64 || !this.buffer) {
          const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
          const decoded = await this.context.decodeAudioData(bytes.buffer);
          if (generation !== this.generation) return;
          this.buffer = decoded;
          this.key = base64;
          this.offset = 0;
        }
        if (generation !== this.generation) return;
        this.native = false;
        if (this.offset >= this.buffer.duration) this.offset = 0;
        const source = this.context.createBufferSource();
        source.buffer = this.buffer;
        source.connect(this.context.destination);
        this.source = source;
        this.started = this.context.currentTime;
        source.onended = () => {
          if (this.source !== source) return;
          source.disconnect();
          this.source = null;
          this.playing = false;
          this.offset = 0;
          cancelAnimationFrame(this.frame);
          this.onState('ended');
        };
        source.start(0, this.offset);
        this.playing = true;
        this.onState('playing');
        this.tick();
        return;
      } catch { /* Try native playback if decoding or Web Audio is unavailable. */ }
    }
    if (generation !== this.generation) return;
    this.native = true;
    this.audio.src = 'data:' + mime + ';base64,' + base64;
    try {
      await this.audio.play();
      if (generation !== this.generation) { this.audio.pause(); return; }
      this.playing = true;
      this.onState('playing');
    } catch {
      this.playing = false;
      this.onState('blocked');
    }
  }
}
