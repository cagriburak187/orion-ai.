export const PROVIDERS = {
  anthropic: { label: 'Claude', url: 'https://api.anthropic.com/v1/messages' },
  gemini: { label: 'Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/models/' },
  groq: { label: 'Groq', url: 'https://api.groq.com/openai/v1/chat/completions' }
}

async function readError(res) {
  try {
    const j = await res.json()
    return (j.error && j.error.message) || JSON.stringify(j)
  } catch {
    return res.status + ' ' + res.statusText
  }
}

function normalize(history) {
  const out = []
  for (const m of history) {
    const last = out[out.length - 1]
    if (last && last.role === m.role) last.content += '\n' + m.content
    else out.push({ role: m.role, content: m.content })
  }
  return out
}

export async function ask(provider, { apiKey, model, system, history }) {
  if (!apiKey) {
    throw new Error('Bu sağlayıcı için API anahtarı yok. Menüden Ayarlar\'a girip anahtarı ekle.')
  }
  const p = PROVIDERS[provider]
  const messages = normalize(history)
  try {
    if (provider === 'anthropic') {
      const res = await fetch(p.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true'
        },
        body: JSON.stringify({ model, max_tokens: 1024, system, messages })
      })
      if (!res.ok) throw new Error(await readError(res))
      const j = await res.json()
      return j.content.filter((b) => b.type === 'text').map((b) => b.text).join('')
    }

    if (provider === 'gemini') {
      const res = await fetch(p.url + encodeURIComponent(model) + ':generateContent', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: messages.map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.content }]
          }))
        })
      })
      if (!res.ok) throw new Error(await readError(res))
      const j = await res.json()
      const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []
      const out = parts.map((x) => x.text || '').join('')
      if (!out) throw new Error('Gemini boş cevap döndü (güvenlik filtresi olabilir). Başka türlü sormayı dene.')
      return out
    }

    const res = await fetch(p.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + apiKey },
      body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, ...messages] })
    })
    if (!res.ok) throw new Error(await readError(res))
    const j = await res.json()
    return (j.choices && j.choices[0] && j.choices[0].message.content) || ''
  } catch (e) {
    if (e instanceof TypeError) throw new Error('Bağlantı hatası. İnterneti kontrol et.')
    throw e
  }
}