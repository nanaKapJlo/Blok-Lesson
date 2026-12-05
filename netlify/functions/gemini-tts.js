// Серверная функция голоса Gemini TTS (тот же формат, что ждёт страница и первый сайт).
// Ключ: переменная окружения GEMINI_API_KEY. POST {text, voice} → {audio: base64 PCM 24 кГц, model}
const MODELS = ['gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts'];
const VOICES = ['Charon', 'Orus', 'Puck', 'Fenrir', 'Algenib', 'Kore', 'Aoede', 'Leda', 'Zephyr'];
const reply = (status, obj) => ({ statusCode: status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, body: JSON.stringify(obj) });

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'POST only' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return reply(500, { error: 'На сервере не задан GEMINI_API_KEY' });
  let b; try { b = JSON.parse(event.body || '{}'); } catch (e) { return reply(400, { error: 'bad json' }); }
  const text = String(b.text || '').slice(0, 1500).trim();
  const voice = VOICES.includes(b.voice) ? b.voice : 'Charon';
  if (!text) return reply(400, { error: 'text required' });
  const details = [];
  for (const model of MODELS) {
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ parts: [{ text }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } } })
      });
      const d = await r.json().catch(() => ({}));
      const audio = d.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (r.ok && audio) return reply(200, { audio, model });
      details.push(model + ': ' + ((d.error && d.error.message) || 'HTTP ' + r.status));
    } catch (e) { details.push(model + ': ' + e.message); }
  }
  return reply(502, { error: 'Gemini TTS недоступен', details });
};
