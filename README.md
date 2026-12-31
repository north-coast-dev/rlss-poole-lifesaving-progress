# RLSS Poole Lifesaving Progress

React + Vite starter for the RLSS Poole Lifesaving Progress app.

## Cloudflare Pages build settings
- Framework preset: Vite
- Build command: `npm run build`
- Build output directory: `dist`
- Root directory: `/`

## Supabase environment variables
Set these in Cloudflare Pages > Settings > Environment variables:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY` (Supabase publishable key)

The app is a starter scaffold, not production-ready. Trainer editing screens and admin management screens are not yet implemented. The database access policies require independent security review and testing before any real children's information is entered. Award section names are placeholders.
