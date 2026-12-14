# Juice WRLD Archive

A React music archive app for browsing, searching, and playing catalog data from the public Juice WRLD API.

## Features

- Song discovery with category and era filters
- Name, artist, producer, and lyrics search
- Paginated catalog results
- Song detail modal
- Random radio playback
- Range-capable audio streaming
- Favorites and playlists saved locally for guests
- Optional Supabase accounts to sync favorites and playlists across devices
- Synced lyrics from timestamped `.lrc` files you provide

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

Start a track, open the captions button in the player, and choose a timestamped `.lrc` file. Active lines follow playback, and selecting a line seeks to its timestamp. Imported lyric files are stored locally in the current browser and are not uploaded or synced to Supabase.
