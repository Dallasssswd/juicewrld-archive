import { useEffect, useRef, useState } from 'react'
import {
  Captions, ChevronLeft, ChevronRight, Cloud, CloudDrizzle, CloudFog, CloudLightning,
  CloudOff, CloudRain, CloudSnow, Disc3, ExternalLink, FileUp, Heart, Headphones,
  Home as HomeIcon, Library, ListMusic, ListPlus, LoaderCircle, LogOut, MapPin,
  Music2, Pause, Play, Plus, Radio, RefreshCw, Repeat, Search, Settings2, Shuffle,
  SkipBack, SkipForward, Sparkles, Sun, Trash2, UserRound, Volume2, X,
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from './supabase'
import { findActiveLyric, parseLrc } from './lyrics'

const API = 'https://juicewrldapi.com/juicewrld'

async function api(path, options) {
  const response = await fetch(`${API}${path}`, options)
  if (!response.ok) throw new Error(`API error ${response.status}`)
  return response.json()
}

const categoryOptions = ['', 'released', 'unreleased', 'unsurfaced', 'recording_session']
const emptyLibrary = { favorites: [], favoriteSongs: [], playlists: [] }
const defaultHomePreferences = {
  showWeather: true,
  showLyrics: true,
  showRecent: true,
  visualizer: 'bars',
  edgeLight: true,
  lyricStyle: 'cinematic',
  timeFormat: '12h',
  city: '',
  accent: 'ember',
}
const homeAccents = {
  ember: '#ff8b79',
  violet: '#c4a1ff',
  ocean: '#79c9d4',
  lime: '#c4e879',
}

function readHomePreferences() {
  try {
    const stored = JSON.parse(localStorage.getItem('archive-home-preferences') || '{}')
    const saved = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {}
    return {
      ...defaultHomePreferences,
      ...saved,
      accent: homeAccents[saved.accent] ? saved.accent : defaultHomePreferences.accent,
      timeFormat: saved.timeFormat === '24h' ? '24h' : '12h',
      visualizer: ['off', 'bars', 'orbit', 'embers'].includes(saved.visualizer)
        ? saved.visualizer
        : defaultHomePreferences.visualizer,
      edgeLight: typeof saved.edgeLight === 'boolean' ? saved.edgeLight : defaultHomePreferences.edgeLight,
      lyricStyle: ['cinematic', 'classic', 'mono', 'karaoke'].includes(saved.lyricStyle)
        ? saved.lyricStyle
        : defaultHomePreferences.lyricStyle,
    }
  } catch {
    return defaultHomePreferences
  }
}

function weatherDetails(code) {
  if (code === 0) return { label: 'Clear sky', Icon: Sun }
  if ([1, 2].includes(code)) return { label: 'Partly cloudy', Icon: Cloud }
  if (code === 3) return { label: 'Overcast', Icon: Cloud }
  if ([45, 48].includes(code)) return { label: 'Foggy', Icon: CloudFog }
  if ([51, 53, 55, 56, 57].includes(code)) return { label: 'Drizzle', Icon: CloudDrizzle }
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { label: 'Rain', Icon: CloudRain }
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { label: 'Snow', Icon: CloudSnow }
  if ([95, 96, 99].includes(code)) return { label: 'Thunderstorm', Icon: CloudLightning }
  return { label: 'Current conditions', Icon: Cloud }
}

function readStoredArray(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

function readStoredObject(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '{}')
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch {
    return {}
  }
}

function readStoredLibrary(userId) {
  const prefix = userId ? `archive-library-${userId}` : 'archive'
  return {
    favorites: readStoredArray(userId ? `${prefix}-favorites` : 'archive-favorites'),
    favoriteSongs: readStoredArray(userId ? `${prefix}-favorite-songs` : 'archive-favorite-songs'),
    playlists: readStoredArray(userId ? `${prefix}-playlists` : 'archive-playlists'),
  }
}

function mergeLibraries(primary = {}, secondary = {}) {
  const favorites = [...new Set([
    ...(Array.isArray(primary.favorites) ? primary.favorites : []),
    ...(Array.isArray(secondary.favorites) ? secondary.favorites : []),
  ])]
  const primarySongs = Array.isArray(primary.favorite_songs)
    ? primary.favorite_songs
    : Array.isArray(primary.favoriteSongs)
      ? primary.favoriteSongs
      : []
  const secondarySongs = Array.isArray(secondary.favorite_songs)
    ? secondary.favorite_songs
    : Array.isArray(secondary.favoriteSongs)
      ? secondary.favoriteSongs
      : []
  const favoriteSongs = [...primarySongs]
  for (const song of secondarySongs) {
    if (!favoriteSongs.some(saved => saved.id === song.id)) favoriteSongs.push(song)
  }

  const primaryPlaylists = Array.isArray(primary.playlists) ? primary.playlists : []
  const secondaryPlaylists = Array.isArray(secondary.playlists) ? secondary.playlists : []
  const playlists = primaryPlaylists.map(list => {
    const extra = secondaryPlaylists.find(item => item.id === list.id)
    if (!extra) return list
    const songs = [...(Array.isArray(list.songs) ? list.songs : [])]
    for (const song of Array.isArray(extra.songs) ? extra.songs : []) {
      if (!songs.some(saved => saved.id === song.id)) songs.push(song)
    }
    return { ...extra, ...list, songs }
  })
  for (const list of secondaryPlaylists) {
    if (!playlists.some(saved => saved.id === list.id)) playlists.push(list)
  }

  return { favorites, favoriteSongs, playlists }
}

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
  const file = typeof song.file === 'string' ? { path: song.file } : song.file
  const fileInfo = typeof song.file_info === 'string' ? { path: song.file_info } : song.file_info
  return song.path
    || song.file_path
    || file?.path
    || file?.file_path
    || fileInfo?.path
    || fileInfo?.file_path
    || fileNames.find(name => /\.mp3$/i.test(name))
    || fileNames[0]
}

function playlistSong(song) {
  return {
    id: song.id,
    name: song.name,
    path: song.path,
    file_names: song.file_names,
    image_url: song.image_url,
    credited_artists: song.credited_artists,
    era: song.era,
    length: song.length,
    category: song.category,
    producers: song.producers,
    release_date: song.release_date,
    notes: song.notes,
  }
}

function getCoverSources(song) {
  const imageUrls = [
    song.image_url,
    song.era?.image_url,
    song.cover_art_url,
    song.cover_url,
  ]
  const imageSources = imageUrls.flatMap(value => {
    if (typeof value !== 'string' || !value.trim()) return []
    try {
      return [new URL(value, `${API}/`).toString()]
    } catch {
      return []
    }
  })

  const fileNames = Array.isArray(song.file_names)
    ? song.file_names
    : typeof song.file_names === 'string'
      ? [song.file_names]
      : []
  const file = typeof song.file === 'string' ? song.file : song.file?.path || song.file?.file_path
  const fileInfo = typeof song.file_info === 'string'
    ? song.file_info
    : song.file_info?.path || song.file_info?.file_path
  const paths = [
    song.path,
    song.file_path,
    file,
    fileInfo,
    ...fileNames,
  ].filter((path, index, list) =>
    typeof path === 'string' && path.trim() && list.indexOf(path) === index
  )
  const audioPaths = paths.filter(path => /\.(mp3|wav|flac|m4a|ogg|aac|aiff|opus)$/i.test(path))
  const coverPaths = audioPaths.length ? audioPaths : paths
  const embeddedSources = coverPaths.map(path =>
    `${API}/files/cover-art/?${new URLSearchParams({ path })}`
  )

  return [...new Set([...imageSources, ...embeddedSources])]
}

