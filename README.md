# Juice WRLD Archive

A React music archive app for browsing, searching, and playing catalog data from the public Juice WRLD API.

## Features

- Song discovery with category and era filters
- Name, artist, producer, and lyrics search
- Paginated catalog results
- Song detail modal
- Random radio playback
- Audio player with previous/next, repeat, seek, and volume controls
- Click the now-playing track to view its cover art, spinning vinyl, and track details
- Favorites and playlists saved locally for guests
- Optional Supabase accounts to sync favorites and playlists across devices
- Synced lyrics from timestamped `.lrc` files you provide
- Customizable home dashboard with local time, city weather, synced lyrics, and listening history

## Development

```bash
npm install
cp .env.example .env
npm run dev
```

## Build

```bash
npm run build
```

## API

The app uses `https://juicewrldapi.com/juicewrld`.

## Optional account sync (free Supabase tier)

Guest mode works without an account. To enable email/password accounts and cloud-synced favorites/playlists:

1. Create a free project at [Supabase](https://supabase.com/).
2. In the Supabase SQL Editor, run [`supabase/schema.sql`](supabase/schema.sql). Row-level security restricts each account to its own library.
3. In **Project Settings → API**, copy the Project URL and the **anon/public** key. Never use or publish the `service_role` key.
4. For local development, put those values in `.env` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
5. In the GitHub repository, add Actions secrets named `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under **Settings → Secrets and variables → Actions**. The Pages workflow injects them during the build.
6. In Supabase **Authentication → URL Configuration**, set the site URL to `https://dallasssswd.github.io/juicewrld-archive/` and add that URL to the redirect allow list.
7. Re-run **Deploy to GitHub Pages** from the repository's **Actions** tab so the new build picks up the secrets.

The first sign-in merges the current guest library with that account's cloud library. New changes sync automatically after a short delay. Email verification behavior is controlled by the Supabase project's Auth settings.

## Synced lyrics

Start a track, open **Customize** on Home or the captions button in the player, then choose **Find online** or select a timestamped `.lrc` file for the current song. Active lines follow playback, and selecting a line seeks to its timestamp. Imported and fetched lyric files are stored locally in the current browser and are not uploaded or synced to Supabase.

Online lookup uses the official Musixmatch API through the Supabase Edge Function in [`supabase/functions/musixmatch-lyrics`](supabase/functions/musixmatch-lyrics). First confirm your Musixmatch developer account and plan permit timed-lyrics access. In Supabase, add `MUSIXMATCH_API_KEY` under **Edge Functions → Secrets**, then deploy the function from a terminal with the Supabase CLI linked to your project:

```bash
supabase functions deploy musixmatch-lyrics
```

Never put the Musixmatch key in a `VITE_` variable, the website, or GitHub Pages build secrets; those values are exposed to visitors. If the function is not configured, the plan does not allow timed lyrics, or no match is available, choose a local `.lrc` file instead.

## Home dashboard

The Home screen uses an immersive starfield layout with an oversized clock, a vinyl-backed album card, and synchronized lyrics. It also shows recent tracks and optional weather. Use **Customize** to choose which widgets appear, switch between 12- and 24-hour time, select an accent color, choose an animated background visualizer, and enable edge lighting. Lyric appearance has cinematic, classic, monospaced, and karaoke presets. Preferences and recent tracks are saved in that browser; custom font uploads can be added later.

Weather is optional: enter a city in **Customize** to look up its current conditions through [Open-Meteo](https://open-meteo.com/). The app uses the city you enter rather than requesting browser location access. Weather and imported lyrics are not synced between devices.
