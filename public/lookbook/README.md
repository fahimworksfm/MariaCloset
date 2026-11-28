# Lookbook photos ("The Edit" section on the homepage)

Drop editorial / lifestyle photos here and the matching tile upgrades from its
accent-gradient plate to the real photo automatically — no code change needed.
(Until a file exists, the tile shows an elegant placeholder plate.)

Live tiles are edited at /admin/lookbook. The files below are the defaults that
`npm run db:seed` loads into a fresh database (see `src/data/lookbook.ts`).

| File                   | Look          |
|------------------------|---------------|
| `rose-anarkali.jpg`    | Rose & Olive (the large feature tile) |
| `teal-gharara.jpg`     | After Dark    |
| `ivory-jacket-set.jpg` | Ivory Hour    |
| `gold-yoke-kurta.jpg`  | Gold Thread   |
| `printed-skirt.jpg`    | Colour Story  |

All tiles are portrait and crop to 4:5. The image drifts a little as you scroll,
so leave about 15% headroom above the subject.

The older photos in this folder (`wedding-feature.jpg`, `reception.jpg`,
`mehndi.jpg`, `everyday.jpg`, `details.jpg`) were the first, AI-generated set.
They stay in case a database still points at them.

Tips for clean results:
- Keep the subject roughly centered — tiles use `object-cover` and may crop edges.
- ~1200–1600px on the long side is plenty; compress to keep the page fast.
- Consistent lighting/background across shots reads as one editorial set.
- Photos uploaded in /admin/lookbook are stored in Supabase Storage instead.
