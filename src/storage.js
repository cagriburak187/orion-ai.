const SK = 'orion_settings_v1'
const CK = 'orion_chat_v1'

export const DEFAULTS = {
  provider: 'groq',
  keys: { anthropic: '', openai: '', groq: '' },
  models: {
    anthropic: 'claude-sonnet-5-5',
    openai: 'gpt-4o-mini',
    groq: 'llama-3.3-70b-versatile'
  },
  extra: ''
}

export function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(SK)) || {}
    return {
      ...DEFAULTS,
      ...s,
      keys: { ...DEFAULTS.keys, ...(s.keys || {}) },
      models: { ...DEFAULTS.models, ...(s.models || {}) }
    }
  } catch {
    return DEFAULTS
  }
}

export function saveSettings(s) {
  try { localStorage.setItem(SK, JSON.stringify(s)) } catch {}
}

export function loadChat() {
  try { return JSON.parse(localStorage.getItem(CK)) || [] } catch { return [] }
}

export function saveChat(c) {
  try { localStorage.setItem(CK, JSON.stringify(c)) } catch {}
}