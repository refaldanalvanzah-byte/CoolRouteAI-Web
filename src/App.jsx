import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import {
  Map as MapIcon, MapPin, Bot, History, Navigation, Search, LocateFixed,
  Layers3, ChevronDown, ChevronUp, Send, Sun, TreePine, Clock3, Route,
  Menu, X, Leaf, ThermometerSun, Sparkles, Trash2, ExternalLink, Info
} from 'lucide-react'

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter'
function distanceMeters(a,b){const r=n=>n*Math.PI/180,dl=r(b.lat-a.lat),dn=r(b.lon-a.lon),x=Math.sin(dl/2)**2+Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(dn/2)**2;return 6371000*2*Math.atan2(Math.sqrt(x),Math.sqrt(1-x))}
function sampleRoute(coords,spacing=35){const out=[];let carry=0;for(let i=1;i<coords.length;i++){const a={lat:coords[i-1][1],lon:coords[i-1][0]},b={lat:coords[i][1],lon:coords[i][0]},len=distanceMeters(a,b);if(!len)continue;const steps=Math.max(1,Math.ceil((len+carry)/spacing));for(let j=0;j<steps;j++){const t=Math.min(1,(spacing-carry+j*spacing)/len);if(t>=0&&t<=1)out.push({lat:a.lat+(b.lat-a.lat)*t,lon:a.lon+(b.lon-a.lon)*t})}carry=(carry+len)%spacing}if(coords.length)out.push({lat:coords.at(-1)[1],lon:coords.at(-1)[0]});return out}
async function getMappedTrees(routes){const pts=routes.flatMap(r=>r.geometry.coordinates),lats=pts.map(p=>p[1]),lons=pts.map(p=>p[0]),bbox=`${Math.min(...lats)-.00045},${Math.min(...lons)-.00045},${Math.max(...lats)+.00045},${Math.max(...lons)+.00045}`,q=`[out:json][timeout:20];(node["natural"="tree"](${bbox});node["natural"="tree_row"](${bbox});way["natural"="tree_row"](${bbox}););out center;`,res=await fetch(OVERPASS_URL,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},body:`data=${encodeURIComponent(q)}`});if(!res.ok)throw Error('Data pohon OpenStreetMap tidak dapat diakses.');const d=await res.json();return(d.elements||[]).map(e=>({lat:e.lat??e.center?.lat,lon:e.lon??e.center?.lon})).filter(x=>Number.isFinite(x.lat)&&Number.isFinite(x.lon))}
function estimateTreeProximity(route,trees){const samples=sampleRoute(route.geometry.coordinates);if(!samples.length||!trees.length)return null;let count=0;for(const p of samples){let nearest=Infinity;for(const t of trees)nearest=Math.min(nearest,distanceMeters(p,t));if(nearest<=22)count++}return Math.round(count/samples.length*100)}

const BEKASI = { name: 'Bekasi', province: 'Jawa Barat', avgTemp: '36°C (Panas/UHI)', lat: -6.2383, lon: 106.9756, shadeIndex: '62% Teduh' }
const CITIES = [
  BEKASI,
  { name: 'Jakarta Pusat', province: 'DKI Jakarta', avgTemp: '34°C (Terik)', lat: -6.1751, lon: 106.8650, shadeIndex: '58% Teduh' },
  { name: 'Surabaya', province: 'Jawa Timur', avgTemp: '35°C (Sangat Panas)', lat: -7.2575, lon: 112.7521, shadeIndex: '50% Teduh' },
  { name: 'Semarang', province: 'Jawa Tengah', avgTemp: '34°C (Lembab/Panas)', lat: -6.9666, lon: 110.4194, shadeIndex: '65% Teduh' },
  { name: 'Medan', province: 'Sumatera Utara', avgTemp: '33°C', lat: 3.5952, lon: 98.6722, shadeIndex: '60% Teduh' },
  { name: 'Denpasar', province: 'Bali', avgTemp: '33°C (Wisata Tropis)', lat: -8.6705, lon: 115.2126, shadeIndex: '72% Teduh' },
  { name: 'Makassar', province: 'Sulawesi Selatan', avgTemp: '34°C (Pesisir Panas)', lat: -5.1477, lon: 119.4327, shadeIndex: '55% Teduh' },
  { name: 'Surakarta (Solo)', province: 'Jawa Tengah', avgTemp: '33°C', lat: -7.5755, lon: 110.8243, shadeIndex: '78% Teduh' }
]