function CoverArt({ song, className }) {
  const [sourceIndex, setSourceIndex] = useState(0)
  const sources = getCoverSources(song)
  const sourceKey = sources.join('\n')
  const src = sources[sourceIndex]

  useEffect(() => {
    setSourceIndex(0)
  }, [song.id, sourceKey])

  if (!src) return <Disc3 />

  return <img
    className={className}
    src={src}
    alt={`${song.name || 'Song'} cover art`}
    onError={() => setSourceIndex(index => sources[index] === src ? index + 1 : index)}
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
  const [retryToken, setRetryToken] = useState(0)
  const [selected, setSelected] = useState(null)
  const [current, setCurrent] = useState(null)
  const [playing, setPlaying] = useState(false)
  const [playQueue, setPlayQueue] = useState([])
  const [loopTrack, setLoopTrack] = useState(false)
  const [playhead, setPlayhead] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(0.75)
  const [showSyncedLyrics, setShowSyncedLyrics] = useState(false)
  const [syncedLyrics, setSyncedLyrics] = useState(() => readStoredObject('archive-synced-lyrics'))
  const [lyricsImportError, setLyricsImportError] = useState('')
  const [lyricsLookupStatus, setLyricsLookupStatus] = useState('idle')
  const [activePage, setActivePage] = useState('home')
  const [clock, setClock] = useState(() => new Date())
  const [homePreferences, setHomePreferences] = useState(readHomePreferences)
  const [showHomeSettings, setShowHomeSettings] = useState(false)
  const [homeCityDraft, setHomeCityDraft] = useState('')
  const [weather, setWeather] = useState({ status: 'idle' })
  const [weatherRetry, setWeatherRetry] = useState(0)
  const [recentTracks, setRecentTracks] = useState(() => readStoredArray('archive-recent-tracks'))
  const [activePlaylistId, setActivePlaylistId] = useState(null)
  const [showFavorites, setShowFavorites] = useState(false)
  const [playlistName, setPlaylistName] = useState('')
  const [showCreatePlaylist, setShowCreatePlaylist] = useState(false)
  const [pendingSong, setPendingSong] = useState(null)
  const [addMenuSongId, setAddMenuSongId] = useState(null)
  const [playerPlaylistMenu, setPlayerPlaylistMenu] = useState(false)
  const [radioLoading, setRadioLoading] = useState(false)
  const [authUser, setAuthUser] = useState(null)
  const [cloudStatus, setCloudStatus] = useState(isSupabaseConfigured ? 'loading' : 'disabled')
  const [syncReady, setSyncReady] = useState(!isSupabaseConfigured)
  const [syncRetry, setSyncRetry] = useState(0)
  const [showAuth, setShowAuth] = useState(false)
  const [authMode, setAuthMode] = useState('signin')
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState('')
  const [authMessage, setAuthMessage] = useState('')
  const [accountError, setAccountError] = useState('')
  const [favorites, setFavorites] = useState(() => readStoredLibrary(null).favorites)
  const [favoriteSongs, setFavoriteSongs] = useState(() => {
    return readStoredLibrary(null).favoriteSongs
  })
  const [playlists, setPlaylists] = useState(() => {
    return readStoredLibrary(null).playlists
  })
  const audioRef = useRef(null)
  const lyricLineRefs = useRef([])
  const lyricsFileRef = useRef(null)
  const libraryRef = useRef({ favorites, favoriteSongs, playlists })
  const guestLibraryRef = useRef({ favorites, favoriteSongs, playlists })
  const loadedAuthUserRef = useRef(null)
  const loadLibraryRef = useRef(null)
  const saveQueueRef = useRef(Promise.resolve())
  const syncSequenceRef = useRef(0)
  const activePlaylist = playlists.find(list => list.id === activePlaylistId)
  const displaySongs = activePlaylist ? activePlaylist.songs : showFavorites ? favoriteSongs : songs
  const featuredSong = current || songs[0]
  const currentLyrics = current ? syncedLyrics[String(current.id)] || [] : []
  const activeLyricIndex = findActiveLyric(currentLyrics, playhead)
  const lyricWindowStart = Math.max(0, Math.min(activeLyricIndex < 0 ? 0 : activeLyricIndex - 1, currentLyrics.length - 4))
  const homeLyricLines = currentLyrics.slice(lyricWindowStart, lyricWindowStart + 5)

  useEffect(() => {
    Promise.allSettled([api('/stats/'), api('/eras/')]).then(([statsRes, erasRes]) => {
      if (statsRes.status === 'fulfilled') setStats(statsRes.value)
      if (erasRes.status === 'fulfilled') setEras(Array.isArray(erasRes.value) ? erasRes.value : erasRes.value.results || [])
    })
  }, [])

  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    localStorage.setItem('archive-home-preferences', JSON.stringify(homePreferences))
  }, [homePreferences])

  useEffect(() => {
    if (!current) return
    if (recentTracks[0]?.id === current.id) return
    const song = playlistSong(current)
    const updated = [song, ...recentTracks.filter(track => track.id !== song.id)].slice(0, 8)
    setRecentTracks(updated)
    localStorage.setItem('archive-recent-tracks', JSON.stringify(updated))
  }, [current, recentTracks])

  useEffect(() => {
    const city = homePreferences.city.trim()
    if (!homePreferences.showWeather || !city) {
      setWeather({ status: 'idle' })
      return undefined
    }

    const controller = new AbortController()
    setWeather({ status: 'loading' })
    const query = new URLSearchParams({ name: city, count: '1', language: 'en', format: 'json' })
    fetch(`https://geocoding-api.open-meteo.com/v1/search?${query}`, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error(`Location search failed (${response.status}).`)
        return response.json()
      })
      .then(data => {
        const location = data.results?.[0]
        if (!location) throw new Error(`No location found for "${city}".`)
        const params = new URLSearchParams({
          latitude: location.latitude,
          longitude: location.longitude,
          current: 'temperature_2m,weather_code',
          timezone: 'auto',
        })
        return fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal: controller.signal })
          .then(response => {
            if (!response.ok) throw new Error(`Weather request failed (${response.status}).`)
            return response.json()
          })
          .then(data => {
            if (!data.current) throw new Error('Weather data is unavailable for that location.')
            setWeather({
              status: 'ready',
              city: [location.name, location.admin1].filter(Boolean).join(', '),
              temperature: Math.round(data.current.temperature_2m),
              code: data.current.weather_code,
            })
          })
      })
      .catch(weatherError => {
        if (weatherError.name !== 'AbortError') setWeather({ status: 'error', message: weatherError.message })
      })
    return () => controller.abort()
  }, [homePreferences.city, homePreferences.showWeather, weatherRetry])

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
  }, [page, category, era, search, searchall, lyrics, retryToken])

  useEffect(() => {
    const library = { favorites, favoriteSongs, playlists }
    libraryRef.current = library
    if (authUser && !syncReady) return
    const prefix = authUser ? `archive-library-${authUser.id}` : 'archive'
    if (!authUser) guestLibraryRef.current = library
    localStorage.setItem(authUser ? `${prefix}-favorites` : 'archive-favorites', JSON.stringify(favorites))
    localStorage.setItem(authUser ? `${prefix}-favorite-songs` : 'archive-favorite-songs', JSON.stringify(favoriteSongs))
    localStorage.setItem(authUser ? `${prefix}-playlists` : 'archive-playlists', JSON.stringify(playlists))
  }, [authUser, favorites, favoriteSongs, playlists, syncReady])

  useEffect(() => {
    if (!supabase) {
      setCloudStatus('disabled')
      setSyncReady(true)
      return
    }

    let active = true
    let requestId = 0

    const loadLibrary = async user => {
      if (!user) {
        requestId += 1
        loadedAuthUserRef.current = null
        if (!active) return
        const guest = guestLibraryRef.current || emptyLibrary
        setAuthUser(null)
        setFavorites(guest.favorites)
        setFavoriteSongs(guest.favoriteSongs)
        setPlaylists(guest.playlists)
        setCloudStatus('guest')
        setSyncReady(true)
        setAccountError('')
        return
      }

      if (loadedAuthUserRef.current === user.id) return
      loadedAuthUserRef.current = user.id
      const currentRequestId = ++requestId
      const cached = readStoredLibrary(user.id)
      const guest = guestLibraryRef.current || emptyLibrary
      setAuthUser(user)
      setCloudStatus('loading')
      setSyncReady(false)
      setAccountError('')

      try {
        const { data, error: loadError } = await supabase
          .from('user_libraries')
          .select('favorites, favorite_songs, playlists')
          .eq('user_id', user.id)
          .maybeSingle()
        if (loadError) throw loadError
        if (!active || currentRequestId !== requestId) return

        const local = mergeLibraries(cached, guest)
        const library = mergeLibraries(data || emptyLibrary, local)
        setFavorites(library.favorites)
        setFavoriteSongs(library.favoriteSongs)
        setPlaylists(library.playlists)
        setSyncReady(true)
        setCloudStatus('synced')
      } catch (loadError) {
        if (!active || currentRequestId !== requestId) return
        loadedAuthUserRef.current = null
        setCloudStatus('error')
        setAccountError(`Could not load your cloud library: ${loadError.message}`)
      }
    }
    loadLibraryRef.current = loadLibrary

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        void loadLibrary(session.user)
      } else {
        void loadLibrary(null)
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
      loadLibraryRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!authUser || !supabase || !syncReady) return undefined

    const userId = authUser.id
    const library = { favorites, favorite_songs: favoriteSongs, playlists }
    const sequence = ++syncSequenceRef.current
    const timeout = setTimeout(() => {
      setCloudStatus('syncing')
      saveQueueRef.current = saveQueueRef.current
        .catch(() => {})
        .then(async () => {
          const { error: saveError } = await supabase
            .from('user_libraries')
            .upsert({
              user_id: userId,
              favorites: library.favorites,
              favorite_songs: library.favorite_songs,
              playlists: library.playlists,
              updated_at: new Date().toISOString(),
            }, { onConflict: 'user_id' })
          if (saveError) throw saveError
          if (sequence === syncSequenceRef.current) {
            setCloudStatus('synced')
            setAccountError('')
          }
        })
        .catch(saveError => {
          if (sequence === syncSequenceRef.current) {
            setCloudStatus('error')
            setAccountError(`Cloud sync failed: ${saveError.message}`)
          }
        })
    }, 500)

    return () => clearTimeout(timeout)
  }, [authUser, favorites, favoriteSongs, playlists, syncReady, syncRetry])

  useEffect(() => {
    const missingIds = favorites.filter(id => !favoriteSongs.some(song => song.id === id))
    if (!missingIds.length) return

    Promise.allSettled(missingIds.map(id => api(`/songs/${id}/`))).then(results => {
      const loaded = results.flatMap(result => result.status === 'fulfilled' ? [playlistSong(result.value)] : [])
      const failedCount = results.filter(result => result.status === 'rejected').length
      if (loaded.length) {
        setFavoriteSongs(songs => [...songs, ...loaded.filter(song => !songs.some(saved => saved.id === song.id))])
      }
      if (failedCount) setError(`Could not load ${failedCount} saved favorite${failedCount === 1 ? '' : 's'}.`)
    })
  }, [favorites, favoriteSongs])

  useEffect(() => {
    if (!current || !audioRef.current) return
    if (playing) audioRef.current.play().catch(() => {
      setPlaying(false)
      setError('Playback was blocked. Press play again to start the track.')
    })
    else audioRef.current.pause()
  }, [playing, current])

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume
  }, [volume, current])

  useEffect(() => {
    localStorage.setItem('archive-synced-lyrics', JSON.stringify(syncedLyrics))
  }, [syncedLyrics])

  useEffect(() => {
    if (!showSyncedLyrics || activeLyricIndex < 0) return
    lyricLineRefs.current[activeLyricIndex]?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [activeLyricIndex, showSyncedLyrics])

  function getStream(song) {
    const path = getFilePath(song)
    if (!path) return null
    return `${API}/files/download/?path=${encodeURIComponent(path)}`
  }

  function togglePlay(song, queue = []) {
    const stream = getStream(song)
    if (!stream) return
    if (current?.id === song.id) {
      setPlaying(v => !v)
      if (queue.length) setPlayQueue(queue)
    } else {
      setCurrent({ ...song, stream })
      setPlaying(true)
      setPlayQueue(queue)
      setPlayhead(0)
      setDuration(0)
      setLyricsImportError('')
    }
  }

  function playNextInQueue() {
    const currentIndex = playQueue.findIndex(song => song.id === current?.id)
    if (currentIndex >= 0 && currentIndex < playQueue.length - 1) {
      togglePlay(playQueue[currentIndex + 1], playQueue)
    } else {
      randomRadio()
    }
  }

  function playPreviousInQueue() {
    if (!audioRef.current) return
    const currentIndex = playQueue.findIndex(song => song.id === current?.id)
    if (playhead > 3 || currentIndex <= 0) {
      audioRef.current.currentTime = 0
      setPlayhead(0)
      setPlaying(true)
      return
    }
    togglePlay(playQueue[currentIndex - 1], playQueue)
  }

  async function randomRadio() {
    if (radioLoading) return
    setRadioLoading(true)
    setError('')
    try {
      const data = await api('/radio/random/')
      const songData = data.song && typeof data.song === 'object' ? data.song : data
      const file = data.file ?? data.file_info ?? data.audio ?? songData.file
      const filePathCandidates = [
        songData.path,
        songData.file_path,
        data.path,
        data.file_path,
        typeof file === 'string' ? file : file?.path,
        typeof file === 'string' ? file : file?.file_path,
      ]
      const filePath = filePathCandidates.find(path => typeof path === 'string' && path.trim())
      const song = {
        ...songData,
        id: songData.id ?? `radio-${Date.now()}`,
        name: songData.name || data.title || file?.name || 'Radio track',
        path: songData.path || filePath,
        file_names: songData.file_names || filePath,
      }
      const stream = getStream(song)
      if (!stream) throw new Error('Radio returned a track without a playable file path.')
      setCurrent({ ...song, stream })
      setPlaying(true)
      setPlayhead(0)
      setDuration(0)
      setLyricsImportError('')
    } catch (err) {
      const fallbackTracks = songs.filter(song => getStream(song))
      const fallback = fallbackTracks[Math.floor(Math.random() * fallbackTracks.length)]
      if (fallback) {
        togglePlay(fallback, fallbackTracks)
        setError(`Radio is unavailable; playing a random catalog track instead. ${err.message}`)
      } else {
        setError(err.message)
      }
    } finally {
      setRadioLoading(false)
    }
  }

  function toggleFavorite(song) {
    if (favorites.includes(song.id)) {
      setFavorites(ids => ids.filter(id => id !== song.id))
      setFavoriteSongs(songs => songs.filter(saved => saved.id !== song.id))
    } else {
      setFavorites(ids => [...ids, song.id])
      setFavoriteSongs(songs => songs.some(saved => saved.id === song.id) ? songs : [...songs, playlistSong(song)])
    }
  }

  function createPlaylist(event) {
    event.preventDefault()
    const name = playlistName.trim()
    if (!name) return
    const playlist = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      name,
      songs: pendingSong ? [playlistSong(pendingSong)] : [],
    }
    setPlaylists(lists => [...lists, playlist])
    setActivePage('discover')
    setActivePlaylistId(playlist.id)
    setPlaylistName('')
    setShowCreatePlaylist(false)
    setPendingSong(null)
    setPlayerPlaylistMenu(false)
  }

  function addToPlaylist(playlistId, song) {
    const savedSong = playlistSong(song)
    setPlaylists(lists => lists.map(list => list.id !== playlistId
      ? list
      : { ...list, songs: list.songs.some(item => item.id === song.id) ? list.songs : [...list.songs, savedSong] }))
    setAddMenuSongId(null)
    setPlayerPlaylistMenu(false)
  }

  function removeFromPlaylist(songId) {
    setPlaylists(lists => lists.map(list => list.id !== activePlaylistId
      ? list
      : { ...list, songs: list.songs.filter(song => song.id !== songId) }))
  }

  async function importSyncedLyrics(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    setLyricsImportError('')
    if (!file || !current) return

    try {
      const parsed = parseLrc(await file.text())
      if (!parsed.length) {
        setLyricsImportError('No timed lines found. Choose an .lrc file with timestamps like [00:12.50].')
        return
      }
      setSyncedLyrics(lyrics => ({ ...lyrics, [String(current.id)]: parsed }))
      setLyricsImportError('')
    } catch (importError) {
      setLyricsImportError(`Could not read that lyrics file: ${importError.message}`)
    }
  }

  async function findOnlineLyrics() {
    if (!current) return
    setLyricsImportError('')
    if (!supabase) {
      setLyricsImportError('Online lyric lookup is not configured. You can still choose a local .lrc file.')
      return
    }

    setLyricsLookupStatus('loading')
    try {
      const { data, error: lookupError } = await supabase.functions.invoke('musixmatch-lyrics', {
        body: {
          title: current.name,
          artist: current.credited_artists || current.era?.name || '',
          duration: duration || undefined,
        },
      })
      if (lookupError) throw lookupError
      if (data?.error) throw new Error(data.error)
      const parsed = parseLrc(data?.lrc || '')
      if (!parsed.length) throw new Error('No timed lyrics were returned for this track.')
      setSyncedLyrics(lyrics => ({ ...lyrics, [String(current.id)]: parsed }))
      setLyricsImportError('')
    } catch (lookupError) {
      setLyricsImportError(`Online lookup failed: ${lookupError.message}. You can choose a local .lrc file instead.`)
    } finally {
      setLyricsLookupStatus('idle')
    }
  }

  async function handleAuthSubmit(event) {
    event.preventDefault()
    setAuthError('')
    setAuthMessage('')
    if (!supabase) {
      setAuthError('Cloud accounts are not configured on this site yet.')
      return
    }

    guestLibraryRef.current = libraryRef.current
    setAuthBusy(true)
    try {
      if (authMode === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: authEmail.trim(),
          password: authPassword,
          options: {
            emailRedirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).toString(),
          },
        })
        if (signUpError) throw signUpError
        if (data.session) {
          setShowAuth(false)
          setAuthPassword('')
          setAuthMessage('Account created. Your library is syncing.')
        } else {
          setAuthMessage('Check your email to confirm your new account.')
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: authEmail.trim(),
          password: authPassword,
        })
        if (signInError) throw signInError
        setShowAuth(false)
        setAuthPassword('')
      }
    } catch (submitError) {
      setAuthError(submitError.message)
    } finally {
      setAuthBusy(false)
    }
  }

  async function handleSignOut() {
    if (!supabase) return
    setAuthError('')
    setAuthBusy(true)
    try {
      const { error: signOutError } = await supabase.auth.signOut()
      if (signOutError) throw signOutError
      setShowAuth(false)
      setAuthPassword('')
    } catch (signOutError) {
      setAuthError(signOutError.message)
    } finally {
      setAuthBusy(false)
    }
  }

  const pages = Math.ceil(count / 24)
  const cloudLabel = !isSupabaseConfigured
    ? 'LOCAL MODE'
    : !authUser
      ? 'GUEST MODE'
      : cloudStatus === 'synced'
        ? 'SYNCED'
        : cloudStatus === 'syncing'
          ? 'SAVING'
          : cloudStatus === 'loading'
            ? 'LOADING'
            : 'SYNC ISSUE'
  const WeatherIcon = weather.status === 'ready' ? weatherDetails(weather.code).Icon : Cloud

  return (
    <div className={`app${activePage === 'home' ? ' app-home' : ''}`}>
      <aside className="sidebar">
        <div className="brand"><Disc3 /> <span>JUICE WRLD</span></div>
        <nav>
          <button className={activePage === 'home' ? 'nav-active' : ''} onClick={() => setActivePage('home')}><HomeIcon size={18}/> Home</button>
          <button className={activePage === 'discover' && !activePlaylist && !showFavorites ? 'nav-active' : ''} onClick={() => { setActivePage('discover'); setActivePlaylistId(null); setShowFavorites(false) }}><Library size={18}/> Discover</button>
          <button onClick={() => { setActivePage('discover'); void randomRadio() }} disabled={radioLoading}><Radio size={18}/> {radioLoading ? 'Tuning in...' : 'Radio'}</button>
          <button className={showFavorites ? 'nav-active' : ''} onClick={() => { setActivePage('discover'); setActivePlaylistId(null); setShowFavorites(true) }}><Heart size={18}/> Favorites <b>{favorites.length}</b></button>
        </nav>
        <div className="playlist-library">
          <div className="playlist-library-heading">
            <span>YOUR PLAYLISTS</span>
            <button aria-label="Create playlist" onClick={() => setShowCreatePlaylist(true)}><Plus size={17}/></button>
          </div>
          {playlists.map(list => (
            <button
              className={activePlaylistId === list.id ? 'playlist-link active' : 'playlist-link'}
              key={list.id}
              onClick={() => { setActivePage('discover'); setActivePlaylistId(list.id); setShowFavorites(false) }}
            >
              <ListMusic size={16}/>
              <span>{list.name}</span>
              <small>{list.songs.length}</small>
            </button>
          ))}
          {!playlists.length && <p className="playlist-empty">Your saved mixes will show up here.</p>}
        </div>
        <div className="stats-card">
          <span>CATALOG</span>
          <strong>{stats?.total_songs || stats?.count || '—'}</strong>
          <small>songs indexed</small>
        </div>
      </aside>

      <main>
        <header className="page-header">
          <div className="page-kicker"><span className="live-dot" /> THE JUICE WRLD ARCHIVE <span className="kicker-divider">/</span> A LIFE IN SOUND</div>
          <div className="header-actions">
            <div className={`sync-indicator sync-${cloudStatus}`} title="Playlist and favorite sync status">
              {authUser ? <Cloud size={14}/> : <CloudOff size={14}/>}
              <span>{cloudLabel}</span>
            </div>
            <button className="account-button" onClick={() => { setAuthError(''); setAuthMessage(''); setAuthPassword(''); setShowAuth(true) }}>
              <UserRound size={15}/>
              <span>{authUser?.email || 'Sign in'}</span>
            </button>
            <button className="radio-button" onClick={randomRadio} disabled={radioLoading}>
              <Shuffle size={16}/> {radioLoading ? 'Tuning in...' : 'Play something random'}
            </button>
            {activePage === 'home' && <button className="home-customize-button" onClick={() => {
              setHomeCityDraft(homePreferences.city)
              setShowHomeSettings(true)
            }}><Settings2 size={15}/> Customize</button>}
          </div>
        </header>

        {activePage === 'home' ? <section
          className={`home-dashboard${homePreferences.edgeLight ? ' home-edge-light' : ''}${playing ? ' home-audio-playing' : ''}`}
          style={{ '--home-accent': homeAccents[homePreferences.accent] }}
        >
          <div className={`home-visualizer home-visualizer-${homePreferences.visualizer}`} aria-hidden="true">
            {homePreferences.visualizer === 'bars' && Array.from({ length: 44 }, (_, index) => (
              <span
                key={index}
                style={{
                  '--bar-index': index,
                  '--bar-height': `${18 + ((index * 17) % 47)}%`,
                  '--bar-delay': `${(index % 9) * -0.13}s`,
                }}
              />
            ))}
            {homePreferences.visualizer === 'orbit' && <><span/><span/><span/></>}
            {homePreferences.visualizer === 'embers' && Array.from({ length: 16 }, (_, index) => (
              <span
                key={index}
                style={{
                  '--ember-index': index,
                  '--ember-left': `${index * 6.25}%`,
                  '--ember-bottom': `${(index * 23) % 35}%`,
                  '--ember-delay': `${(index % 7) * -0.8}s`,
                }}
              />
            ))}
          </div>
          <div className="home-welcome">
            <div className="home-clock" aria-label="Local time">
              {clock.toLocaleTimeString(undefined, {
                hour: 'numeric',
                minute: '2-digit',
                hourCycle: homePreferences.timeFormat === '12h' ? 'h12' : 'h23',
              })}
            </div>
            <div className="home-date">
              <span className="home-eyebrow">YOUR ARCHIVE · YOUR MOMENT</span>
              <p>{clock.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</p>
            </div>
          </div>
          <div className="home-widget-grid">
            <article className="home-widget home-now-playing">
              <div className="home-widget-heading"><span>NOW PLAYING</span><Headphones size={16}/></div>
              {current ? <div className="home-current-track">
                <span className="home-feature-vinyl" aria-hidden="true"><span><CoverArt song={current}/></span></span>
                <button className="home-current-open" onClick={() => setSelected(current)} aria-label={`View details for ${current.name}`}>
                  <span className="home-current-art"><CoverArt song={current}/></span>
                  <span className="home-current-copy">
                    <strong>{current.name}</strong>
                    <span>{current.credited_artists || current.era?.name || 'Juice WRLD'}</span>
                    <span className="home-playback-progress">
                      <span style={{ width: duration ? `${Math.min(100, (playhead / duration) * 100)}%` : '0%' }}/>
                    </span>
                  </span>
                </button>
                <button aria-label={playing ? 'Pause current song' : 'Play current song'} onClick={() => setPlaying(value => !value)}>
                  {playing ? <Pause size={17} fill="currentColor"/> : <Play size={17} fill="currentColor"/>}
                </button>
              </div> : <div className="home-widget-empty">
                <p>Pick up where the music takes you.</p>
                <button onClick={() => setActivePage('discover')}><Library size={14}/> Explore songs</button>
              </div>}
            </article>

            {homePreferences.showWeather && <article className="home-widget home-weather">
              <div className="home-widget-heading"><span>WEATHER</span><MapPin size={15}/></div>
              {weather.status === 'ready' ? <div className="home-weather-content">
                <WeatherIcon size={35}/>
                <div><strong>{weather.temperature}°</strong><span>{weatherDetails(weather.code).label}</span></div>
                <small>{weather.city}</small>
              </div> : weather.status === 'loading' ? <div className="home-weather-message"><LoaderCircle className="spin" size={18}/> Getting the forecast...</div>
                : weather.status === 'error' ? <div className="home-weather-message home-weather-error">
                  <span>{weather.message}</span>
                  <button onClick={() => setWeatherRetry(value => value + 1)}><RefreshCw size={13}/> Retry</button>
                </div> : <div className="home-weather-message">
                  <span>Add a city to see its local weather.</span>
                  <button onClick={() => { setHomeCityDraft(homePreferences.city); setShowHomeSettings(true) }}><Settings2 size={13}/> Set location</button>
                </div>}
            </article>}

            {homePreferences.showLyrics && <article className={`home-widget home-lyrics home-lyrics-${homePreferences.lyricStyle}`}>
              <div className="home-widget-heading"><span>LYRICS IN SYNC</span><Captions size={17}/></div>
              {current && currentLyrics.length ? <>
                <div className="home-lyric-lines">
                  {homeLyricLines.map((line, index) => {
                    const lineIndex = lyricWindowStart + index
                    return <button
                      key={`${line.time}-${lineIndex}`}
                      className={lineIndex === activeLyricIndex ? 'home-lyric-line active' : 'home-lyric-line'}
                      onClick={() => {
                        if (audioRef.current) audioRef.current.currentTime = line.time
                        setPlayhead(line.time)
                      }}
                    >{line.text}</button>
                  })}
                </div>
                <span className="home-lyrics-song">{current.name} · click a line to jump to it</span>
              </> : <div className="home-widget-empty">
                <p>{current ? 'Add your timed lyric file to follow along.' : 'Lyrics will follow your current track here.'}</p>
                {current && <button onClick={() => lyricsFileRef.current?.click()}><FileUp size={14}/> Add .LRC lyrics</button>}
              </div>}
              {lyricsImportError && <p className="lyrics-import-error">{lyricsImportError}</p>}
            </article>}

            {homePreferences.showRecent && <article className="home-widget home-recent">
              <div className="home-widget-heading"><span>RECENTLY PLAYED</span><Disc3 size={16}/></div>
              {recentTracks.length ? <div className="home-recent-list">
                {recentTracks.slice(0, 4).map(song => (
                  <button key={song.id} onClick={() => togglePlay(song, recentTracks)}>
                    <span className="home-recent-art"><CoverArt song={song}/></span>
                    <span className="home-recent-copy"><strong>{song.name}</strong><small>{song.credited_artists || song.era?.name || 'Juice WRLD'}</small></span>
                    <Play size={14} fill="currentColor"/>
                  </button>
                ))}
              </div> : <div className="home-widget-empty"><p>Your listening history will appear here.</p></div>}
            </article>}
          </div>
          <nav className="home-dock" aria-label="Quick navigation">
            <button className="home-dock-active" aria-label="Home" title="Home" onClick={() => setActivePage('home')}><HomeIcon size={17}/></button>
            <button aria-label="Discover" title="Discover" onClick={() => {
              setActivePage('discover')
              setActivePlaylistId(null)
              setShowFavorites(false)
            }}><Search size={17}/></button>
            <button aria-label="Favorites" title="Favorites" onClick={() => {
              setActivePage('discover')
              setActivePlaylistId(null)
              setShowFavorites(true)
            }}><Heart size={17}/></button>
            <button aria-label="Toggle synced lyrics" title="Synced lyrics" onClick={() => {
              if (current) {
                setLyricsImportError('')
                setShowSyncedLyrics(value => !value)
              } else {
                setActivePage('discover')
              }
            }}><Captions size={18}/></button>
            <button aria-label="Create playlist" title="Create playlist" onClick={() => setShowCreatePlaylist(true)}><ListMusic size={17}/></button>
          </nav>
        </section> : <>
        {!activePlaylist && !showFavorites && <section className="hero">
          <div className="hero-copy">
            <div className="hero-label"><Sparkles size={14}/> THE ARCHIVE, REIMAGINED</div>
            <h1>Find the feeling<br/>behind the <em>music.</em></h1>
            <p>Every era. Every version. One place to get lost in the sound of Juice WRLD.</p>
            <div className="hero-actions">
              {featuredSong
                ? <button className="hero-play" onClick={() => togglePlay(featuredSong, songs)}>
                    <Play size={16} fill="currentColor"/> Play featured track
                  </button>
                : <button className="hero-play" onClick={randomRadio} disabled={radioLoading}>
                    <Headphones size={17}/> {radioLoading ? 'Tuning in...' : 'Tune in to radio'}
                  </button>}
              <span className="hero-track-count"><strong>{stats?.total_songs || count || '999'}</strong> in the archive</span>
            </div>
            <div className="hero-signal"><span/> A living archive for the fans</div>
          </div>
          <div className={`hero-artwork${playing && current?.id === featuredSong?.id ? ' hero-artwork-playing' : ''}`}>
            <div className="hero-art-halo"/>
            <div className="hero-vinyl"/>
            <div className="hero-cover">
              {featuredSong ? <CoverArt song={featuredSong}/> : <div className="hero-placeholder"><Disc3/><span>999</span></div>}
            </div>
            <div className="hero-art-stamp">JUICE<br/>WRLD<span>999</span></div>
            <div className="hero-art-caption"><span>NOW SPINNING</span><strong>{featuredSong?.name || 'LEGENDS NEVER DIE'}</strong></div>
          </div>
          <div className="hero-index">999 <span>FOREVER</span></div>
        </section>}

        {!activePlaylist && !showFavorites && <section className="search-panel">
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
        </section>}

        {error && <div className="error">{error}</div>}

        {loading && !activePlaylist && !showFavorites ? (
          <div className="loading"><LoaderCircle className="spin"/> Loading archive</div>
        ) : (
          <>
            <div className="results-heading">
            <div className="results-title">
              <span className="eyebrow">{activePlaylist ? 'YOUR COLLECTION' : showFavorites ? 'SAVED IN YOUR HEART' : 'THE DEEP CUTS'}</span>
              <h2>{activePlaylist?.name || (showFavorites ? 'Your favorites' : 'Explore the archive')}</h2>
              <p>{activePlaylist ? `${displaySongs.length} tracks in this mix` : showFavorites ? `${displaySongs.length} tracks you love` : `${count.toLocaleString()} tracks across every era`}</p>
            </div>
            <span className="results-count">{activePlaylist || showFavorites ? `${displaySongs.length} TRACKS` : `${count.toLocaleString()} TRACKS`}</span>
              {(activePlaylist || showFavorites) && <button className="playlist-play" disabled={!displaySongs.length} onClick={() => togglePlay(displaySongs[0], displaySongs)}>
                <Play size={16} fill="currentColor"/> {showFavorites ? 'Play favorites' : 'Play playlist'}
              </button>}
            </div>
            <section className="grid">
              {displaySongs.map(song => {
                const stream = getStream(song)
                const active = current?.id === song.id
                return (
                  <article className={`song-card${active ? ' song-card-active' : ''}`} key={song.id} onClick={() => setSelected(song)}>
                    <div className="art">
                      <CoverArt song={song} />
                      {stream && <button
                        className="play"
                        aria-label={active && playing ? 'Pause' : 'Play'}
                        onClick={event => { event.stopPropagation(); togglePlay(song, activePlaylist || showFavorites ? displaySongs : songs) }}
                      >{active && playing ? <Pause fill="currentColor"/> : <Play fill="currentColor"/>}</button>}
                    </div>
                    <div className="song-meta">
                      <h3>{song.name}</h3>
                      <p>{song.credited_artists || song.era?.name || 'Unknown artist'}</p>
                    </div>
                    <div className="song-actions">
                      {!activePlaylist && !showFavorites && <button
                        className="add-track"
                        aria-label="Add to playlist"
                        onClick={event => { event.stopPropagation(); setAddMenuSongId(addMenuSongId === song.id ? null : song.id) }}
                      ><ListPlus size={17}/></button>}
                      {activePlaylist && <button
                        className="add-track"
                        aria-label="Remove from playlist"
                        onClick={event => { event.stopPropagation(); removeFromPlaylist(song.id) }}
                      ><Trash2 size={16}/></button>}
                      <button
                        className={favorites.includes(song.id) ? 'heart liked' : 'heart'}
                        aria-label="Favorite"
                        onClick={event => { event.stopPropagation(); toggleFavorite(song) }}
                      ><Heart fill={favorites.includes(song.id) ? 'currentColor' : 'none'} size={17}/></button>
                    </div>
                    {addMenuSongId === song.id && <div className="add-menu" onClick={event => event.stopPropagation()}>
                      <strong>Add to playlist</strong>
                      {playlists.map(list => <button key={list.id} onClick={() => addToPlaylist(list.id, song)}>{list.name}</button>)}
                      <button className="create-from-menu" onClick={() => { setPendingSong(song); setShowCreatePlaylist(true); setAddMenuSongId(null) }}>
                        <Plus size={14}/> New playlist
                      </button>
                    </div>}
                  </article>
                )
              })}
            </section>
            {!displaySongs.length && <div className="empty">
              <Disc3/>
              <h2>{activePlaylist ? 'This playlist is empty' : showFavorites ? 'No favorites yet' : error ? 'The signal is quiet right now' : 'No songs found'}</h2>
              <p>{activePlaylist ? 'Add songs from Discover to build your mix.' : showFavorites ? 'Tap the heart on any song to save it here.' : error ? 'The archive could not connect. Give it another try in a moment.' : 'Try a different search or filter.'}</p>
              {!activePlaylist && !showFavorites && error && <button className="retry-button" onClick={() => setRetryToken(token => token + 1)}>Retry connection</button>}
            </div>}
            {!activePlaylist && !showFavorites && pages > 1 && <div className="pagination">
              <button disabled={page === 1} onClick={() => setPage(v => v - 1)}><ChevronLeft size={18}/></button>
              <span>Page {page} of {pages}</span>
              <button disabled={page >= pages} onClick={() => setPage(v => v + 1)}><ChevronRight size={18}/></button>
            </div>}
          </>
        )}
        </>}
        <input
          ref={lyricsFileRef}
          className="lyrics-file-input"
          type="file"
          accept=".lrc,text/plain"
          onChange={importSyncedLyrics}
        />
      </main>

      {showHomeSettings && <div className="modal-backdrop" onClick={() => setShowHomeSettings(false)}>
        <section className="home-settings-modal" onClick={event => event.stopPropagation()}>
          <button className="modal-close" aria-label="Close customization" onClick={() => setShowHomeSettings(false)}><X/></button>
          <div className="home-settings-icon"><Settings2 size={20}/></div>
          <p className="eyebrow">MAKE IT YOURS</p>
          <h2>Customize your home</h2>
          <p className="home-settings-description">Choose what shows on your dashboard. These settings are saved on this device.</p>
          <div className="home-settings-toggles">
            {[
              ['showWeather', 'Weather widget'],
              ['showLyrics', 'Synced lyrics widget'],
              ['showRecent', 'Recently played widget'],
            ].map(([key, label]) => <label key={key}>
              <span>{label}</span>
              <input
                type="checkbox"
                checked={homePreferences[key]}
                onChange={event => setHomePreferences(preferences => ({ ...preferences, [key]: event.target.checked }))}
              />
            </label>)}
          </div>
          <label className="home-setting-label" htmlFor="home-time-format">Clock format</label>
          <select
            id="home-time-format"
            className="home-setting-select"
            value={homePreferences.timeFormat}
            onChange={event => setHomePreferences(preferences => ({ ...preferences, timeFormat: event.target.value }))}
          >
            <option value="12h">12-hour</option>
            <option value="24h">24-hour</option>
          </select>
          <label className="home-setting-label" htmlFor="home-city">Weather city</label>
          <form className="home-city-form" onSubmit={event => {
            event.preventDefault()
            setHomePreferences(preferences => ({ ...preferences, city: homeCityDraft.trim() }))
          }}>
            <input id="home-city" value={homeCityDraft} maxLength={80} onChange={event => setHomeCityDraft(event.target.value)} placeholder="e.g. Chicago" />
            <button type="submit"><MapPin size={14}/> Set city</button>
          </form>
          <span className="home-setting-note">Weather uses the city you enter; no precise location is collected.</span>
          <label className="home-setting-label" htmlFor="home-visualizer">Home background visualizer</label>
          <select
            id="home-visualizer"
            className="home-setting-select"
            value={homePreferences.visualizer}
            onChange={event => setHomePreferences(preferences => ({ ...preferences, visualizer: event.target.value }))}
          >
            <option value="bars">Soft spectrum bars</option>
            <option value="orbit">Vinyl orbit</option>
            <option value="embers">Floating embers</option>
            <option value="off">Off</option>
          </select>
          <label className="home-settings-inline-toggle">
            <span>Accent edge lighting</span>
            <input
              type="checkbox"
              checked={homePreferences.edgeLight}
              onChange={event => setHomePreferences(preferences => ({ ...preferences, edgeLight: event.target.checked }))}
            />
          </label>
          <label className="home-setting-label" htmlFor="home-lyric-style">Lyrics appearance</label>
          <select
            id="home-lyric-style"
            className="home-setting-select"
            value={homePreferences.lyricStyle}
            onChange={event => setHomePreferences(preferences => ({ ...preferences, lyricStyle: event.target.value }))}
          >
            <option value="cinematic">Cinematic · large serif</option>
            <option value="classic">Classic · clean sans-serif</option>
            <option value="mono">Studio · monospaced</option>
            <option value="karaoke">Karaoke · centered highlight</option>
          </select>
          <span className="home-setting-note">Your own font files can be added later; these presets use built-in system fonts.</span>
          <span className="home-setting-label">Lyrics for the current song</span>
          {current ? <>
            <span className="home-setting-note home-lyrics-file-status">
              {syncedLyrics[String(current.id)]?.length
                ? `Timed lyrics saved for “${current.name}” on this device.`
                : `Choose a timed .lrc file for “${current.name}”.`}
            </span>
            <div className="home-lyrics-file-actions">
              <button type="button" onClick={findOnlineLyrics} disabled={lyricsLookupStatus === 'loading'}>
                {lyricsLookupStatus === 'loading' ? <LoaderCircle className="spin" size={14}/> : <Search size={14}/>}
                {lyricsLookupStatus === 'loading' ? 'Searching...' : 'Find online'}
              </button>
              <button type="button" onClick={() => lyricsFileRef.current?.click()}><FileUp size={14}/> Choose .LRC file</button>
              {syncedLyrics[String(current.id)]?.length > 0 && <button
                type="button"
                className="home-lyrics-remove"
                onClick={() => {
                  setSyncedLyrics(files => {
                    const updated = { ...files }
                    delete updated[String(current.id)]
                    return updated
                  })
                  setLyricsImportError('')
                }}
              ><Trash2 size={14}/> Remove</button>}
            </div>
            {lyricsImportError && <p className="lyrics-import-error">{lyricsImportError}</p>}
          </> : <span className="home-setting-note">Start a song first, then choose its matching timed .LRC file.</span>}
          <span className="home-setting-label">Home accent</span>
          <div className="home-accent-options">
            {Object.entries(homeAccents).map(([name, color]) => <button
              key={name}
              className={homePreferences.accent === name ? 'selected' : ''}
              style={{ '--swatch': color }}
              aria-label={`${name} accent`}
              aria-pressed={homePreferences.accent === name}
              onClick={() => setHomePreferences(preferences => ({ ...preferences, accent: name }))}
            />)}
          </div>
        </section>
      </div>}

      {showAuth && <div className="modal-backdrop" onClick={() => { setShowAuth(false); setAuthPassword('') }}>
        <section className="account-modal" onClick={event => event.stopPropagation()}>
          <button className="modal-close" aria-label="Close" onClick={() => { setShowAuth(false); setAuthPassword('') }}><X/></button>
          {authUser ? <>
            <div className="account-modal-icon"><Cloud size={21}/></div>
            <p className="eyebrow">YOUR ACCOUNT</p>
            <h2>You're signed in.</h2>
            <p className="account-description">Your favorites and playlists sync to this account.</p>
            <div className="account-identity">
              <UserRound size={17}/>
              <span>{authUser.email}</span>
              <b>{cloudLabel}</b>
            </div>
            {accountError && <p className="auth-error">{accountError}</p>}
            {cloudStatus === 'error' && <button
              className="account-retry"
              onClick={() => {
                if (syncReady) {
                  setCloudStatus('syncing')
                  setSyncRetry(retry => retry + 1)
                } else {
                  void loadLibraryRef.current?.(authUser)
                }
              }}
            >Retry sync</button>}
            <button className="signout-button" onClick={handleSignOut} disabled={authBusy}>
              <LogOut size={16}/> {authBusy ? 'Signing out...' : 'Sign out'}
            </button>
          </> : <>
            <div className="account-modal-icon"><UserRound size={21}/></div>
            <p className="eyebrow">YOUR MUSIC, EVERYWHERE</p>
            <h2>{authMode === 'signup' ? 'Create your account' : 'Welcome back'}</h2>
            <p className="account-description">Sign in to keep your favorites and playlists with you on every device.</p>
            {!isSupabaseConfigured ? <div className="account-setup-note">
              <strong>Cloud accounts need a free Supabase project.</strong>
              <span>Set up the project and add its URL and public anon key as GitHub Actions secrets. See the account setup steps in the repository README.</span>
            </div> : <form className="auth-form" onSubmit={handleAuthSubmit}>
              <label htmlFor="account-email">Email</label>
              <input
                id="account-email"
                type="email"
                autoComplete="email"
                required
                value={authEmail}
                onChange={event => setAuthEmail(event.target.value)}
                placeholder="you@example.com"
              />
              <label htmlFor="account-password">Password</label>
              <input
                id="account-password"
                type="password"
                autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                minLength={6}
                required
                value={authPassword}
                onChange={event => setAuthPassword(event.target.value)}
                placeholder="At least 6 characters"
              />
              {authError && <p className="auth-error">{authError}</p>}
              {authMessage && <p className="auth-message">{authMessage}</p>}
              <button className="auth-submit" disabled={authBusy}>
                {authBusy ? 'One moment...' : authMode === 'signup' ? 'Create account' : 'Sign in'}
              </button>
              <p className="auth-switch">
                {authMode === 'signup' ? 'Already have an account?' : 'New to the archive?'}
                <button type="button" onClick={() => {
                  setAuthMode(mode => mode === 'signup' ? 'signin' : 'signup')
                  setAuthError('')
                  setAuthMessage('')
                }}>{authMode === 'signup' ? 'Sign in' : 'Create one'}</button>
              </p>
            </form>}
            {!isSupabaseConfigured && authError && <p className="auth-error">{authError}</p>}
          </>}
        </section>
      </div>}

      {showSyncedLyrics && current && <section className="synced-lyrics-panel" aria-label="Synced lyrics">
        <header className="synced-lyrics-header">
          <div className="synced-lyrics-heading">
            <Captions size={18}/>
            <div><span>NOW PLAYING</span><strong>{current.name}</strong></div>
          </div>
          <div className="synced-lyrics-actions">
            <button className="lyrics-import" onClick={findOnlineLyrics} disabled={lyricsLookupStatus === 'loading'}>
              {lyricsLookupStatus === 'loading' ? <LoaderCircle className="spin" size={15}/> : <Search size={15}/>}
              {lyricsLookupStatus === 'loading' ? 'Searching...' : 'Find lyrics'}
            </button>
            <button className="lyrics-import" onClick={() => lyricsFileRef.current?.click()}>
              <FileUp size={15}/> Add .LRC
            </button>
            <button className="lyrics-close" aria-label="Close lyrics" onClick={() => setShowSyncedLyrics(false)}><X size={18}/></button>
          </div>
        </header>
        {lyricsImportError && <p className="lyrics-import-error panel-error">{lyricsImportError}</p>}
        {currentLyrics.length ? <>
          <div className="synced-lyrics-list">
            {currentLyrics.map((line, index) => (
              <button
                className={`synced-lyric-line${index === activeLyricIndex ? ' active' : ''}`}
                key={`${line.time}-${index}`}
                ref={element => { lyricLineRefs.current[index] = element }}
                onClick={() => {
                  if (audioRef.current) audioRef.current.currentTime = line.time
                  setPlayhead(line.time)
                }}
              >{line.text}</button>
            ))}
          </div>
          <p className="lyrics-source-note">Timed lines from your .LRC file · saved in this browser</p>
        </> : <div className="lyrics-empty">
          <div className="lyrics-empty-icon"><Music2 size={22}/></div>
          <h2>Bring the words in time.</h2>
          <p>Load a timed <code>.lrc</code> file to follow along. The active line will light up as the song plays.</p>
          <button className="lyrics-import primary" onClick={() => lyricsFileRef.current?.click()}><FileUp size={16}/> Choose an .LRC file</button>
          <small>Use a lyrics file you have the right to use. Lines stay on this device.</small>
        </div>}
      </section>}

      {selected && <div className="modal-backdrop" onClick={() => setSelected(null)}>
        <article className="modal" onClick={e => e.stopPropagation()}>
          <button className="modal-close" onClick={() => setSelected(null)}><X/></button>
          <div className={`modal-art${playing && current?.id === selected.id ? ' modal-art-playing' : ''}`}>
            <div className="modal-vinyl">
              <div className="modal-vinyl-label"><CoverArt song={selected}/></div>
            </div>
            <div className="modal-cover"><CoverArt song={selected}/></div>
          </div>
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
            <div className="lyrics-links">
              <span>Find lyrics</span>
              <a
                href={`https://genius.com/search?q=${encodeURIComponent(`${selected.name} ${selected.credited_artists || 'Juice WRLD'}`)}`}
                target="_blank"
                rel="noreferrer"
              >Genius <ExternalLink size={13}/></a>
              <a
                href={`https://www.musixmatch.com/search/${encodeURIComponent(`${selected.name} ${selected.credited_artists || 'Juice WRLD'}`)}`}
                target="_blank"
                rel="noreferrer"
              >Musixmatch <ExternalLink size={13}/></a>
            </div>
            {getStream(selected) && <button className="modal-play" onClick={() => togglePlay(selected, playQueue.length ? playQueue : songs)}><Play fill="currentColor"/> Play track</button>}
          </div>
        </article>
      </div>}

      {showCreatePlaylist && <div className="modal-backdrop" onClick={() => { setShowCreatePlaylist(false); setPendingSong(null) }}>
        <form className="create-playlist-modal" onClick={event => event.stopPropagation()} onSubmit={createPlaylist}>
          <button className="modal-close" type="button" aria-label="Close" onClick={() => { setShowCreatePlaylist(false); setPendingSong(null) }}><X/></button>
          <p className="eyebrow">YOUR SOUNDTRACK</p>
          <h2>Create a playlist</h2>
          <label htmlFor="playlist-name">Playlist name</label>
          <input
            id="playlist-name"
            autoFocus
            maxLength={60}
            value={playlistName}
            onChange={event => setPlaylistName(event.target.value)}
            placeholder="Late night drives..."
          />
          <button className="playlist-create-submit" type="submit" disabled={!playlistName.trim()}>Create playlist</button>
        </form>
      </div>}

      {current && <footer className={`player${playing ? ' is-playing' : ''}`}>
        <div className="now-playing">
          <button className="now-playing-open" onClick={() => setSelected(current)} aria-label={`View details for ${current.name}`}>
            <span className="mini-art"><span className="vinyl-label"><CoverArt song={current} /></span></span>
            <span className="now-playing-copy">
              <strong>{current.name}</strong>
              <span>{current.credited_artists || current.era?.name || 'Juice WRLD'}</span>
            </span>
          </button>
          <div className="player-library-actions">
            <button
              className={`player-library-action${favorites.includes(current.id) ? ' liked' : ''}`}
              aria-label={favorites.includes(current.id) ? 'Remove from favorites' : 'Add to favorites'}
              aria-pressed={favorites.includes(current.id)}
              title={favorites.includes(current.id) ? 'Remove from favorites' : 'Add to favorites'}
              onClick={() => toggleFavorite(current)}
            ><Heart size={17} fill={favorites.includes(current.id) ? 'currentColor' : 'none'}/></button>
            <button
              className={`player-library-action${playerPlaylistMenu ? ' selected' : ''}`}
              aria-label="Add current song to playlist"
              aria-expanded={playerPlaylistMenu}
              title="Add to playlist"
              onClick={() => setPlayerPlaylistMenu(value => !value)}
            ><ListPlus size={18}/></button>
            {playerPlaylistMenu && <div className="player-add-menu">
              <strong>Add to playlist</strong>
              {playlists.map(list => <button key={list.id} onClick={() => addToPlaylist(list.id, current)}>
                <ListMusic size={14}/>{list.name}
              </button>)}
              {!playlists.length && <span className="player-add-menu-empty">No playlists yet.</span>}
              <button className="create-from-menu" onClick={() => {
                setPendingSong(current)
                setShowCreatePlaylist(true)
                setPlayerPlaylistMenu(false)
              }}><Plus size={14}/> New playlist</button>
            </div>}
          </div>
        </div>
        <div className="player-center">
          <div className="player-controls">
            <button
              className={`player-icon-control${loopTrack ? ' control-active' : ''}`}
              aria-label={loopTrack ? 'Turn repeat off' : 'Repeat current track'}
              aria-pressed={loopTrack}
              title={loopTrack ? 'Repeat on' : 'Repeat current track'}
              onClick={() => setLoopTrack(value => !value)}
            ><Repeat size={16}/></button>
            <button className="lyrics-toggle" aria-label="Toggle synced lyrics" title="Synced lyrics" onClick={() => { setLyricsImportError(''); setShowSyncedLyrics(value => !value) }}>
              <Captions size={18}/>
            </button>
            <button className="player-icon-control" aria-label="Previous track" title="Previous track" onClick={playPreviousInQueue}>
              <SkipBack size={17} fill="currentColor"/>
            </button>
            <button className="player-play" aria-label={playing ? 'Pause' : 'Play'} onClick={() => setPlaying(v => !v)}>
              {playing ? <Pause fill="currentColor"/> : <Play fill="currentColor"/>}
            </button>
            <button className="player-icon-control" aria-label="Next track" title="Next track" onClick={playNextInQueue}>
              <SkipForward size={17} fill="currentColor"/>
            </button>
          </div>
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
          loop={loopTrack}
          onLoadedMetadata={event => setDuration(event.currentTarget.duration)}
          onTimeUpdate={event => setPlayhead(event.currentTarget.currentTime)}
          onEnded={playNextInQueue}
          onError={() => {
            setPlaying(false)
            setError(`Could not load audio for ${current.name}. The file may be unavailable.`)
          }}
        />
        <label className="volume">
          <Volume2 size={18}/>
          <input
            aria-label="Volume"
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={volume}
            style={{ '--volume-level': `${volume * 100}%` }}
            onChange={event => setVolume(Number(event.target.value))}
          />
        </label>
      </footer>}
    </div>
  )
}
