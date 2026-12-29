# Previously On

A local MVP following the attached Opening, Loader, Shelf, Bookmark, and Recap screens, with a replayable episode timeline, page or voice-note bookmarking, spoiler-aware recap text, and spoken audio.

## Start on Windows

Open PowerShell in this folder. Python 3.12 is fine.

```powershell
python -m pip install -r requirements.txt
$env:SARVAM_API_KEY = "paste-your-Sarvam-key-here"
python -m uvicorn app:app --reload
```

Open <http://127.0.0.1:8000>. Keep that PowerShell window running. The key stays on the local server and is never sent to the browser.

## Try the flow

1. Open **Shelf** and choose a book or **Bookmark** to save a stop.
2. Snap or upload a clear photo of the last page, record a short voice note, or add both. Document AI text is checked for a likely printed page number when you leave that field blank.
3. Press **Save bookmark**. Each stop becomes an episode card on the shelf.
4. On return, press **Play my recap** or select an older episode card.
5. Choose a language on **Recap**. The script fades in one sentence at a time during playback; the final question stays visible at the end.

Episode history and generated audio are stored in this browser's local storage. Clear browser storage to remove them. Image and voice uploads are sent to Sarvam for processing and are not saved by this local app.

## Sarvam APIs used

- Document AI Parse for page photos
- Saaras v4 speech-to-text for voice notes (keep notes under 30 seconds)
- Sarvam 105B Conversations for the recap
- Bulbul text-to-speech for audio

Use an image with readable print and a voice note recorded close to the microphone. This is a demo; review generated summaries against the page, since OCR and AI can make mistakes. The page-number detector is best-effort and may need manual correction.

## Input validation

Page photos must be single-frame JPG or PNG images under 10 MB and 20 megapixels. The server decodes and re-encodes them before sending them to Document AI. Voice recordings are converted to PCM WAV and limited to 30 seconds. Book titles, page numbers, language selections, and API request fields are validated on the server.

For public deployment, add authentication, rate limiting, and infrastructure-level request limits to protect your Sarvam API quota. Input validation alone cannot prevent all abuse.
