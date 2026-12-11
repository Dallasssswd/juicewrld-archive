import { useEffect, useRef, useState } from 'react'
import {
  ChevronLeft, ChevronRight, Disc3, Download, Heart, Info, Library,
  LoaderCircle, Play, Pause, Radio, Search, Shuffle, Volume2, X,
} from 'lucide-react'

const API = 'https://juicewrldapi.com/juicewrld'

async function api(path, options) {
  const response = await fetch(`${API}${path}`, options)
  if (!response.ok) throw new Error(`API error ${response.status}`)
  return response.json()
}

const categoryOptions = ['', 'released', 'unreleased', 'unsurfaced', 'recording_session']

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '0:00'
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = Math.floor(seconds % 60).toString().padStart(2, '0')
  return `${minutes}:${remainingSeconds}`
}

function getFilePath(song) {
  const fileNames = Array.isArray(song.file_names)
    ? song.file_names
    : typeof song.file_names === 'string'
      ? [song.file_names]
      : []
  return song.path || fileNames.find(name => /\.mp3$/i.test(name)) || fileNames[0]
}

function CoverArt({ song, className }) {
  const [fallback, setFallback] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const filePath = getFilePath(song)
  const coverUrl = filePath
    ? `${API}/files/cover-art/?path=${encodeURIComponent(filePath)}`
    : null
  const imageUrl = song.image_url || song.era?.image_url
  const src = fallback ? coverUrl : imageUrl || coverUrl

  useEffect(() => {
    setFallback(false)
    setUnavailable(false)
  }, [song.id, song.path, song.image_url, filePath, imageUrl])

  if (!src || unavailable) return <Disc3 />

  return <img
    className={className}
    src={src}
    alt={`${song.name || 'Song'} cover art`}
    onError={() => {
      if (!fallback && imageUrl && coverUrl) setFallback(true)
      else setUnavailable(true)
    }}
  />
}

