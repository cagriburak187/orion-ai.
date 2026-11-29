import { useState, useRef, useEffect } from 'react'
import { PROVIDERS, ask } from './providers.js'
import { buildSystem } from './orion.js'
import { loadSettings, saveSettings, loadChat, saveChat } from './storage.js'
import { TOOL_PROMPT, TOOL_LABELS, parseToolCall, stripCalls, runTool } from './tools.js'
import './settings.css'

const MAX_TOOL = 2

export default function App() {
  const [settings, setSettings] = useState(loadSettings)
  const [msgs, setMsgs] = useState(loadChat)
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(false)
  const [toolStatus, setToolStatus] = useState('')
  const [drawer, setDrawer] = useState(false)
  const [modelMenu, setModelMenu] = useState(false)
  const [screen, setScreen] = useState('chat')
  const endRef = useRef(null)

  useEffect(() => { saveChat(msgs) }, [msgs])
  useEffect(() => { saveSettings(settings) }, [settings])
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [msgs, loading, toolStatus])

  const provider = settings.provider
  const update = (patch) => setSettings((s) => ({ ...s, ...patch }))
  const setKey = (p, v) => setSettings((s) => ({ ...s, keys: { ...s.keys, [p]: v } }))
  const setModelId = (p, v) => setSettings((s) => ({ ...s, models: { ...s.models, [p]: v } }))

  const send = async () => {
    const t = text.trim()
    if (!t || loading) return
    let convo = [...msgs, { role: 'user', content: t }]
    setMsgs(convo)
    setText('')
    setLoading(true)
    const via = PROVIDERS[provider].label

    const showFinal = (content) =>
      setMsgs((m) => {
        const last = m[m.length - 1]
        const done = { role: 'assistant', content, via }
        if (last && last.streaming) return [...m.slice(0, -1), done]
        return [...m, done]
      })

    try {
      for (let round = 0; round <= MAX_TOOL; round++) {
        const history = convo
          .filter((m) => m.role === 'user' || m.role === 'assistant')
          .map((m) => ({ role: m.role, content: m.content }))
        const reply = await ask(provider, {
          apiKey: settings.keys[provider],
          model: settings.models[provider],
          system: buildSystem(settings.extra) + TOOL_PROMPT,
          history,
          onToken: (soFar) => {
            if (soFar.trimStart().startsWith('[[')) return
            setMsgs((m) => {
              const last = m[m.length - 1]
              if (last && last.streaming) {
                return [...m.slice(0, -1), { ...last, content: soFar }]
              }
              return [...m, { role: 'assistant', content: soFar, via, streaming: true }]
            })
          }
        })

        const call = parseToolCall(reply)
        if (call && round < MAX_TOOL) {
          setToolStatus(TOOL_LABELS[call.name] || '🔧 Araç çalışıyor...')
          let result
          try {
            result = await runTool(call.name, call.arg)
          } catch (e) {
            result = 'HATA: ' + e.message
          }
          convo = [
            ...convo,
            { role: 'assistant', content: reply, hidden: true },
            { role: 'user', content: 'ARAÇ SONUCU: ' + result, hidden: true }
          ]
          setMsgs(convo)
          continue
        }

        showFinal(stripCalls(reply) || '(araç çağrısı tamamlanamadı, tekrar dene)')
        break
      }
    } catch (e) {
      setMsgs((m) => {
        const last = m[m.length - 1]
        const base = last && last.streaming ? [...m.slice(0, -1), { ...last, streaming: false }] : m
        return [...base, { role: 'error', content: e.message }]
      })
    } finally {
      setToolStatus('')
      setLoading(false)
    }
  }

  const newChat = () => {
    setMsgs([])
    setDrawer(false)
  }

  if (screen === 'settings') {
    return (
      <div className="app">
        <header className="top">
          <button className="icon" onClick={() => setScreen('chat')}>←</button>
          <div className="logo">AYARLAR</div>
          <div style={{ width: 44 }} />
        </header>
        <main className="settings">
          {Object.entries(PROVIDERS).map(([id, p]) => (
            <section key={id} className="card">
              <h3>{p.label}</h3>
              <label>API anahtarı</label>
              <input
                type="password"
                autoComplete="off"
                value={settings.keys[id]}
                onChange={(e) => setKey(id, e.target.value)}
                placeholder="anahtarı yapıştır"
              />
              <label>Model ID</label>
              <input
                value={settings.models[id]}
                onChange={(e) => setModelId(id, e.target.value)}
              />
              <div className="status">
                {settings.keys[id] ? '✅ anahtar girildi' : '⚪ anahtar yok'}
              </div>
            </section>
          ))}
          <section className="card">
            <h3>Orion'a ek talimat</h3>
            <textarea
              rows={4}
              value={settings.extra}
              onChange={(e) => update({ extra: e.target.value })}
              placeholder="Örn: Bana hep bro diye hitap et"
            />
          </section>
        </main>
      </div>
    )
  }

  const waiting = loading && !(msgs.length && msgs[msgs.length - 1].streaming)
  const visible = msgs.filter((m) => !m.hidden)

  return (
    <div className="app">
      <header className="top">
        <button className="icon" onClick={() => setDrawer(true)}>☰</button>
        <div className="logo">ORION</div>
        <button className="chip" onClick={() => setModelMenu(!modelMenu)}>
          {PROVIDERS[provider].label} ▾
        </button>
        {modelMenu && (
          <div className="menu">
            {Object.entries(PROVIDERS).map(([id, p]) => (
              <button
                key={id}
                className={id === provider ? 'on' : ''}
                onClick={() => {
                  update({ provider: id })
                  setModelMenu(false)
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className="chat">
        {visible.length === 0 && (
          <div className="hero">
            <div className="orb" />
            <h1>ORION</h1>
            <p>Naber? Ben Orion. Yaz bana.</p>
          </div>
        )}
        {visible.map((m, i) => (
          <div key={i} style={{ display: 'contents' }}>
            <div className={'bubble ' + (m.role === 'assistant' ? 'orion' : m.role)}>
              {m.content}
            </div>
            {m.role === 'assistant' && m.via && !m.streaming && <div className="via">{m.via}</div>}
          </div>
        ))}
        {waiting && <div className="bubble orion typing">{toolStatus || 'Orion yazıyor...'}</div>}
        <div ref={endRef} />
      </main>

      <footer className="bar">
        <button className="icon">🎙️</button>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()}
          placeholder="Orion'a yaz..."
        />
        <button className="send" onClick={send}>➤</button>
      </footer>

      {drawer && <div className="shade" onClick={() => setDrawer(false)} />}
      <aside className={'drawer' + (drawer ? ' open' : '')}>
        <div className="logo">ORION</div>
        <button className="new" onClick={newChat}>+ Yeni sohbet</button>
        <div className="label">Sohbet geçmişi</div>
        <div className="empty">Geçmiş listesi Aşama 4'te geliyor</div>
        <div className="grow" />
        <button
          className="ghost"
          onClick={() => {
            setDrawer(false)
            setScreen('settings')
          }}
        >
          ⚙️ Ayarlar
        </button>
      </aside>
    </div>
  )
}