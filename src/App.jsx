import { useState, useRef, useEffect } from 'react'
import { PROVIDERS, ask } from './providers.js'
import { buildSystem } from './orion.js'
import { loadSettings, saveSettings, loadChat, saveChat } from './storage.js'
import './settings.css'

export default function App() {
  const [settings, setSettings] = useState(loadSettings)
  const [msgs, setMsgs] = useState(loadChat)
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [modelMenu, setModelMenu] = useState(false)
  const [screen, setScreen] = useState('chat')
  const endRef = useRef(null)

  useEffect(() => { saveChat(msgs) }, [msgs])
  useEffect(() => { saveSettings(settings) }, [settings])
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [msgs, loading])

  const provider = settings.provider
  const update = (patch) => setSettings((s) => ({ ...s, ...patch }))
  const setKey = (p, v) => setSettings((s) => ({ ...s, keys: { ...s.keys, [p]: v } }))
  const setModelId = (p, v) => setSettings((s) => ({ ...s, models: { ...s.models, [p]: v } }))

  const send = async () => {
    const t = text.trim()
    if (!t || loading) return
    const next = [...msgs, { role: 'user', content: t }]
    setMsgs(next)
    setText('')
    setLoading(true)
    const via = PROVIDERS[provider].label
    try {
      const history = next
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .map((m) => ({ role: m.role, content: m.content }))
      const reply = await ask(provider, {
        apiKey: settings.keys[provider],
        model: settings.models[provider],
        system: buildSystem(settings.extra),
        history,
        onToken: (soFar) => {
          setMsgs((m) => {
            const last = m[m.length - 1]
            if (last && last.streaming) {
              return [...m.slice(0, -1), { ...last, content: soFar }]
            }
            return [...m, { role: 'assistant', content: soFar, via, streaming: true }]
          })
        }
      })
      setMsgs((m) => {
        const last = m[m.length - 1]
        const done = { role: 'assistant', content: reply, via }
        if (last && last.streaming) return [...m.slice(0, -1), done]
        return [...m, done]
      })
    } catch (e) {
      setMsgs((m) => {
        const last = m[m.length - 1]
        const base = last && last.streaming ? [...m.slice(0, -1), { ...last, streaming: false }] : m
        return [...base, { role: 'error', content: e.message }]
      })
    } finally {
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
        {msgs.length === 0 && (
          <div className="hero">
            <div className="orb" />
            <h1>ORION</h1>
            <p>Naber? Ben Orion. Yaz bana.</p>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} style={{ display: 'contents' }}>
            <div className={'bubble ' + (m.role === 'assistant' ? 'orion' : m.role)}>
              {m.content}
            </div>
            {m.role === 'assistant' && m.via && !m.streaming && <div className="via">{m.via}</div>}
          </div>
        ))}
        {waiting && <div className="bubble orion typing">Orion yazıyor...</div>}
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