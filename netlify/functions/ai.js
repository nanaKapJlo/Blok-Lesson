// Серверная функция ИИ-оценки. Ключи берутся из переменных окружения Netlify и в браузер не попадают:
//   GEMINI_API_KEY — основной (как на первом сайте), GROQ_API_KEY — резерв, GROQ_MODEL — по желанию.
// GET  /.netlify/functions/ai  → {ok:true, providers:[...]}  (страница так узнаёт, что сервер доступен)
// POST /.netlify/functions/ai  {messages:[{role,content}], json, schema, max_tokens, temperature, parts?} → {text, provider}
//   parts — вложения Галереи работ (кадры, страницы PDF, звук) в формате Gemini inlineData; их принимает только Gemini.
const GEMINI_MODELS = ['gemini-flash-latest', 'gemini-2.5-flash'];
const cors = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
const reply = (status, obj) => ({ statusCode: status, headers: cors, body: JSON.stringify(obj) });

async function gemini(key, b) {
  const system = b.messages.filter(m => m.role === 'system').map(m => m.content).join('\n');
  const contents = b.messages.filter(m => m.role !== 'system').map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(m.content) }] }));
  const parts = Array.isArray(b.parts) ? b.parts : [];
  if (parts.length) { const last = contents.filter(c => c.role === 'user').pop(); if (last) last.parts = last.parts.concat(parts); }
  const gc = { maxOutputTokens: Math.max(800, Number(b.max_tokens) || 800) };
  if (b.json) gc.responseMimeType = 'application/json';
  if (b.json && b.schema) gc.responseSchema = b.schema;
  const errs = [];
  for (const model of GEMINI_MODELS) {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(Object.assign({ contents, generationConfig: gc }, system ? { systemInstruction: { parts: [{ text: system }] } } : {}))
    });
    const d = await r.json().catch(() => ({}));
    const text = (((d.candidates || [])[0] || {}).content || {}).parts?.filter(p => !p.thought).map(p => p.text || '').join('') || '';
    if (r.ok && text.trim()) return text;
    errs.push(model + ': ' + ((d.error && d.error.message) || 'HTTP ' + r.status));
  }
  throw new Error(errs.join('; '));
}
async function groq(key, b) {
  const model = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
  const body = { model, messages: b.messages, temperature: b.temperature == null ? 0.4 : b.temperature, max_tokens: (Number(b.max_tokens) || 800) + 700 };
  if (/^openai\/gpt-oss/.test(model)) { body.reasoning_effort = 'low'; body.include_reasoning = false; }
  if (b.json) body.response_format = { type: 'json_object' };
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  const text = d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
  if (!r.ok || !text) throw new Error('Groq ' + r.status + ' ' + ((d.error && d.error.message) || ''));
  return text;
}

exports.handler = async (event) => {
  const gk = process.env.GEMINI_API_KEY || '', qk = process.env.GROQ_API_KEY || '';
  const providers = [gk && 'gemini', qk && 'groq'].filter(Boolean);
  if (event.httpMethod === 'GET') return reply(200, { ok: providers.length > 0, providers });
  if (event.httpMethod !== 'POST') return reply(405, { error: 'POST only' });
  if (!providers.length) return reply(500, { error: 'На сервере не заданы GEMINI_API_KEY / GROQ_API_KEY' });
  let b; try { b = JSON.parse(event.body || '{}'); } catch (e) { return reply(400, { error: 'bad json' }); }
  if (!Array.isArray(b.messages) || !b.messages.length || JSON.stringify(b.messages).length > 60000) return reply(400, { error: 'messages required (до 60 000 символов)' });
  const ALLOWED = /^(image\/(jpeg|png|webp)|application\/pdf|audio\/(wav|mpeg|mp3))$/;
  if (b.parts != null) {
    if (!Array.isArray(b.parts) || b.parts.length > 12 || !b.parts.every(x => x && x.inlineData && ALLOWED.test(x.inlineData.mimeType) && typeof x.inlineData.data === 'string')) return reply(400, { error: 'parts: до 12 вложений image/pdf/audio' });
    if (JSON.stringify(b.parts).length > 5500000) return reply(413, { error: 'вложения больше 5,5 МБ' });
  }
  const list = b.parts && b.parts.length ? providers.filter(p => p === 'gemini') : providers;
  if (!list.length) return reply(500, { error: 'Для анализа файлов на сервере нужен GEMINI_API_KEY' });
  const errs = [];
  for (const p of list) {
    try { return reply(200, { text: p === 'gemini' ? await gemini(gk, b) : await groq(qk, b), provider: p }); }
    catch (e) { errs.push(p + ': ' + String(e.message).slice(0, 300)); }
  }
  return reply(502, { error: errs.join(' | ') });
};
