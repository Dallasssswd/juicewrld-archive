const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

async function musixmatch(method: string, params: Record<string, string>) {
  const apiKey = Deno.env.get('MUSIXMATCH_API_KEY')
  if (!apiKey) throw new Error('The Musixmatch API key is not configured on the server.')

  const url = new URL(`https://api.musixmatch.com/ws/1.1/${method}`)
  url.search = new URLSearchParams({ ...params, apikey: apiKey, format: 'json' }).toString()
  const response = await fetch(url)
  const result = await response.json()
  const header = result?.message?.header
  if (!response.ok || header?.status_code !== 200) {
    const message = typeof header?.status_message === 'string' ? header.status_message : 'Musixmatch request failed.'
    throw new Error(message)
  }
  return result.message.body
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return jsonResponse({ error: 'Use POST for lyric lookup.' }, 405)

  try {
    const body = await request.json()
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonResponse({ error: 'Request body must be a JSON object.' }, 400)
    }
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 180) : ''
    const artist = typeof body.artist === 'string' ? body.artist.trim().slice(0, 180) : ''
    if (!title) return jsonResponse({ error: 'A song title is required.' }, 400)

    const search = await musixmatch('track.search', {
      q_track: title,
      ...(artist ? { q_artist: artist } : {}),
      page_size: '10',
      s_track_rating: 'desc',
    })
    const results = Array.isArray(search?.track_list) ? search.track_list : []
    const tracks = results
      .map((item: { track?: Record<string, unknown> }) => item.track)
      .filter((track): track is Record<string, unknown> => Boolean(track))
    const titleQuery = normalize(title)
    const artistQuery = normalize(artist)
    const candidates = tracks
      .filter(track => track.has_subtitles === 1 || track.has_subtitles === true || track.has_subtitles === '1')
      .map(track => {
        const trackTitle = normalize(String(track.track_name || ''))
        const trackArtist = normalize(String(track.artist_name || ''))
        const titleScore = !trackTitle
          ? 0
          : trackTitle === titleQuery
            ? 4
            : trackTitle.includes(titleQuery) || titleQuery.includes(trackTitle)
              ? 2
              : 0
        const artistScore = !artistQuery || !trackArtist
          ? 0
          : trackArtist === artistQuery
            ? 3
            : trackArtist.includes(artistQuery) || artistQuery.includes(trackArtist)
              ? 1
              : 0
        const requestedDuration = Number(body.duration)
        const trackDuration = Number(track.track_length)
        const durationScore = Number.isFinite(requestedDuration) && requestedDuration > 0 && trackDuration > 0
          ? Math.abs(requestedDuration - trackDuration) < 8 ? 2 : 0
          : 0
        return { track, score: titleScore + artistScore + durationScore }
      })
      .sort((left, right) => right.score - left.score)

    const selected = candidates[0]?.track
    if (!selected || candidates[0].score < 2) {
      return jsonResponse({ error: 'No close timed-lyrics match was found.' }, 404)
    }

    const subtitle = await musixmatch('track.subtitle.get', {
      track_id: String(selected.track_id),
      subtitle_format: 'lrc',
    })
    const lrc = subtitle?.subtitle?.subtitle_body
    if (typeof lrc !== 'string' || !lrc.trim()) {
      return jsonResponse({ error: 'Musixmatch did not return timed lyrics for this track.' }, 404)
    }
    return jsonResponse({ lrc })
  } catch (error) {
    console.error('Musixmatch lyrics lookup failed:', error)
    return jsonResponse({
      error: error instanceof Error ? error.message : 'Unexpected lyrics lookup error.',
    }, 502)
  }
})
