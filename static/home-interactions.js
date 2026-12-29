(() => {
  const touchMode = window.matchMedia('(max-width: 760px), (hover: none), (pointer: coarse)');
  const props = [
    [document.getElementById('vinylToggle'), 'vinyl'],
    [document.getElementById('plantToggle'), 'plant'],
    [document.getElementById('hangingPlant'), 'hanging']
  ].filter(([element]) => element);
  let context;
  let lastSound = 0;

  function softSound(kind) {
    if (document.hidden || performance.now() - lastSound < 180) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    try {
      context ||= new AudioContextClass();
      // Browsers require a user gesture before audio can start.
      if (context.state !== 'running') return;
      lastSound = performance.now();
      const now = context.currentTime;
      const notes = {
        lamp: [440, 554], vinyl: [330, 392],
        plant: [523, 659], hanging: [392, 494]
      }[kind];
      notes.forEach((frequency, index) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const start = now + index * .045;
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(.018 / (index + 1), start + .018);
        gain.gain.exponentialRampToValueAtTime(.0001, start + .24);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(start);
        oscillator.stop(start + .25);
        oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
      });
    } catch { /* Audio feedback is optional. */ }
  }

  function activateAudio() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    try {
      context ||= new AudioContextClass();
      if (context.state === 'suspended') context.resume().catch(() => {});
    } catch {}
  }
  document.addEventListener('pointerdown', activateAudio, { once: true, capture: true });
  document.addEventListener('keydown', activateAudio, { once: true, capture: true });

  props.forEach(([element, kind]) => {
    element.setAttribute('role', 'button');
    element.setAttribute('aria-pressed', 'false');
    const toggle = () => {
      const active = element.classList.toggle('touch-active');
      element.setAttribute('aria-pressed', String(active));
      softSound(kind);
    };
    element.addEventListener('click', event => {
      if (touchMode.matches || event.pointerType === 'touch' || event.detail === 0) toggle();
      else softSound(kind);
    });
    element.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggle();
      }
    });
    element.addEventListener('pointerenter', event => {
      if (!touchMode.matches && event.pointerType === 'mouse') softSound(kind);
    });
  });
  ['floorLamp', 'tableLamp'].forEach(id => {
    document.getElementById(id)?.addEventListener('click', () => softSound('lamp'));
  });
  touchMode.addEventListener('change', () => {
    props.forEach(([element]) => {
      element.classList.remove('touch-active');
      element.setAttribute('aria-pressed', 'false');
    });
  });
})();
