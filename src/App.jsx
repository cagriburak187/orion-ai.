import { useState, useRef, useEffect } from 'react'

const MODELS = ['Claude', 'GPT', 'Gemini', 'DeepSeek', 'Groq', 'OpenRouter']

export default function App() {
  const [drawer, setDrawer] = useState(false)
  const [modelMenu, setModelMenu] = useState(false)
  const [model, setModel] = useState('Claude')
  const [text, setText] = useState('')
  const [msgs, setMsgs] = useState([])
  const endRef = useRef(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [msgs])

  const send = () => {
    const t = text.trim()
    if (!t) return
    setMsgs((m) => [
      ...m,
      { role: 'user', text: t },
      { role: 'orion', text: 'Beynim henüz bağlı değil, Aşama 2\'de gerçek modele bağlanıyorum 😎' }
    ])
    setText('')
  }

  const newChat = () => {
    setMsgs([])
    setDrawer(false)
  }

  return (
    <div className="app">
      <header className="top">
        <button className="icon" onClick={() => setDrawer(true)}>☰</button>
        <div className="logo">ORION</div>
        <button className="chip" onClick={() => setModelMenu(!modelMenu)}>
          {model} ▾
        </button>
        {modelMenu && (
          <div className="menu">
            {MODELS.map((m) => (
              <button
                key={m}
                className={m === model ? 'on' : ''}
                onClick={() => {
                  setModel(m)
                  setModelMenu(false)
                }}
              >
                {m}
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
          <div key={i} className={'bubble ' + m.role}>
            {m.text}
          </div>
        ))}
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
        <div className="empty">Henüz sohbet yok</div>
        <div className="grow" />
        <button className="ghost">⚙️ Ayarlar</button>
      </aside>
    </div>
  )
}