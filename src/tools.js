import { Geolocation } from '@capacitor/geolocation'

export const TOOL_PROMPT = `

ARAÇLAR:
Gerçek zamanlı bilgi gerektiğinde şu araçları kullanabilirsin. Aracı çağırmak için cevabına SADECE o tek satırı yaz, başka hiçbir şey ekleme:
[[ARAC:hava|şehir adı]] -> o şehrin güncel hava durumu ve 3 günlük tahmini. Kullanıcı yer belirtmediyse ya da "bulunduğum yer", "burası" derse [[ARAC:hava|]] yaz, kullanıcının konumundaki hava alınır.
[[ARAC:konum]] -> kullanıcının şu anki koordinatları.
[[ARAC:zaman]] -> şu anki tarih ve saat.
Sonra sistem sana "ARAÇ SONUCU:" ile başlayan bir mesaj gönderir. O sonuca bakıp kullanıcıya kendi üslubunla cevap ver. Araç etiketini kullanıcıya asla gösterme.
Araç gerekmiyorsa normal cevap ver. Araç hata dönerse dürüstçe söyle, veri uydurma.`

export const TOOL_LABELS = {
  hava: '🌤️ Hava durumuna bakıyorum...',
  konum: '📍 Konumuna bakıyorum...',
  zaman: '🕒 Saate bakıyorum...'
}

const RE = /\[\[ARAC:\s*([a-zA-Z]+)\s*(?:\|([^\]]*))?\]\]/

export function parseToolCall(text) {
  const m = RE.exec(text || '')
  if (!m) return null
  return { name: m[1].toLowerCase(), arg: (m[2] || '').trim() }
}

export function stripCalls(text) {
  return (text || '').replace(/\[\[ARAC:[^\]]*\]\]/g, '').trim()
}

const WMO = {
  0: 'açık', 1: 'çoğunlukla açık', 2: 'parçalı bulutlu', 3: 'kapalı',
  45: 'sisli', 48: 'kırağılı sis',
  51: 'hafif çisenti', 53: 'çisenti', 55: 'yoğun çisenti',
  61: 'hafif yağmur', 63: 'yağmur', 65: 'şiddetli yağmur',
  71: 'hafif kar', 73: 'kar', 75: 'yoğun kar',
  80: 'hafif sağanak', 81: 'sağanak', 82: 'şiddetli sağanak',
  95: 'fırtına', 96: 'dolu ihtimalli fırtına', 99: 'şiddetli dolu fırtınası'
}

async function getJson(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error('Servis hatası: ' + res.status)
  return res.json()
}

async function getCoords() {
  try {
    const p = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 15000 })
    return { lat: p.coords.latitude, lon: p.coords.longitude }
  } catch {
    throw new Error('Konuma erişilemedi. Konum izni verilmemiş ya da telefonda konum kapalı olabilir.')
  }
}

async function weather(arg) {
  let lat
  let lon
  let name
  if (arg) {
    const g = await getJson(
      'https://geocoding-api.open-meteo.com/v1/search?count=1&language=tr&name=' + encodeURIComponent(arg)
    )
    const r = g.results && g.results[0]
    if (!r) throw new Error('"' + arg + '" diye bir yer bulunamadı.')
    lat = r.latitude
    lon = r.longitude
    name = r.name + (r.country ? ', ' + r.country : '')
  } else {
    const c = await getCoords()
    lat = c.lat
    lon = c.lon
    name = 'kullanıcının bulunduğu yer'
  }
  const f = await getJson(
    'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
    '&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
    '&timezone=auto&forecast_days=3'
  )
  const c = f.current
  const d = f.daily
  let out = name + ': şu an ' + c.temperature_2m + '°C (hissedilen ' + c.apparent_temperature + '°C), ' +
    (WMO[c.weather_code] || 'durum bilinmiyor') + ', nem %' + c.relative_humidity_2m +
    ', rüzgar ' + c.wind_speed_10m + ' km/s. Tahmin: '
  out += d.time
    .map((day, i) =>
      day + ' -> ' + (WMO[d.weather_code[i]] || '?') + ', ' + d.temperature_2m_min[i] + '/' +
      d.temperature_2m_max[i] + '°C, yağış ihtimali %' + d.precipitation_probability_max[i]
    )
    .join(' | ')
  return out
}

export async function runTool(name, arg) {
  if (name === 'hava') return weather(arg)
  if (name === 'konum') {
    const c = await getCoords()
    return 'Kullanıcının konumu: enlem ' + c.lat.toFixed(4) + ', boylam ' + c.lon.toFixed(4)
  }
  if (name === 'zaman') {
    return new Date().toLocaleString('tr-TR', { dateStyle: 'full', timeStyle: 'short' })
  }
  throw new Error('Bilinmeyen araç: ' + name)
}