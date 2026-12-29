let recapRequest = 0;
let speechRequest = 0;
const recapPlayer = new RecapPlayer(document.getElementById('audio'), syncCaption, state => {
  const button = document.getElementById('playButton');
  button.textContent = state === 'playing' ? 'Pause recap' : 'Play recap';
  if (state === 'blocked') setStatus('recapStatus', 'Tap Play recap to listen.');
  else if (state === 'playing') setStatus('recapStatus', 'Playing your recap.');
  else if (state === 'ended') {
    highlightCaption(Math.max(0, captionSegments.length - 1));
    setStatus('recapStatus', 'Recap finished.');
  }
});

function renderCaption(text) {
  const root = $('recapText');
  root.replaceChildren();
  captionSegments = [];
  const pieces = (text.match(/[^.!?।]+(?:[.!?।]+|$)/gu) || [text]).map(s => s.trim()).filter(Boolean);
  for (const piece of pieces) {
    const span = document.createElement('span');
    span.className = 'caption-sentence';
    span.textContent = piece;
    root.append(span);
    captionSegments.push({el: span, weight: (piece.match(/\S+/gu) || []).length + (/[.!?।]$/.test(piece) ? 1.1 : 0)});
  }
  if (!captionSegments.length) root.textContent = text;
  else highlightCaption(0);
  $('recapPaperText').textContent = text;
}
function highlightCaption(index) {
  captionSegments.forEach((s, i) => {
    s.el.classList.toggle('active', i === index);
    s.el.classList.toggle('past', i < index);
  });
}
function syncCaption() {
  if (!captionSegments.length || !Number.isFinite(recapPlayer.duration) || !recapPlayer.duration) return;
  const total = captionSegments.reduce((n, s) => n + s.weight, 0);
  const position = recapPlayer.currentTime / recapPlayer.duration * total;
  let passed = 0, index = captionSegments.length - 1;
  for (let i = 0; i < captionSegments.length; i++) {
    passed += captionSegments[i].weight;
    if (position < passed) { index = i; break; }
  }
  highlightCaption(index);
}
function renderRecap() {
  const ep = selected();
  $('recapLanguage').textContent = language;
  $('language').value = language;
  $('recapPage').textContent = 'Previously: page ' + (ep?.page || '—');
  $('recapDate').textContent = ep?.savedAt ? 'Saved ' + age(ep.savedAt) : '';
  $('playButton').disabled = false;
  $('playButton').textContent = 'Play recap';
  setStatus('recapStatus', '');
  if (ep?.recap && ep.language === language && ep.recapVersion === 3) renderCaption(ep.recap);
  else {
    $('recapPaperText').textContent = 'Your recap will appear here.';
    $('recapText').textContent = ep ? 'Your recap is ready to write.' : 'Save a page first.';
    captionSegments = [];
    $('playButton').textContent = 'Make my recap';
  }
}
function recapVisible(ep, lang) {
  return selected()?.id === ep.id && language === lang &&
    !!document.querySelector('[data-panel="recap"].active');
}
async function requestSpeech(ep) {
  const lang = language, text = ep.recap, request = ++speechRequest;
  if (recapVisible(ep, lang)) {
    $('playButton').disabled = true;
    $('playButton').textContent = 'Preparing audio…';
    setStatus('recapStatus', 'Caption ready. Preparing your audio…');
  }
  try {
    if (!ep.audio_base64) {
      const response = await fetch('/api/speech', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({text, language: lang})
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.detail || 'Could not make audio.');
      if (!data.audio_base64) throw Error('No audio was returned. Please try again.');
      if (ep.language !== lang || ep.recap !== text) return;
      ep.audio_base64 = data.audio_base64;
      ep.audio_type = data.audio_type || 'audio/mpeg';
      persist();
    }
    if (request === speechRequest && recapVisible(ep, lang)) {
      $('playButton').disabled = false;
      $('playButton').textContent = 'Play recap';
      await recapPlayer.play(ep.audio_base64, ep.audio_type);
    }
  } catch (error) {
    if (request === speechRequest && recapVisible(ep, lang)) setStatus('recapStatus', readableError(error), true);
  } finally {
    if (request === speechRequest && recapVisible(ep, lang)) $('playButton').disabled = false;
  }
}
async function makeRecap() {
  const ep = selected();
  if (!ep) return;
  recapPlayer.unlock();
  const lang = language, request = ++recapRequest;
  show('recap');
  if (ep.recap && ep.language === lang && ep.recapVersion === 3) {
    await requestSpeech(ep);
    return;
  }
  $('recapText').textContent = 'Writing your recap…';
  $('recapPaperText').textContent = 'Writing your recap…';
  $('playButton').disabled = true;
  $('playButton').textContent = 'Writing recap…';
  setStatus('recapStatus', 'Summarizing your saved page.');
  try {
    const response = await fetch('/api/recap', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({title: ep.title, page: ep.page, context: ep.context, language: lang})
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.detail || 'Could not make the recap.');
    if (!data.recap || data.language !== lang || data.version !== 3) throw Error('Invalid recap response. Please try again.');
    if (request !== recapRequest || language !== lang) return;
    ep.recap = data.recap;
    ep.language = lang;
    ep.recapVersion = data.version;
    ep.audio_base64 = data.audio_base64 || '';
    ep.audio_type = data.audio_type || 'audio/mpeg';
    persist();
    if (recapVisible(ep, lang)) {
      renderCaption(ep.recap);
      await requestSpeech(ep);
    }
  } catch (error) {
    if (request === recapRequest && recapVisible(ep, lang)) {
      $('recapText').textContent = 'Your recap could not be generated yet.';
      $('recapPaperText').textContent = 'Your recap will appear here.';
      $('playButton').disabled = false;
      $('playButton').textContent = 'Try again';
      setStatus('recapStatus', readableError(error), true);
    }
  }
}
document.getElementById('language').addEventListener('change', () => {
  recapPlayer.unlock();
  language = $('language').value;
  recapPlayer.reset();
  ++speechRequest;
  const ep = selected();
  if (ep) makeRecap();
  else renderRecap();
});
document.getElementById('playButton').addEventListener('click', () => {
  recapPlayer.unlock();
  const ep = selected();
  if (!ep) return;
  if (recapPlayer.playing) { recapPlayer.pause(); return; }
  if (ep.recap && ep.language === language && ep.recapVersion === 3) requestSpeech(ep);
  else makeRecap();
});