async function geocode(query) {
  const url = new URL('https://nominatim.openstreetmap.org/search')
  url.search = new URLSearchParams({ format: 'jsonv2', q: `${query}, Indonesia`, countrycodes: 'id', limit: '1' })
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Pencarian lokasi gagal (${res.status}).`)
  const data = await res.json()
  if (!data.length) throw new Error(`Lokasi "${query}" tidak ditemukan. Coba nama tempat yang lebih spesifik.`)
  return { lat: Number(data[0].lat), lon: Number(data[0].lon), label: data[0].display_name }
}

function App() {
  const mapElement = useRef(null)
  const mapRef = useRef(null)
  const routeLayers = useRef([])
  const userMarker = useRef(null)
  const destinationMarker = useRef(null)
  const treeMarkers = useRef([])
  const [tab, setTab] = useState('map')
  const [city, setCity] = useState(BEKASI)
  const [startText, setStartText] = useState('Lokasi Saya (GPS)')
  const [destination, setDestination] = useState('')
  const [destinationSuggestions, setDestinationSuggestions] = useState([])
  const [selectedDestination, setSelectedDestination] = useState(null)
  const [showDestinationSuggestions, setShowDestinationSuggestions] = useState(false)
  const [userLocation, setUserLocation] = useState(null)
  const [destinationPlace, setDestinationPlace] = useState(null)
  const [routeInfo, setRouteInfo] = useState(null)
  const [routeOptions, setRouteOptions] = useState([])
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [expanded, setExpanded] = useState(true)
  const [mode3d, setMode3d] = useState(false)
  const [history, setHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem('coolroute-history') || '[]') } catch { return [] }
  })
  const [chat, setChat] = useState([{ role: 'assistant', text: 'Halo! Saya AI Agent CoolRoute. Saya bisa membantu menjelaskan rute dan konsep perjalanan lebih teduh. Analisis keteduhan otomatis berbasis data kanopi masih dalam tahap pengembangan.' }])
  const [chatInput, setChatInput] = useState('')

  
useEffect(() => {
  if (tab !== 'map' || !mapElement.current) return

  const map = L.map(mapElement.current, {
    zoomControl: false
  }).setView([BEKASI.lat, BEKASI.lon], 13)

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map)

  L.control.zoom({ position: 'bottomright' }).addTo(map)

  mapRef.current = map

  const timer = setTimeout(() => {
    map.invalidateSize()
  }, 200)

  return () => {
    clearTimeout(timer)
    map.remove()
    mapRef.current = null
  }
}, [tab])


  useEffect(() => {
    if (!mapRef.current) return
    mapRef.current.setView([city.lat, city.lon], city.name === 'Bekasi' ? 13 : 11)
    setRouteInfo(null); setDestinationPlace(null)
    routeLayers.current.forEach(layer => layer.remove()); routeLayers.current = []
    setRouteOptions([])
    if (destinationMarker.current) { destinationMarker.current.remove(); destinationMarker.current = null }
  }, [city])

  useEffect(() => {
    if (tab === 'map' && mapRef.current) setTimeout(() => mapRef.current.invalidateSize(), 120)
  }, [tab])

  

  const locateMe = () => {
    if (!navigator.geolocation) { setMessage('Browser ini tidak mendukung GPS.'); return }
    setMessage('Meminta izin lokasi perangkat...')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const loc = { lat: coords.latitude, lon: coords.longitude }
        setUserLocation(loc); setStartText('Lokasi Saya (GPS)'); setMessage('Lokasi berhasil ditemukan.')
        mapRef.current?.setView([loc.lat, loc.lon], 16)
        if (userMarker.current) userMarker.current.remove()
        userMarker.current = L.circleMarker([loc.lat, loc.lon], { radius: 8, color: '#fff', weight: 3, fillColor: '#2878d0', fillOpacity: 1 }).addTo(mapRef.current).bindPopup('Lokasi Anda')
      },
      err => setMessage(err.code === 1 ? 'Izin lokasi ditolak. Izinkan akses lokasi di browser.' : 'Lokasi tidak tersedia. Pastikan GPS aktif dan coba lagi.'),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    )
  }

  
const openGoogleMapsNavigation = () => {
  if (!destinationPlace) {
    setMessage('Cari rute terlebih dahulu.')
    return
  }

  // Gunakan titik awal yang sama dengan pencarian rute
  const origin = userLocation || {
    lat: city.lat,
    lon: city.lon
  }

  const params = new URLSearchParams({
    api: '1',
    origin: `${origin.lat},${origin.lon}`,
    destination: `${destinationPlace.lat},${destinationPlace.lon}`,
    travelmode: 'walking'
  })

  window.open(
    `https://www.google.com/maps/dir/?${params.toString()}`,
    '_blank',
    'noopener,noreferrer'
  )
}

  const searchRoute = async (overrideDestination = destination) => {
    if (!overrideDestination.trim()) { setMessage('Masukkan alamat tujuan terlebih dahulu.'); return }
    setLoading(true); setMessage('Sedang mencari lokasi dan rute...')
    try {
      const place = await geocode(overrideDestination.trim())
      setDestinationPlace(place)
      let start = userLocation
      if (!start) start = { lat: city.lat, lon: city.lon }
      const url = `https://router.project-osrm.org/route/v1/foot/${start.lon},${start.lat};${place.lon},${place.lat}?overview=full&geometries=geojson&alternatives=3&steps=false`
      const response = await fetch(url); const data = await response.json()
      if (!response.ok || data.code !== 'Ok' || !data.routes?.length) throw new Error(data.message || 'Layanan rute pejalan kaki belum tersedia pada server demo.')
      let trees=[]; let treeDataAvailable=true
      try {
  trees = await getMappedTrees(data.routes)
  treeDataAvailable = trees.length > 0
} catch (error) {
  console.error('Gagal mengambil data pohon OSM:', error)
  treeDataAvailable = false
}
            treeMarkers.current.forEach(marker => marker.remove())
      treeMarkers.current = []

      if (treeDataAvailable && mapRef.current) {
        trees.slice(0, 500).forEach(tree => {
          const marker = L.circleMarker([tree.lat, tree.lon], {
            radius: 4,
            color: '#14532d',
            weight: 1,
            fillColor: '#22c55e',
            fillOpacity: 0.85
          }).addTo(mapRef.current)

          marker.bindPopup('🌳 Pohon terpetakan • OpenStreetMap')
          treeMarkers.current.push(marker)
        })
      }     
      const shortest=Math.min(...data.routes.map(r=>r.distance))
      const options=data.routes.map((r,index)=>{const treeProximity=treeDataAvailable?estimateTreeProximity(r,trees):null;const lengthEfficiency=Math.max(0,Math.min(100,shortest/r.distance*100));const comfortScore=treeProximity===null?null:Math.round(treeProximity*.8+lengthEfficiency*.2);return{index,distance:r.distance,duration:r.duration,geometry:r.geometry,treeProximity,comfortScore}}).sort((a,b)=>(b.comfortScore??-1)-(a.comfortScore??-1)||a.distance-b.distance)
      setRouteOptions(options);setSelectedRouteIndex(0);routeLayers.current.forEach(l=>l.remove());routeLayers.current=[]
      if(destinationMarker.current)destinationMarker.current.remove()
      options.forEach((o,i)=>{const layer=L.geoJSON(o.geometry,{style:{color:i===0?'#16834a':'#7c9b87',weight:i===0?7:4,opacity:i===0 ? 0.95 : 0.65,dashArray:i===0?null:'7 7'}}).addTo(mapRef.current);layer.on('click',()=>selectRoute(i,options));routeLayers.current.push(layer)})
      destinationMarker.current=L.marker([place.lat,place.lon]).addTo(mapRef.current).bindPopup('Tujuan')
      const chosen=options[0];mapRef.current.fitBounds(routeLayers.current[0].getBounds(),{padding:[35,35]})
      const result={from:userLocation?'Lokasi GPS':city.name,to:overrideDestination,distance:`${(chosen.distance/1000).toFixed(1)} km`,duration:`${Math.round(chosen.duration/60)} menit`,createdAt:new Date().toLocaleString('id-ID'),treeProximity:chosen.treeProximity,comfortScore:chosen.comfortScore}
      setRouteInfo(result);const next=[result,...history].slice(0,20);setHistory(next);localStorage.setItem('coolroute-history',JSON.stringify(next))
      setMessage(treeDataAvailable?`Ditemukan ${options.length} alternatif. Rekomendasi memakai kedekatan dengan pohon yang dipetakan OSM dan faktor jarak.`:`Ditemukan ${options.length} alternatif, tetapi data pohon OSM sedang tidak tersedia. Perbandingan keteduhan belum dapat dihitung.`)
    } catch (e) {
      setMessage(e.message || 'Terjadi kesalahan saat mencari rute.')
    } finally { setLoading(false) }
  }

  const selectRoute=(index,options=routeOptions)=>{setSelectedRouteIndex(index);routeLayers.current.forEach((layer,i)=>layer.setStyle({color:i===index?'#16834a':'#7c9b87',weight:i===index?7:4,opacity:i===index ? 0.95 : 0.65,dashArray:i===index?null:'7 7'}));const o=options[index];if(!o)return;const result={from:userLocation?'Lokasi GPS':city.name,to:destination,distance:`${(o.distance/1000).toFixed(1)} km`,duration:`${Math.round(o.duration/60)} menit`,createdAt:new Date().toLocaleString('id-ID'),treeProximity:o.treeProximity,comfortScore:o.comfortScore};setRouteInfo(result);mapRef.current?.fitBounds(routeLayers.current[index].getBounds(),{padding:[35,35]})}


