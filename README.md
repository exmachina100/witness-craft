# Witness Craft

ArtCraft's crafting studio (v0.41.1), rebuilt as a Lovable web app with:

- **Witness AI design system**: paper and red-orange palette, mono labels, Jockey One and Tiny5 brand lockup.
- **Lovable Cloud login**: Google through Lovable auth, plus email and password. ArtCraft's Storyteller login is removed.
- **Witness credits**: every Kie and Gemini call costs `ceil(provider_usd × 1.60 × 59.52)` credits. The server debits credits before the call and refunds them on any failure.

## Put it on Lovable (no credits spent)

1. Push this repo to GitHub.
2. In Lovable, create or open a project, then connect it to this GitHub repo. Lovable syncs commits for free.
3. Enable **Lovable Cloud**. It injects `VITE_SUPABASE_*`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
4. Run `supabase/migrations/20261129000000_witness_craft_core.sql` on the Cloud database. It creates profiles, the ledger, generations, pricing and the storage bucket.
5. Add the Cloud secrets `KIE_API_KEY` and `GEMINI_API_KEY`.

## Pricing

| What | Where |
| --- | --- |
| Provider USD per model | `src/lib/pricing.ts` → `MODELS` |
| Markup (default 0.60) | `pricing_settings.markup` (live) |
| Credits per USD (default 59.52) | `pricing_settings.credits_per_usd` (live) |
| Signup grant (default 50) | `pricing_settings.signup_grant` |

`npm test` checks the formula, including a never-below-cost check across every model.

## Apps

**Live:** Create Image, Create Video, Edit Image, Remove Background, Angles.

**Admin:** `gpravin1308@gmail.com` becomes admin automatically on first sign-in (`admin_emails` table). Admins get `/studio/admin` for live markup, credit grants and the ledger.

**Still being ported from ArtCraft:** Audio, Image to 3D Object and World, Frame Extractor, Background Change, Storyboard, Moodboard, Video Editor, 2D Image Editor, 3D Stage.

## Develop

```
npm install
npm run dev      # http://localhost:8080
npm run build
npm test
```
