// Small microphone recorder for screens that keep the audio on the device (murajaah, record & compare, family voice).
// start() records until stop() or maxMs; onDone gets {wav: Uint8Array (16 kHz mono), quality, blob}. Nothing is uploaded here.
export function createRecorder(ctx, { maxMs = 8000, onState = () => {}, onDone, onError = () => {} }) {
  let rec = null, stream = null, timer = 0, chunks = [];
  const release = () => { clearTimeout(timer); stream?.getTracks().forEach((x) => x.stop()); stream = null; };
  return {
    get active() { return rec?.state === 'recording'; },
    async toggle() {
      if (rec?.state === 'recording') return rec.stop();
      if (!navigator.mediaDevices?.getUserMedia) return onError('needhttps');
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return onError('denied'); }
      const mime = ctx.pickMime();
      rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); chunks = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = async () => {
        release(); onState(false);
        try { const blob = new Blob(chunks, { type: rec.mimeType }), { wav, quality } = await ctx.toWav16k(blob); onDone({ wav, quality, blob: new Blob([wav], { type: 'audio/wav' }) }); } catch (e) { onError('failed', e); }
      };
      rec.start(); onState(true); timer = setTimeout(() => rec.state === 'recording' && rec.stop(), maxMs);
    },
    cleanup() { if (rec?.state === 'recording') { rec.onstop = null; rec.stop(); } release(); },
  };
}