export default function App() {
  const [songs, setSongs] = useState([])
  const [count, setCount] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [searchall, setSearchall] = useState(false)
  const [lyrics, setLyrics] = useState(false)
  const [category, setCategory] = useState('')
  const [era, setEra] = useState('')
  const [eras, setEras] = useState([])
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [current, setCurrent] = useState(null)
  const [playing, setPlaying] = useState(false)
  const [playhead, setPlayhead] = useState(0)
  const [duration, setDuration] = useState(0)
  const [favorites, setFavorites] = useState(() => {
    try { return JSON.parse(localStorage.getItem('archive-favorites') || '[]') } catch { return [] }
  })
  const audioRef = useRef(null)

  useEffect(() => {
    Promise.allSettled([api('/stats/'), api('/eras/')]).then(([statsRes, erasRes]) => {
      if (statsRes.status === 'fulfilled') setStats(statsRes.value)
      if (erasRes.status === 'fulfilled') setEras(Array.isArray(erasRes.value) ? erasRes.value : erasRes.value.results || [])
    })
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    const params = new URLSearchParams({ page, page_size: 24, file_names_array: 'true' })
    if (category) params.set('category', category)
    if (era) params.set('era', era)
    if (search.trim()) params.set(lyrics ? 'lyrics' : searchall ? 'searchall' : 'search', search.trim())

    api(`/songs/?${params}`, { signal: controller.signal })
      .then(data => {
        setSongs(data.results || [])
        setCount(data.count || 0)
      })
      .catch(err => {
        if (err.name !== 'AbortError') setError(err.message)
      })
      .finally(() => setLoading(false))
    return () => controller.abort()
  }, [page, category, era, search, searchall, lyrics])

  useEffect(() => {
    localStorage.setItem('archive-favorites', JSON.stringify(favorites))
  }, [favorites])

  useEffect(() => {
    if (!current || !audioRef.current) return
    if (playing) audioRef.current.play().catch(() => {
      setPlaying(false)
      setError('Playback was blocked. Press play again to start the track.')
    })
    else audioRef.current.pause()
  }, [playing, current])

  function getStream(song) {
    const path = getFilePath(song)
    if (!path) return null
    return `${API}/files/download/?path=${encodeURIComponent(path)}`
  }

  function togglePlay(song) {
    const stream = getStream(song)
    if (!stream) return
    if (current?.id === song.id) {
      setPlaying(v => !v)
    } else {
      setCurrent({ ...song, stream })
      setPlaying(true)
      setPlayhead(0)
      setDuration(0)
    }
  }

  async function randomRadio() {
    try {
      const data = await api('/radio/random/')
      const song = data.song || data
      const stream = getStream(song)
      if (stream) {
        setCurrent({ ...song, name: song.name || data.title, stream })
        setPlaying(true)
        setPlayhead(0)
        setDuration(0)
      }
    } catch (err) {
      setError(err.message)
    }
  }

  function toggleFavorite(song) {
    setFavorites(ids => ids.includes(song.id) ? ids.filter(id => id !== song.id) : [...ids, song.id])
  }

  const pages = Math.ceil(count / 24)

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand"><Disc3 /> <span>JUICE WRLD</span></div>
        <nav>
          <button className="nav-active"><Library size={18}/> Discover</button>
          <button onClick={randomRadio}><Radio size={18}/> Radio</button>
          <button onClick={() => setCategory('')}><Heart size={18}/> Favorites <b>{favorites.length}</b></button>
        </nav>
        <div className="stats-card">
          <span>CATALOG</span>
          <strong>{stats?.total_songs || stats?.count || '—'}</strong>
          <small>songs indexed</small>
        </div>
      </aside>

      <main>
        <header>
          <div>
            <p className="eyebrow">THE ARCHIVE</p>
            <h1>Discover music</h1>
          </div>
          <button className="radio-button" onClick={randomRadio}><Shuffle size={16}/> Surprise me</button>
        </header>

        <section className="search-panel">
          <label className="search-box">
            <Search size={19}/>
            <input
              value={search}
              onChange={event => { setPage(1); setSearch(event.target.value) }}
              placeholder={lyrics ? 'Search lyrics...' : 'Search songs, artists, or titles...'}
            />
            {search && <button aria-label="Clear search" onClick={() => setSearch('')}><X size={16}/></button>}
          </label>
          <div className="filters">
            <select value={category} onChange={e => { setPage(1); setCategory(e.target.value) }}>
              <option value="">All categories</option>
              {categoryOptions.slice(1).map(value => <option key={value} value={value}>{value.replace('_', ' ')}</option>)}
            </select>
            <select value={era} onChange={e => { setPage(1); setEra(e.target.value) }}>
              <option value="">All eras</option>
              {eras.map(item => <option key={item.id || item.name} value={item.name}>{item.name}</option>)}
            </select>
            <button className={searchall ? 'toggle active' : 'toggle'} onClick={() => { setSearchall(v => !v); setLyrics(false) }}>All fields</button>
            <button className={lyrics ? 'toggle active' : 'toggle'} onClick={() => { setLyrics(v => !v); setSearchall(false) }}>Lyrics</button>
          </div>
        </section>

        {error && <div className="error">{error}</div>}

        {loading ? (
          <div className="loading"><LoaderCircle className="spin"/> Loading archive</div>
        ) : (
          <>
            <div className="results-heading"><span>{count.toLocaleString()} results</span></div>
            <section className="grid">
              {songs.map((song, index) => {
                const stream = getStream(song)
                const active = current?.id === song.id
                return (
                  <article className="song-card" key={song.id} onClick={() => setSelected(song)}>
                    <div className="art">
                      <CoverArt song={song} />
                      {stream && <button
                        className="play"
                        aria-label={active && playing ? 'Pause' : 'Play'}
                        onClick={event => { event.stopPropagation(); togglePlay(song) }}
                      >{active && playing ? <Pause fill="currentColor"/> : <Play fill="currentColor"/>}</button>}
                    </div>
                    <div className="song-meta">
                      <h3>{song.name}</h3>
                      <p>{song.credited_artists || song.era?.name || 'Unknown artist'}</p>
                    </div>
                    <button
                      className={favorites.includes(song.id) ? 'heart liked' : 'heart'}
                      aria-label="Favorite"
                      onClick={event => { event.stopPropagation(); toggleFavorite(song) }}
                    ><Heart fill={favorites.includes(song.id) ? 'currentColor' : 'none'} size={17}/></button>
                  </article>
                )
              })}
            </section>
            {!songs.length && <div className="empty"><Disc3/><h2>No songs found</h2><p>Try a different search or filter.</p></div>}
            {pages > 1 && <div className="pagination">
              <button disabled={page === 1} onClick={() => setPage(v => v - 1)}><ChevronLeft size={18}/></button>
              <span>Page {page} of {pages}</span>
              <button disabled={page >= pages} onClick={() => setPage(v => v + 1)}><ChevronRight size={18}/></button>
            </div>}
          </>
        )}
      </main>

      {selected && <div className="modal-backdrop" onClick={() => setSelected(null)}>
        <article className="modal" onClick={e => e.stopPropagation()}>
          <button className="modal-close" onClick={() => setSelected(null)}><X/></button>
          <div className="modal-art"><CoverArt song={selected} /></div>
          <div className="modal-content">
            <p className="eyebrow">{selected.category?.replace('_', ' ')}</p>
            <h2>{selected.name}</h2>
            <p className="artist">{selected.credited_artists || 'Unknown artist'}</p>
            <dl>
              <div><dt>Era</dt><dd>{selected.era?.name || '—'}</dd></div>
              <div><dt>Released</dt><dd>{selected.release_date || '—'}</dd></div>
              <div><dt>Producers</dt><dd>{selected.producers || '—'}</dd></div>
              <div><dt>Length</dt><dd>{selected.length || '—'}</dd></div>
            </dl>
            {selected.notes && <p className="notes">{selected.notes}</p>}
            {getStream(selected) && <button className="modal-play" onClick={() => togglePlay(selected)}><Play fill="currentColor"/> Play track</button>}
          </div>
        </article>
      </div>}

      {current && <footer className={`player${playing ? ' is-playing' : ''}`}>
        <div className="now-playing">
          <div className="mini-art"><div className="vinyl-label"><CoverArt song={current} /></div></div>
          <div className="now-playing-copy">
            <strong>{current.name}</strong>
            <span>{current.credited_artists || current.era?.name || 'Juice WRLD'}</span>
          </div>
        </div>
        <div className="player-center">
          <button className="player-play" aria-label={playing ? 'Pause' : 'Play'} onClick={() => setPlaying(v => !v)}>
            {playing ? <Pause fill="currentColor"/> : <Play fill="currentColor"/>}
          </button>
          <div className="timeline">
            <span>{formatTime(playhead)}</span>
            <input
              aria-label="Track position"
              type="range"
              min="0"
              max={duration || 0}
              step="1"
              value={Math.min(playhead, duration)}
              style={{ '--progress': `${duration ? (playhead / duration) * 100 : 0}%` }}
              disabled={!duration}
              onChange={event => {
                const nextTime = Number(event.target.value)
                if (audioRef.current) audioRef.current.currentTime = nextTime
                setPlayhead(nextTime)
              }}
            />
            <span>{formatTime(duration)}</span>
          </div>
        </div>
        <audio
          ref={audioRef}
          src={current.stream}
          onLoadedMetadata={event => setDuration(event.currentTarget.duration)}
          onTimeUpdate={event => setPlayhead(event.currentTarget.currentTime)}
          onEnded={() => randomRadio()}
          onError={() => {
            setPlaying(false)
            setError(`Could not load audio for ${current.name}. The file may be unavailable.`)
          }}
        />
        <div className="volume"><Volume2/><span>JUICE WRLD RADIO</span></div>
      </footer>}
    </div>
  )
}
