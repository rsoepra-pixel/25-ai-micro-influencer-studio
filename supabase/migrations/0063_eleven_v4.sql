-- Eleven v4 (ElevenLabs lewat fal) sebagai suara TTS yang diutamakan.
--
-- KENAPA LEWAT FAL
--
-- Memakai kunci, antrean, gerbang saldo, dan jejak job yang sudah ada. Koneksi
-- langsung ke ElevenLabs baru perlu kalau klon suaranya mau ditawarkan: di fal
-- endpoint klon ElevenLabs tidak ditemukan (dicek 23 Des 2026).
--
-- Yang membuatnya "diutamakan" adalah TTS_UTAMA di src/routing.js, bukan baris
-- ini. Hanya influencer yang voice id v4-nya diisi yang pindah; sisanya tetap
-- memakai suara yang sekarang. Karena itu urutan migrasi dan merge bebas.
--
-- HARGA $0,08 per 1.000 karakter = tarif fal apa adanya (disetujui pemilik,
-- 23 Des 2026). Margin tinggal di kurs, jadi jangan dinaikkan di sini.
--
-- language_code "id": alasannya sama dengan 0058 — naskah kita campuran, dan
-- tebakan bahasa condong ke pelafalan Inggris. Influencer berbahasa `en`
-- ditimpa di generate/index.ts.
--
-- BELUM DIUJI LANGSUNG KE FAL. Endpoint, nama field, dan harga dibaca dari
-- halaman publik fal (fal.ai/models/elevenlabs/tts/eleven-v4/api) lewat hasil
-- pencarian. Jalankan satu job pendek dan cocokkan tagihannya sebelum dipakai
-- pelanggan. fal menyebut batas 5.000 karakter per permintaan.

insert into public.provider_models
  (model_key, label, task, provider, requires_key, quality_tier, est_price_usd, unit,
   active, voice_field, extra_input, description)
values
  ('elevenlabs/tts/eleven-v4', 'Eleven v4 (ElevenLabs)', 'tts', 'fal', 'fal', 'premium',
   0.08, 'per_1k_chars', true, 'voice', '{"language_code": "id"}'::jsonb,
   'Suara ElevenLabs generasi terbaru. Dipakai lebih dulu untuk influencer yang suara Eleven v4-nya sudah dipilih. Maksimal 5.000 karakter per naskah.')
on conflict (model_key) do update set
  label = excluded.label, task = excluded.task, provider = excluded.provider,
  requires_key = excluded.requires_key, quality_tier = excluded.quality_tier,
  est_price_usd = excluded.est_price_usd, unit = excluded.unit, active = excluded.active,
  voice_field = excluded.voice_field, extra_input = excluded.extra_input,
  description = excluded.description;

-- Batalkan (semua influencer kembali ke suara sebelumnya, tanpa deploy):
--   update public.provider_models set active = false
--    where model_key = 'elevenlabs/tts/eleven-v4';
