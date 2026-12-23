import express from 'express';
const app = express();
app.use('/three', express.static('node_modules/three'));
app.use('/mp', express.static('node_modules/@mediapipe/tasks-vision'));
app.use(express.static('public'));
app.use(express.json({ limit: '16kb' }));
app.get('/api/config', (req, res) => res.json({ googleClientId: process.env.GOOGLE_CLIENT_ID || null }));
const hits = new Map();
app.post('/api/ask', async (req, res) => {
  const key = process.env.GEMINI_API_KEY, question = String(req.body?.question || '').slice(0, 500);
  if (!key) return res.status(503).json({ error: 'No AI service is connected. Add an API key to answer general questions.' });
  const now = Date.now(), recent = (hits.get(req.ip) || []).filter(t => now - t < 60000);
  if (recent.length >= 10) return res.status(429).json({ error: 'Too many questions. Wait a minute.' });
  hits.set(req.ip, [...recent, now]);
  try {
    const turn = (role, text) => ({ role, parts: [{ text: String(text).slice(0, 1000) }] });
    const past = (Array.isArray(req.body.history) ? req.body.history.slice(-4) : []).flatMap(h => [turn('user', h.q), turn('model', h.a)]);
    const model = process.env.AI_MODEL || 'gemini-3.1-flash-lite';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ systemInstruction: { parts: [{ text: 'You are a friendly voice assistant. Answer in one to three short sentences of plain text. You cannot perform actions.' }] },
        contents: [...past, turn('user', question)] }) });
    if (r.status === 429) return res.status(429).json({ error: 'The free AI limit is used up for now. Try again later.' });
    if (!r.ok) throw new Error(`AI API ${r.status} ${await r.text()}`);
    const data = await r.json();
    const answer = data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('');
    if (!answer) throw new Error('Empty AI reply');
    res.json({ answer });
  } catch (e) { console.error(e); res.status(502).json({ error: 'The AI service did not respond.' }); }
});
app.listen(process.env.PORT || 3000, () => console.log('http://localhost:' + (process.env.PORT || 3000)));