const sendChat = async () => {
  const text = chatInput.trim()
  if (!text) return

  setChat(prev => [...prev, { role: 'user', text }])
  setChatInput('')

  setChat(prev => [
    ...prev,
    { role: 'assistant', text: 'CoolRoute AI sedang berpikir...' }
  ])

  try {
    const response = await fetch('http://localhost:3001/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ message: text }),
    })

    const data = await response.json()

    if (!response.ok) {
      throw new Error(data.error || 'Gagal menghubungi AI')
    }

    setChat(prev => {
      const updated = [...prev]
      updated[updated.length - 1] = {
        role: 'assistant',
        text: data.reply,
      }
      return updated
    })
  } catch (error) {
    console.error('Chat Error:', error)

    setChat(prev => {
      const updated = [...prev]
      updated[updated.length - 1] = {
        role: 'assistant',
        text: 'Maaf, CoolRoute AI belum bisa terhubung. Coba lagi sebentar ya.',
      }
      return updated
    })
  }
}


const searchDestinationSuggestions = async (value) => {
  setDestination(value)
  setSelectedDestination(null)

  if (value.trim().length < 3) {
    setDestinationSuggestions([])
    setShowDestinationSuggestions(false)
    return
  }

  try {
    const response = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(value)}&limit=5&lat=${city.lat}&lon=${city.lon}`
    )

    const data = await response.json()

    setDestinationSuggestions(data.features || [])
    setShowDestinationSuggestions(true)
  } catch (error) {
    console.error('Gagal mencari alamat:', error)
    setDestinationSuggestions([])
  }
}

const chooseDestinationSuggestion = (place) => {
  const props = place.properties
  const coords = place.geometry.coordinates

  const address = [
    props.name,
    props.street,
    props.city || props.district,
    props.state
  ].filter(Boolean).filter((value, index, array) =>
    array.indexOf(value) === index
  ).join(', ')

  setDestination(address)
  setSelectedDestination({
    name: address,
    lat: coords[1],
    lon: coords[0]
  })

  setDestinationPlace({
    name: address,
    lat: coords[1],
    lon: coords[0]
  })

  setDestinationSuggestions([])
  setShowDestinationSuggestions(false)
}

  const clearHistory = () => { setHistory([]); localStorage.removeItem('coolroute-history') }

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Leaf size={23}/></div><div><b>COOLROUTE <span>AI</span></b><small>SMART SHADE NAVIGATION</small></div></div>
      <div className="side-label">MENU UTAMA</div>
      <nav>
        <button className={tab === 'map' ? 'nav-item active' : 'nav-item'} onClick={() => setTab('map')}><MapIcon/>Peta Cerdas</button>
        <button className={tab === 'cities' ? 'nav-item active' : 'nav-item'} onClick={() => setTab('cities')}><ThermometerSun/>Kota Panas</button>
        <button className={tab === 'ai' ? 'nav-item active' : 'nav-item'} onClick={() => setTab('ai')}><Bot/>AI Agent <span className="new-dot"/></button>
        <button className={tab === 'history' ? 'nav-item active' : 'nav-item'} onClick={() => setTab('history')}><History/>Riwayat</button>
      </nav>
      <div className="sidebar-bottom"><div className="eco-card"><TreePine size={21}/><b>Jelajahi lebih teduh</b><p>Temukan perjalanan yang lebih nyaman dan ramah lingkungan.</p></div><small>COOLROUTE AI · WEB PREVIEW 1.0</small></div>
    </aside>

    <main className="main-area">
      <header className="topbar"><div className="mobile-brand"><Leaf size={21}/> COOLROUTE AI</div><div className="breadcrumb">Workspace <span>/</span> {({map:'Peta Cerdas',cities:'Kota Panas',ai:'AI Agent',history:'Riwayat'})[tab]}</div><div className="top-status"><span className="status-dot"/> Peta OpenStreetMap <div className="avatar">CR</div></div></header>
      {tab === 'map' && <section className="page map-page">
        <div className="page-heading"><div><div className="eyebrow"><Sparkles size={14}/> SMART SHADE NAVIGATION</div><h1>Peta Cerdas</h1><p>Temukan jalur perjalanan yang berpotensi lebih nyaman di Kota Bekasi.</p></div><div className="city-select-wrap"><MapPin size={16}/><select value={city.name} onChange={e => setCity(CITIES.find(c => c.name === e.target.value) || BEKASI)}>{CITIES.map(c => <option key={c.name}>{c.name}</option>)}</select><ChevronDown size={15}/></div></div>
        <div className="map-layout">
          <section className="map-panel">
            <div className="map-toolbar"><div className="map-title"><span className="live-pulse"/> PETA WILAYAH <b>{city.name.toUpperCase()}</b></div><button className={mode3d ? 'tool-btn selected' : 'tool-btn'} onClick={() => setMode3d(!mode3d)}><Layers3 size={16}/>{mode3d ? '3D Canopy' : '2D Standar'}</button></div>
            <div className={mode3d ? 'map-canvas canopy-mode' : 'map-canvas'} ref={mapElement}/>
            <div className="map-legend"><span><i className="legend-blue"/> Lokasi Anda</span><span><i className="legend-green"/> Rute perjalanan</span><span><i className="legend-tree"/> Area hijau (referensi)</span></div>
            <button className="locate-btn" onClick={locateMe}><LocateFixed size={17}/><span>Lokasi saya</span></button>
          </section>
          <aside className="route-panel">
            <div className="route-panel-head"><div><span className="eyebrow">ROUTE PLANNER</span><h2>Rencanakan rute</h2></div><button className="collapse-btn" onClick={() => setExpanded(!expanded)}>{expanded ? <ChevronUp/> : <ChevronDown/>}</button></div>
            {expanded && <>
              <label className="field-label">LOKASI AWAL</label><div className="input-wrap"><span className="origin-dot"/><input value={startText} onChange={e => setStartText(e.target.value)} aria-label="Lokasi awal"/></div>
              
<label className="field-label">LOKASI TUJUAN</label>

<div className="input-wrap">
  <MapPin size={17}/>
  <input
    placeholder="Cari tempat atau alamat..."
    value={destination}
    onChange={e => searchDestinationSuggestions(e.target.value)}
    onKeyDown={e => e.key === 'Enter' && searchRoute()}
  />
  <button
    className="search-icon"
    onClick={() => searchRoute()}
    aria-label="Cari tujuan"
  >
    <Search size={17}/>
  </button>
</div>

{showDestinationSuggestions && destinationSuggestions.length > 0 && (
  <div className="suggestions-list">
    {destinationSuggestions.map((place, index) => (
      <button
        key={index}
        type="button"
        className="suggestion-item"
        onClick={() => chooseDestinationSuggestion(place)}
      >
        <MapPin size={16}/>
        <span>
          {[
            place.properties.name,
            place.properties.street,
            place.properties.city || place.properties.district,
            place.properties.state
          ].filter(Boolean).join(', ')}
        </span>
      </button>
    ))}
  </div>
)}

<button
  className="primary-btn"
  disabled={loading}
  onClick={() => searchRoute()}
>
  <Navigation size={17}/>
  {loading ? 'MENCARI RUTE...' : 'CARI RUTE PERJALANAN'}
</button>

              {message && <div className="notice"><Info size={15}/><span>{message}</span></div>}
              {routeInfo && <div className="route-result"><div className="result-title"><Route size={17}/> Rekomendasi rute {routeOptions.length>1?`· ${routeOptions.length} alternatif`:''}</div><b>{routeInfo.to}</b><div className="result-stats"><div><strong>{routeInfo.distance}</strong><small>Jarak</small></div><div><strong>{routeInfo.duration}</strong><small>Estimasi waktu</small></div></div>{routeInfo.treeProximity!==null&&routeInfo.treeProximity!==undefined?<div className="shade-metric"><div><span>Indikasi dekat pohon terpetakan</span><b>{routeInfo.treeProximity}%</b></div><div className="shade-track"><i style={{width:`${routeInfo.treeProximity}%`}}/></div><small>Indeks kenyamanan estimasi: {routeInfo.comfortScore}/100</small></div>:<div className="shade-note"><TreePine size={16}/> Data pohon OSM belum tersedia untuk rute ini.</div>}</div>}
              
{routeInfo && destinationPlace && (
  <button
    className="primary-btn"
    onClick={openGoogleMapsNavigation}
    style={{ marginTop: '12px' }}
  >
    <Navigation size={17} />
    MULAI NAVIGASI DI GOOGLE MAPS
    <ExternalLink size={15} />
  </button>
)}

              {routeOptions.length>0&&<div className="route-options"><div className="options-heading">PILIHAN RUTE</div>{routeOptions.map((o,i)=><button key={i} className={selectedRouteIndex===i?'route-option active':'route-option'} onClick={()=>selectRoute(i)}><span className="option-rank">{i===0&&o.comfortScore!==null?'★':i+1}</span><span className="option-copy"><b>{i===0&&o.comfortScore!==null?'Rekomendasi lebih teduh':`Alternatif ${i+1}`}</b><small>{(o.distance/1000).toFixed(1)} km · {Math.round(o.duration/60)} menit</small></span><span className="option-score">{o.treeProximity===null?'—':`${o.treeProximity}%`}</span></button>)}</div>}
              <div className="planner-tip"><Sun size={18}/><div><b>Bagaimana skor dihitung?</b><p>Estimasi memakai kedekatan titik rute dengan pohon yang dipetakan OpenStreetMap (radius 22 m), serta efisiensi jarak. Ini bukan pengukuran kanopi atau suhu aktual.</p></div></div>
            </>}
          </aside>
        </div>
        <div className="bottom-insight"><div className="insight-icon"><TreePine/></div><div><b>Perjalanan yang lebih sejuk dimulai dari informasi yang tepat.</b><p>CoolRoute AI sedang dikembangkan untuk mempertimbangkan pepohonan, ruang hijau, dan paparan panas saat memilih rute.</p></div><span className="insight-tag">ECO MOBILITY</span></div>
      </section>}

      {tab === 'cities' && <section className="page"><div className="page-heading"><div><div className="eyebrow"><ThermometerSun size={14}/> URBAN HEAT OVERVIEW</div><h1>Kota Panas</h1><p>Data ringkasan kota yang tersedia pada rancangan aplikasi awal.</p></div></div><div className="city-grid">{CITIES.map((c,i)=><button className="city-card" key={c.name} onClick={() => {setCity(c);setTab('map')}}><div className="city-card-top"><div className="city-icon"><Sun/></div><span className="city-number">0{i+1}</span></div><h3>{c.name}</h3><p>{c.province}</p><div className="city-metrics"><div><ThermometerSun size={16}/><b>{c.avgTemp}</b></div><div><TreePine size={16}/><b>{c.shadeIndex}</b></div></div><span className="open-map">Lihat peta <ExternalLink size={14}/></span></button>)}</div><div className="notice wide"><Info size={16}/> Catatan: angka suhu dan indeks teduh merupakan data statis/contoh dari project Android, bukan data cuaca atau pengukuran kanopi real-time.</div></section>}

      {tab === 'ai' && <section className="page ai-page"><div className="page-heading"><div><div className="eyebrow"><Sparkles size={14}/> YOUR SHADE ASSISTANT</div><h1>AI Agent</h1><p>Asisten informasi untuk perjalanan yang lebih ramah panas.</p></div></div><div className="chat-card"><div className="chat-head"><div className="bot-avatar"><Bot/></div><div><b>CoolRoute Assistant</b><small><span className="status-dot"/> Online · Mode prototipe</small></div></div><div className="chat-messages">{chat.map((m,i)=><div key={i} className={`chat-row ${m.role}`}><div className="chat-bubble">{m.text}</div></div>)}</div><div className="chat-compose"><input placeholder="Tanya tentang rute atau keteduhan..." value={chatInput} onChange={e => setChatInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && sendChat()}/><button onClick={sendChat} aria-label="Kirim pesan"><Send size={17}/></button></div><p className="chat-disclaimer">AI Agent masih berupa prototipe UI; belum terhubung ke model AI atau basis data kanopi.</p></div></section>}

      {tab === 'history' && <section className="page"><div className="page-heading"><div><div className="eyebrow"><Clock3 size={14}/> YOUR JOURNEYS</div><h1>Riwayat Perjalanan</h1><p>Daftar pencarian rute yang tersimpan di browser ini.</p></div>{history.length > 0 && <button className="clear-btn" onClick={clearHistory}><Trash2 size={16}/> Hapus riwayat</button>}</div>{history.length ? <div className="history-list">{history.map((h,i)=><div className="history-card" key={`${h.createdAt}-${i}`}><div className="history-route-icon"><Route/></div><div className="history-detail"><b>{h.from} <span>→</span> {h.to}</b><small>{h.createdAt}</small></div><div className="history-metric"><b>{h.distance}</b><small>{h.duration}</small></div><button className="reopen-btn" onClick={() => {setDestination(h.to);setTab('map')}}>Buka rute</button></div>)}</div> : <div className="empty-state"><div><History size={30}/></div><h3>Belum ada riwayat</h3><p>Rute yang berhasil dicari akan muncul di sini.</p><button className="primary-btn" onClick={() => setTab('map')}>Cari rute pertama</button></div>}</section>}
      <footer className="footer">© 2026 CoolRoute AI <span>•</span> Built for greener urban mobility <span>•</span> Map data © OpenStreetMap contributors</footer>
    </main>
  </div>
}
export default App
