import { CapacitorHttp } from '@capacitor/core'

export const PROVIDERS = {
  anthropic: { label: 'Claude', url: 'https://api.anthropic.com/v1/messages' },
  gemini: { label: 'Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/models/' },
  groq: { label: 'Groq', url: 'https://api.groq.com/openai/v1/chat/completions' }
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

function errFromData(d, status) {
  if (d && d.error && d.error.message) return d.error.message
  if (d && typeof d === 'object') return JSON.stringify(d)
  return String(d || status)
}

async function readError(res) {
  try {
    return errFromData(await res.json(), res.status)
  } catch {
    return res.status + ' ' + res.statusText
  }
}

function build(provider, { apiKey, model, system, messages }, stream) {
  const p = PROVIDERS[provider]
  if (provider === 'anthropic') {
    return {
      url: p.url,
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: { model, max_tokens: 1024, system, messages, ...(stream ? { stream: true } : {}) }
    }
  }
  if (provider === 'gemini') {
    return {
      url: p.url + encodeURIComponent(model) + (stream ? ':streamGenerateContent?alt=sse' : ':generateContent'),
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: {
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }]
        }))
      }
    }
  }
  return {
    url: p.url,
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + apiKey },
    body: {
      model,
      messages: [{ role: 'system', content: system }, ...messages],
      ...(stream ? { stream: true } : {})
    }
  }
}

function textFromJson(provider, j) {
  if (provider === 'anthropic') {
    return (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('')
  }
  if (provider === 'gemini') {
    const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []
    return parts.map((x) => x.text || '').join('')
  }
  return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || ''
}

function deltaFromEvent(provider, ev) {
  if (provider === 'anthropic') {
    return ev.type === 'content_block_delta' && ev.delta && ev.delta.type === 'text_delta' ? ev.delta.text : ''
  }
  if (provider === 'gemini') return textFromJson('gemini', ev)
  return (ev.choices && ev.choices[0] && ev.choices[0].delta && ev.choices[0].delta.content) || ''
}

function eatLines(provider, lines, state, onToken) {
  for (const raw of lines) {
    const line = raw.trim()
    if (!line.startsWith('data:')) continue
    const payload = line.slice(5).trim()
    if (!payload || payload === '[DONE]') continue
    let ev
    try { ev = JSON.parse(payload) } catch { continue }
    const d = deltaFromEvent(provider, ev)
    if (d) {
      state.full += d
      if (onToken) onToken(state.full)
    }
  }
}

async function streamAsk(provider, args, onToken) {
  const r = build(provider, args, true)
  const res = await fetch(r.url, { method: 'POST', headers: r.headers, body: JSON.stringify(r.body) })
  if (!res.ok) throw new Error(await readError(res))
  const state = { full: '' }

  if (!res.body || !res.body.getReader) {
    eatLines(provider, (await res.text()).split('\n'), state, onToken)
    return state.full
  }

  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buf += dec.decode(value, { stream: true })
      const lines = buf.split('\n')
      buf = lines.pop()
      eatLines(provider, lines, state, onToken)
    }
    if (buf) eatLines(provider, [buf], state, onToken)
  } catch (e) {
    if (!state.full) throw e
  }
  return state.full
}

async function plainAsk(provider, args) {
  const r = build(provider, args, false)
  const res = await CapacitorHttp.request({
    url: r.url,
    method: 'POST',
    headers: r.headers,
    data: r.body
  })
  if (res.status < 200 || res.status >= 300) throw new Error(errFromData(res.data, res.status))
  const j = typeof res.data === 'string' ? JSON.parse(res.data) : res.data
  return textFromJson(provider, j)
}

export async function ask0ld(provider, { apiKey, model, system, history, onToken }) {
export async function ask(provider, { apiKey, model, system, history, onToken }) {
  if (!apiKey) {
    throw new Error('Bu sağlayıcı için API anahtarı yok. Menüden Ayarlar\'a girip anahtarı ekle.')
  }
  const args = { apiKey, model, system, messages: normalize(history) }
  let got = false
  let cancelled = false
  let out = ''
  try {
    try {
      out = await Promise.race([
        streamAsk(provider, args, (t) => {
          if (cancelled) return
          got = true
          if (onToken) onToken(t)
        }),
        new Promise((_, rej) =>
          setTimeout(() => {
            if (!got) {
              cancelled = true
              rej(new Error('__timeout'))
            }
          }, 8000)
        )
      ])
    } catch (e) {
      if (!(e instanceof TypeError) && e.message !== '__timeout') throw e
      cancelled = true
      out = await plainAsk(provider, args)
    }
  } catch (e) {
    if (e instanceof TypeError) throw new Error('Bağlantı hatası. İnterneti kontrol et.')
    throw e
  }
  if (!out) throw new Error('Model boş cevap döndü (güvenlik filtresi olabilir). Başka türlü sormayı dene.')
  return out
}
  if (!apiKey) {
    throw new Error('Bu sağlayıcı için API anahtarı yok. Menüden Ayarlar\'a girip anahtarı ekle.')
  }
  const args = { apiKey, model, system, messages: normalize(history) }
  let out = ''
  try {
    try {
      out = await streamAsk(provider, args, onToken)
    } catch (e) {
      if (!(e instanceof TypeError)) throw e
      out = await plainAsk(provider, args)
    }
  } catch (e) {
    if (e instanceof TypeError) throw new Error('Bağlantı hatası. İnterneti kontrol et.')
    throw e
  }
  if (!out) throw new Error('Model boş cevap döndü (güvenlik filtresi olabilir). Başka türlü sormayı dene.')
  return out
}