import React, { useEffect, useState, useCallback } from "react";
import { LibraryPicker, LibraryCard, PromptFinder } from "./library.jsx";
import { CustomersAdmin, SubscriptionCard } from "./customers.jsx";
import { MembersCard } from "./members.jsx";
import { supa, callGenerate, callSocial, callCalendar, callApp, callLinks, callMedia, STATUS_LABELS, TYPE_LABELS, usd } from "./supa.js";
import { recordBadge, recordSentence, byEffectivePrice, estimateFor, nextTierUp, modelTtsBawaan, byTts, TTS_UTAMA } from "./routing.js";
import { Info, TIP_PENULIS_AI, TIP_BERBAYAR } from "./tips.jsx";
import { hargaLabel, biayaNaskahLabel } from "./harga.js";
import { CatatAngka } from "./catat-angka.jsx";

const linkBtn = { background: "none", border: "none", padding: 0, cursor: "pointer", fontWeight: 700, fontSize: 11 };

// ---------- Koneksi akun sosial: dimatikan ----------
//
// Keputusan pemilik 16 Nov 2026: menghubungkan Instagram/TikTok (OAuth +
// publish) tidak ditawarkan ke siapa pun untuk sementara, operator juga.
// Alasannya:
//   - mode live mengharuskan tiap pelanggan punya Meta Developer app sendiri —
//     mustahil bagi pengguna Meta Business Suite biasa;
//   - jalur yang benar-benar bisa dicapai pelanggan cuma mock, dan mock
//     memalsukan "berhasil" tanpa ada yang tayang;
//   - app Meta/TikTok tingkat platform berarti review berminggu-minggu;
//   - publikasi memang manual sejak awal, dan orang toh mengunggah dari galeri
//     HP-nya sendiri.
// Link pendek tetap jalan tanpa koneksi apa pun, jadi atribusi klik per konten
// tidak hilang.
//
// Yang disembunyikan: kartu SocialConnections di Settings → Koneksi, tombol
// "Publish ke sosial" di Content Planner, dan langkah "hubungkan akun" di
// kartu Mulai dari sini. Komponennya tidak dihapus — menyalakan lagi cukup
// membalik flag ini (dan mengembalikan langkah di StartHere kalau perlu).
const KONEKSI_SOSIAL_AKTIF = false;

// ---------- Hapus media ----------
//
// Menghapus media bisa berakhir dengan tiga cara, dan orangnya harus tahu yang
// mana SEBELUM menekan tombol:
//   - filenya ikut dibuang permanen (tidak ada lagi yang memakainya);
//   - hanya entrinya yang dihapus, filenya tetap disimpan karena masih dipakai
//     storyboard, proyek UGC, foto profil, dan seterusnya (migrasi 0054);
//   - filenya memang tidak ada di penyimpanan kita (masih di server provider),
//     jadi yang bisa dihapus hanya entrinya.
// Konfirmasinya tidak boleh sekadar "yakin?" — kalimat seperti itu ditekan
// orang secara refleks dan tidak menambah informasi apa pun.
//
// Sebelum bertanya, komponen ini menanyakan dulu ke server APA yang akan
// terjadi: konten yang memakainya, apakah sudah pernah terbit, di mana saja
// filenya masih dipakai, dan untuk foto Identity Kit — berapa foto acuan yang
// tersisa setelahnya. Yang membuat orang benar-benar berhenti sejenak adalah
// kalimat yang menyebut hal spesifik.
//
// Janji di layar ikut dikirim saat menghapus (`expect`). Kalau pemakaiannya
// berubah sejak layar dibuka, server menolak dan layar ini memeriksa ulang —
// lebih baik bertanya dua kali daripada membuang file yang dijanjikan tetap
// disimpan.
function DeleteMedia({ kind, id, onDeleted, compact }) {
  const [state, setState] = useState("idle"); // idle | checking | confirm | busy
  const [usage, setUsage] = useState(null);
  const [err, setErr] = useState(null);

  async function ask() {
    setErr(null);
    setState("checking");
    try {
      setUsage(await callMedia({ action: "usage", kind, id }));
      setState("confirm");
    } catch (e) {
      setErr(e.message);
      setState("idle");
    }
  }

  async function confirm() {
    setState("busy");
    try {
      const body = { action: "delete", kind, id };
      // Server lama tidak mengirim will_remove_file — jangan kirim janji
      // yang tidak pernah ditampilkan.
      if (typeof usage?.will_remove_file === "boolean") body.expect = usage.will_remove_file ? "remove" : "keep";
      await callMedia(body);
      onDeleted?.();
    } catch (e) {
      if (e.changed) {
        try { setUsage(await callMedia({ action: "usage", kind, id })); } catch { /* pesan di bawah tetap tampil */ }
      }
      setErr(e.message);
      setState("confirm");
    }
  }

  if (err && state === "idle") {
    return <div className="msg-err tiny mt1">{err} <button type="button" className="tiny" style={linkBtn} onClick={ask}>coba lagi</button></div>;
  }

  if (state === "confirm" || state === "busy") {
    const pub = usage?.published?.length || 0;
    const place = kind === "character_asset" ? "Identity Kit" : "Drive";
    // Server lama (tanpa will_remove_file) selalu membuang filenya.
    const removes = kind !== "job" && usage?.will_remove_file !== false;
    const refs = usage?.refs || [];
    const shown = refs.slice(0, 3).map((r) => r.label);
    const title = kind === "job" ? "Hapus baris riwayat ini?" : removes ? "Hapus permanen?" : `Hapus dari ${place} saja?`;
    const label = removes || kind === "job" ? "Ya, hapus" : `Hapus dari ${place}`;
    return (
      <div className="card p3 mt1" style={{ background: "var(--stop-soft, #fadfdf)", border: "1px solid var(--warn, #a02a2a)" }}>
        <div className="tiny bold">{title}</div>
        <div className="tiny muted mt1">
          {kind === "job" ? (
            <>
              Yang dibuang hanya catatan pekerjaannya.{" "}
              {usage?.asset
                ? <><b>Medianya tetap ada di Drive</b> — hapus dari sana kalau memang mau dibuang. </>
                : <>Job ini tidak menghasilkan media. </>}
              Catatan pengeluaran juga tidak hilang: biaya tercatat terpisah di riwayat kredit.
            </>
          ) : (
            <>
          {usage?.content && <>Terpakai di konten <b>{usage.content.title}</b>. </>}
          {pub > 0 && (
            <>Konten itu <b>sudah terbit</b> — menghapus di sini tidak menurunkannya dari platform,
            tapi catatan media yang tayang akan hilang. </>
          )}
          {kind === "character_asset" && (
            <>Foto acuan {usage?.influencer_name ? <b>{usage.influencer_name}</b> : "influencer ini"} akan
            tersisa <b>{usage?.photos_left_after ?? 0}</b>
            {usage?.photos_left_after === 0 ? " — wajahnya tidak lagi punya acuan saat generate. " : ". "}</>
          )}
          {removes ? (
            <>
              Filenya ikut dihapus dan tidak bisa dikembalikan.
              {usage?.job_history && <> Riwayat produksinya tetap ada, tapi tautan medianya tidak akan bisa dibuka lagi.</>}
            </>
          ) : usage?.external ? (
            <>
              {usage?.archive_pending
                ? <>Media ini belum dipindahkan ke penyimpanan kita — filenya masih di server provider. Yang dihapus hanya entri di {place}, dan kita berhenti mencoba memindahkannya. </>
                : <>Filenya tidak disimpan di penyimpanan kita, jadi yang dihapus hanya entri di {place}. </>}
              Salinan di luar sana di luar kendali aplikasi ini.
            </>
          ) : (
            <>
              File ini masih dipakai di:{" "}
              {shown.map((l, i) => <React.Fragment key={i}>{i > 0 && ", "}<b>{l}</b></React.Fragment>)}
              {refs.length > shown.length && <> dan {refs.length - shown.length} lainnya</>}.
              {" "}Supaya itu tidak rusak, filenya tetap disimpan — yang dihapus hanya entri di {place}.
              {" "}Kalau ingin filenya ikut terhapus, lepaskan dulu dari tempat-tempat itu, lalu hapus lagi di sini.
            </>
          )}
            </>
          )}
        </div>
        {err && <div className="msg-err tiny mt1">{err}</div>}
        <div className="row mt2" style={{ gap: 6 }}>
          <button type="button" className="btn" style={{ fontSize: 11, padding: "3px 8px" }}
            disabled={state === "busy"} onClick={confirm}>
            {state === "busy" ? "Menghapus…" : label}
          </button>
          <button type="button" className="btn btn2" style={{ fontSize: 11, padding: "3px 8px" }}
            disabled={state === "busy"} onClick={() => { setState("idle"); setErr(null); }}>Batal</button>
        </div>
      </div>
    );
  }

  return (
    <button type="button" title="Hapus media ini"
      onClick={ask} disabled={state === "checking"}
      style={compact
        ? { position: "absolute", top: 4, right: 4, border: "none", borderRadius: 6, cursor: "pointer",
            background: "rgba(0,0,0,.55)", color: "#fff", fontSize: 11, lineHeight: 1, padding: "3px 6px" }
        : { ...linkBtn, color: "var(--warn, #a02a2a)" }}>
      {state === "checking" ? "…" : compact ? "\u00d7" : "Hapus"}
    </button>
  );
}

// ---------- Hooks ----------
// Throws if a Supabase result carries an error, so useQuery's catch can
// surface it instead of silently treating a failed query the same as an
// empty one (e.g. an RLS rejection looking identical to "no data yet").
export function unwrap({ data, error }, fallback = []) {
  if (error) throw new Error(error.message);
  return data ?? fallback;
}

export function useQuery(fn, deps) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const reload = useCallback(() => {
    setError(null);
    setData(null);
    fn().then(setData).catch((e) => setError(e?.message || String(e)));
  }, deps); // eslint-disable-line
  useEffect(() => { reload(); }, [reload]);
  return [data, reload, error];
}

const ErrBanner = ({ error }) => error ? <div className="msg-err mb3">Gagal memuat data: {error}</div> : null;

const BADGE_TONES = {
  green: ["var(--ok-line)", "var(--ok)"], red: ["var(--err-line)", "var(--err-strong)"],
  amber: ["var(--warn-soft)", "var(--warn)"], violet: ["var(--brand-soft)", "var(--brand-strong)"],
  blue: ["var(--blue-line)", "var(--blue-strong)"], zinc: ["var(--subtle-2)", "var(--ink-3)"],
};
export function Badge({ children, tone = "zinc" }) {
  const [bg, fg] = BADGE_TONES[tone] || BADGE_TONES.zinc;
  return <span className="badge" style={{ background: bg, color: fg }}>{children}</span>;
}

// ---------- Tujuan konten (Kenalan · Percaya · Beli) ----------
// Disimpan sebagai tofu/mofu/bofu (content_items.funnel_stage, 0060),
// ditampilkan sebagai Kenalan · Percaya · Beli. Istilah teknisnya tidak pernah
// tampil di layar. Tinggal di sini, bukan di brand.jsx, karena Arah Konten dan
// Rencana menampilkan ide yang SAMA: kalau warna atau labelnya beda di dua
// halaman, orang membacanya sebagai dua hal yang berbeda. (brand.jsx sudah
// mengimpor dari views.jsx; arah sebaliknya akan membuat impor melingkar.)
export const TUJUAN = [["tofu", "Kenalan", "blue"], ["mofu", "Percaya", "violet"], ["bofu", "Beli", "green"]];
export const labelTujuan = (v) => (TUJUAN.find(([k]) => k === v) || [])[1] || "";

// `kecil`: versi untuk sel kalender, yang lebarnya sepertujuh layar.
export function PilTujuan({ v, kecil }) {
  const t = TUJUAN.find(([k]) => k === v);
  if (!t) return null;
  if (!kecil) return <Badge tone={t[2]}>{t[1]}</Badge>;
  const [bg, fg] = BADGE_TONES[t[2]];
  return (
    <span style={{ background: bg, color: fg, borderRadius: 99, padding: "0 5px", fontSize: 10, fontWeight: 700, flexShrink: 0, lineHeight: "15px" }}>
      {t[1]}
    </span>
  );
}

const statusTone = (s) =>
  s === "succeeded" || s === "active" || s === "done" || s === "published" ? "green"
  : s === "failed" || s === "blocked" ? "red"
  : s === "running" || s === "queued" || s === "producing" || s === "in_progress" ? "amber"
  : "zinc";

// ---------- Baris tab ----------
// Dipakai Settings DAN Production Studio. Dua halaman yang tabnya terlihat
// berbeda akan terbaca sebagai dua aplikasi yang berbeda, jadi bentuknya
// satu dan tinggal satu di sini.
//
// `hints` (opsional) memetakan kunci tab ke petunjuk hover. Terpisah dari
// larik tab karena elemen ketiga larik Settings sudah dipakai untuk gerbang
// operator.
function TabStrip({ current, onGo, tabs, hints }) {
  return (
    <div
      className="row mb4"
      role="tablist"
      style={{
        gap: 4, overflowX: "auto", paddingBottom: 2,
        borderBottom: "1px solid var(--border)", flexWrap: "nowrap",
      }}
    >
      {tabs.map(([key, label]) => {
        const active = key === current;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={active}
            data-tip={hints?.[key]}
            onClick={() => onGo(key)}
            style={{
              flex: "0 0 auto", whiteSpace: "nowrap", cursor: "pointer",
              padding: "9px 14px", fontSize: 14, fontWeight: active ? 700 : 500,
              color: active ? "var(--brand-strong)" : "var(--ink-2)",
              background: active ? "var(--brand-soft)" : "transparent",
              border: "none",
              // Garis bawah tebal, bukan kotak folder: mana yang aktif harus
              // terbaca dalam sekali lihat, termasuk saat baris tabnya digeser
              // ke samping di layar sempit.
              borderBottom: "2px solid " + (active ? "var(--brand)" : "transparent"),
              borderRadius: "8px 8px 0 0",
              marginBottom: -1,
            }}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

// ---------- Mulai dari sini ----------
//
// Urutan menu di sidebar mengikuti alur kerja, tapi orang baru tidak tahu itu,
// dan beberapa langkah yang terlewat baru berbunyi jauh kemudian: influencer
// tanpa suara ditolak di langkah audio Video UGC — setelah gambar kuncinya
// dibayar — dan tanpa foto Identity Kit wajahnya berganti tiap generate.
//
// Setiap langkah dihitung dari data workspace, bukan dicentang manual, jadi
// daftar ini tidak bisa berbohong dan menghilang sendiri begitu semuanya
// beres. Langkah yang statusnya tidak bisa diketahui (null) disembunyikan.
//
// Langkah "Hubungkan akun Instagram/TikTok" dihapus (16 Nov 2026, lihat
// KONEKSI_SOSIAL_AKTIF): koneksinya tidak ditawarkan, jadi langkah itu tidak
// akan pernah bisa dicentang dan kartu ini tidak akan pernah hilang. Lima
// langkah di bawah cukup sampai video pertama; mempostingnya dilakukan sendiri
// dari galeri.
function StartHere({ d }) {
  const s = d.start;
  const pertama = d.inf[0];
  // `kling_voice_id` tidak dihitung: suara itu hanya dikenal video Kling di
  // Storyboard, dan Video UGC tetap menolak influencer yang cuma punya itu.
  const adaSuara = d.inf.some((i) => Object.entries(i.voice || {})
    .some(([k, v]) => k !== "kling_voice_id" && String(v || "").trim()));
  const langkah = [
    {
      ok: d.inf.length > 0, href: "/influencers", judul: "Buat influencer pertama",
      tip: "Karakter AI-mu. Bisa dibantu AI dari beberapa pertanyaan pendek atau dari foto.",
    },
    {
      ok: s.refs > 0, href: pertama ? `/influencers/${pertama.id}` : "/influencers", judul: "Tambah foto wajah",
      tip: "Foto acuan wajah. Tanpa ini, wajah influencer berganti di setiap gambar dan video.",
    },
    {
      ok: adaSuara, href: pertama ? `/influencers/${pertama.id}` : "/influencers", judul: "Siapkan suara influencer",
      tip: "Tanpa suara, Video UGC ditolak di langkah audio. Klon suara dari rekaman di halaman detail influencer.",
    },
    {
      // Hanya influencer pertama yang dicek, sama dengan langkah foto dan
      // suara di atas: daftar ini untuk orang yang baru punya satu tokoh.
      ok: !!pertama && s.blueprints.includes(pertama.id), href: "/arah", judul: "Jawab 12 pertanyaan Arah Konten",
      tip: "Siapa kamu, untuk siapa, dan apa yang dijual — disusun jadi blueprint yang membuat ide dan naskah tidak generik. ± 8 menit.",
    },
    {
      ok: s.products > 0, href: "/products", judul: "Simpan foto produk (kalau mau endorse)",
      tip: "Hanya perlu untuk video yang membicarakan produk. Pakai foto produk asli, bukan hasil AI.",
    },
    {
      // Ke wizard Buat Video, bukan /ugc: /ugc adalah alat untuk yang sudah
      // terbiasa (tiga tombol berbayar terpisah), dan checklist ini dibaca
      // orang yang belum pernah membuat video sama sekali.
      ok: s.done > 0, href: "/buat-video", judul: "Buat video pertama",
      tip: "Jawab beberapa pertanyaan, lihat harganya dalam rupiah, lalu videonya dibuat. Memakai saldo.",
    },
  ];
  const selesai = langkah.filter((l) => l.ok).length;
  if (selesai === langkah.length) return null;
  return (
    <div className="card p4 mb4" style={{ borderColor: "var(--brand-line)" }}>
      <div className="row mb2" style={{ justifyContent: "space-between" }}>
        <div className="bold">Mulai dari sini</div>
        <span className="tiny muted">{selesai} dari {langkah.length} selesai</span>
      </div>
      {/* Jalan pendek untuk tiga langkah pertama. Uji persona Okt 2026: orang
          berhenti di langkah ke-2 ("Identity Kit"); halaman Profil saya meminta
          foto, suara, dan bahasa tanpa istilah itu. Daftar di bawah tetap ada
          untuk yang mau mengatur sendiri. */}
      {selesai < 3 && (
        <a href="#/profil" className="row small mb2" data-tip="Foto, suara, dan bahasa dalam satu halaman — tiga langkah pertama di bawah terisi otomatis."
          style={{ gap: 8, border: "1px solid var(--brand-line)", borderRadius: 10, padding: "10px 12px", background: "var(--brand-soft)", color: "var(--brand-strong)", fontWeight: 700 }}>
          ⚡ Cara cepat: isi Profil saya (foto, suara, bahasa) →
        </a>
      )}
      <a href="#/mulai" className="tiny mb2" style={{ display: "inline-block", color: "var(--brand-strong)", fontWeight: 600 }}
        data-tip="Satu halaman infografis: empat langkah, kapan uang keluar, apa yang perlu disiapkan. Bisa dicetak.">❓ Baru pertama kali? Lihat Cara mulai (1 halaman)</a>
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(220px,1fr))", gap: 8 }}>
        {langkah.map((l, i) => (
          <a key={l.judul} href={`#${l.href}`} data-tip={l.tip} className="row small"
            style={{
              gap: 8, border: "1px solid var(--border)", borderRadius: 10, padding: "8px 10px",
              background: l.ok ? "var(--ok-soft)" : "#fff", color: l.ok ? "var(--ok)" : "var(--text)",
            }}>
            <span className="bold">{l.ok ? "✓" : `${i + 1}.`}</span>
            <span style={{ textDecoration: l.ok ? "line-through" : "none" }}>{l.judul}</span>
          </a>
        ))}
      </div>
    </div>
  );
}

// ---------- Dashboard ----------
export function Dashboard({ ws, tick }) {
  const [d, reload, error] = useQuery(async () => {
    const [inf, jobs, items, assets, tasks, refs, products, done, blueprints] = await Promise.all([
      supa.from("influencers").select("id,name,status,avatar_url,voice").order("created_at").limit(25),
      supa.from("production_jobs").select("*").order("created_at", { ascending: false }).limit(5),
      supa.from("content_items").select("id,title,status").order("created_at", { ascending: false }).limit(5),
      supa.from("assets").select("id,kind,url,name").order("created_at", { ascending: false }).limit(4),
      supa.from("tasks").select("id,title,status").neq("status", "done").limit(5),
      // Tiga hitungan di bawah ini cuma untuk daftar "Mulai dari sini".
      supa.from("character_assets").select("id", { count: "exact", head: true }).eq("kind", "reference"),
      supa.from("products").select("id", { count: "exact", head: true }),
      // Hanya video: gambar kunci UGC atau character sheet juga "berhasil",
      // tapi langkahnya berbunyi "buat video pertama".
      supa.from("production_jobs").select("id", { count: "exact", head: true })
        .eq("status", "succeeded").in("task", ["video", "lipsync"]),
      // Influencer mana yang sudah punya blueprint Arah Konten. Kalau tabelnya
      // belum ada (migrasi 0060 belum dijalankan), error-nya diabaikan dan
      // langkahnya sekadar belum tercentang — Beranda tidak ikut gagal.
      supa.from("brand_blueprints").select("influencer_id").not("blueprint", "is", null),
    ]);
    return {
      inf: unwrap(inf), jobs: unwrap(jobs), items: unwrap(items), assets: unwrap(assets), tasks: unwrap(tasks),
      start: {
        refs: refs.count || 0, products: products.count || 0, done: done.count || 0,
        blueprints: (blueprints.data || []).map((b) => b.influencer_id),
      },
    };
  }, [ws.id, tick]);
  if (!d) return error ? <div className="msg-err">Gagal memuat dashboard: {error}</div> : <div className="muted">Memuat…</div>;

  const Card = ({ title, sub, href, children }) => (
    <div className="card p4" style={{ display: "flex", flexDirection: "column" }}>
      <a href={`#${href}`} className="mb3"><div className="bold">{title}</div><div className="tiny muted">{sub}</div></a>
      <div style={{ flex: 1 }}>{children}</div>
    </div>
  );

  return (
    <div>
      <div className="mb6">
        <div className="small muted">✨ AI Workspace</div>
        <h1 style={{ fontSize: 30, fontWeight: 800 }} className="gradient-title">Ruang Kerja</h1>
        <p className="muted small mt1">Semua yang tim AI influencer kamu butuhkan — karakter, produksi, planning, dan biaya dalam satu tempat.</p>
      </div>
      <StartHere d={d} />
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(300px,1fr))" }}>
        <Card title="Influencers" sub={`${d.inf.length} dari 25 slot`} href="/influencers">
          {d.inf.length ? (
            <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
              {d.inf.slice(0, 8).map((i) => (
                <a key={i.id} href={`#/influencers/${i.id}`} className="row" style={{ gap: 6, border: "1px solid var(--border)", borderRadius: 999, padding: "3px 10px 3px 4px" }}>
                  <span className="avatar" style={{ width: 24, height: 24, fontSize: 11 }}><AvatarIsi url={i.avatar_url} nama={i.name} /></span>
                  <span className="tiny bold">{i.name}</span>
                </a>
              ))}
            </div>
          ) : <Empty text="Belum ada influencer." cta="Buat sekarang" href="/influencers" />}
        </Card>
        <Card title="Tasks" sub="Pekerjaan tim yang belum selesai" href="/tasks">
          {d.tasks.length ? d.tasks.map((t) => (
            <div key={t.id} className="row mb2" style={{ justifyContent: "space-between", border: "1px solid var(--border)", borderRadius: 10, padding: "6px 10px" }}>
              <span className="small" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.title}</span>
              <Badge tone={statusTone(t.status)}>{STATUS_LABELS[t.status]}</Badge>
            </div>
          )) : <Empty text="Belum ada task." cta="Tambah" href="/tasks" />}
        </Card>
        <Card title="Produksi Terbaru" sub="Job generate terakhir dan biayanya" href="/studio?tab=riwayat">
          {d.jobs.length ? d.jobs.map((j) => (
            <div key={j.id} className="row mb2" style={{ justifyContent: "space-between", border: "1px solid var(--border)", borderRadius: 10, padding: "6px 10px" }}>
              <span className="small">{j.status === "failed" ? "✕ " : j.status === "succeeded" ? "✓ " : "● "}{TYPE_LABELS[j.task]}</span>
              <span className="tiny muted">{biayaJobLabel(j)}</span>
            </div>
          )) : <Empty text="Belum ada hasil generate." cta="Buka Studio" href="/studio" />}
        </Card>
        <Card title="Content Planner" sub="Pipeline konten" href="/planner">
          {d.items.length ? d.items.map((c) => (
            <div key={c.id} className="row mb2" style={{ justifyContent: "space-between", border: "1px solid var(--border)", borderRadius: 10, padding: "6px 10px" }}>
              <span className="small" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.title}</span>
              <Badge tone="violet">{STATUS_LABELS[c.status]}</Badge>
            </div>
          )) : <Empty text="Belum ada rencana konten." cta="Buat" href="/planner" />}
        </Card>
        <Card title="Drive" sub="Hasil produksi" href="/drive">
          {d.assets.length ? (
            <div className="grid" style={{ gridTemplateColumns: "repeat(4,1fr)", gap: 8 }}>
              {d.assets.map((a) => (
                <div key={a.id} style={{ position: "relative" }}>
                  {/* Thumbnail jadi tautan: sebelumnya gambar di kartu ini tidak
                      bisa diapa-apakan sama sekali — terlihat seperti tombol
                      tapi tidak menanggapi klik. */}
                  <a href={a.url || "#"} target="_blank" rel="noreferrer"
                    className="thumb" style={{ aspectRatio: "1", display: "block" }}
                    title={a.name || "Buka media"}>
                    {a.kind === "image" && a.url ? <img src={a.url} alt="" /> : a.kind === "video" ? "🎬" : a.kind === "audio" ? "🎧" : "📄"}
                  </a>
                  <DeleteMedia kind="asset" id={a.id} compact onDeleted={reload} />
                </div>
              ))}
            </div>
          ) : <Empty text="Belum ada aset." cta="Buka Drive" href="/drive" />}
        </Card>
        {/* Satu-satunya pintu masuk ke Claude (MCP) di luar Settings. Tanpa
            ini fiturnya hanya ditemukan orang yang kebetulan membuka tab
            Koneksi. */}
        <Card title="🤖 Kelola lewat Claude" sub="Opsional — lewat percakapan" href="/settings?tab=koneksi">
          <p className="small muted mb2">
            Hubungkan workspace ini ke Claude, lalu minta dalam bahasa biasa: “buat 5 ide konten minggu depan”,
            “tulis script untuk konten Jumat”, “laporan 30 hari terakhir”.
          </p>
          <a href="#/settings?tab=koneksi" className="btn btn2" style={{ fontSize: 12 }}>Cara menghubungkan →</a>
        </Card>
      </div>
    </div>
  );
}

const Empty = ({ text, cta, href }) => (
  <div className="small muted">{text} <a href={`#${href}`} style={{ color: "var(--blue-strong)", fontWeight: 600 }}>{cta} →</a></div>
);

// ---------- Influencers ----------
// Starter niche ideas for the "create influencer" form, based on a quick
// market scan of what's working for Indonesian micro-influencers (skincare/
// beauty, food/culinary, and fitness/wellness are all well-established;
// personal finance is included too but flagged, since OJK actively scrutinizes
// financial-content creators and the compliance implications for an
// AI-generated persona in that niche haven't been separately verified).
// This is a starting point, not an exhaustive or final list — the niche
// field stays fully free-text either way.
const NICHE_IDEAS = [
  {
    id: "skincare",
    label: "Skincare & Beauty",
    niche: "Skincare & beauty",
    bioHint: "Reviewer skincare & beauty yang jujur dan approachable, suka membagikan rutinitas dan tips sesuai jenis kulit. Tidak memberi klaim medis — fokus ke cara pakai, tekstur, dan preferensi, bukan hasil yang dijanjikan.",
  },
  {
    id: "kuliner",
    label: "Kuliner / Food Hunter",
    niche: "Kuliner & review makanan",
    bioHint: "Pemburu warung, kafe, dan jajanan kaki lima di kota. Review jujur dan santai — cocok untuk konten video pendek yang sering dan variatif.",
  },
  {
    id: "fitness",
    label: "Fitness & Wellness",
    niche: "Fitness & wellness harian",
    bioHint: "Berbagi rutinitas olahraga dan gaya hidup sehat sehari-hari. Tidak memberi klaim medis/kesehatan spesifik — fokus ke contoh gerakan, rutinitas, dan motivasi.",
  },
  {
    id: "finance",
    label: "Keuangan Pribadi",
    niche: "Keuangan pribadi & budgeting",
    bioHint: "Tips menabung dan mengatur keuangan untuk anak muda. Edukasi umum, bukan saran investasi — tidak merekomendasikan produk investasi atau menjanjikan hasil.",
    warning: "Perlu riset regulasi OJK dulu sebelum publikasi live",
  },
  {
    id: "fashion",
    label: "Fashion & OOTD",
    niche: "Fashion & styling (thrift/local brand)",
    bioHint: "Inspirasi outfit sehari-hari, mix-and-match thrift & brand lokal, styling tips dengan budget terjangkau.",
  },
  {
    id: "comedy",
    label: "Komedi & Skit Sehari-hari",
    niche: "Komedi & skit relatable",
    bioHint: "Skit lucu tentang situasi sehari-hari yang relatable (kerja, keluarga, pertemanan). Fokus ke humor situasional dan caption yang kena.",
    warning: "Niche performa terbaik di Indonesia, tapi timing komedi lebih sulit dieksekusi AI secara konsisten — mulai dari humor situasional yang sederhana",
  },
  {
    id: "tech",
    label: "Tech & Gadget Review",
    niche: "Tech & gadget review",
    bioHint: "Review gadget, HP, dan aplikasi dengan bahasa yang mudah dipahami, bukan cuma buat yang paham teknis. Konten terstruktur: unboxing, perbandingan, dan tips.",
    warning: "Niche kuat secara global, tapi belum saya verifikasi data spesifik untuk pasar Indonesia",
  },
  {
    id: "travel",
    label: "Travel & Staycation Lokal",
    niche: "Travel & staycation domestik",
    bioHint: "Rekomendasi staycation, hidden gem lokal, dan tips liburan hemat di dalam negeri. Konten visual yang variatif, dari kamar hotel sampai jajanan setempat.",
    warning: "Niche kuat secara global, tapi belum saya verifikasi data spesifik untuk pasar Indonesia",
  },
];

// Wizard "Bantu buat dengan AI": beberapa pertanyaan sederhana → persona + identity prompt.
// identity_prompt sengaja bahasa Inggris & hanya ciri fisik tetap (lihat catatan di edge function).
const PERSONA_QS = [
  { key: "gender_age", label: "Jenis kelamin & perkiraan usia", ph: "mis. perempuan, awal 20-an" },
  { key: "look", label: "Penampilan / latar etnis", ph: "mis. Indonesia, rambut hitam panjang, kulit sawo matang" },
  { key: "niche", label: "Niche / topik konten", ph: "mis. skincare & beauty" },
  { key: "vibe", label: "Kepribadian & gaya bicara", ph: "mis. ceria, blak-blakan, suka bercanda tapi tetap informatif" },
  { key: "audience", label: "Target audiens (opsional)", ph: "mis. cewek 18-25 di kota besar" },
];

// Perkecil foto di browser sebelum dikirim: provider vision hanya menerima
// base64 (bukan URL), jadi ukuran payload harus ditekan di sisi klien.
export function downscaleToDataUri(file, maxSide = 768, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("File bukan gambar yang valid.")); };
    img.src = url;
  });
}

function PersonaWizard({ onApply, onClose, initialAnswers, refine, notice }) {
  const [ans, setAns] = useState({ language: "id", basis: "flexible", ...(initialAnswers || {}) });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [out, setOut] = useState(null);
  const [photos, setPhotos] = useState([]);

  async function addPhotos(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setErr(null);
    try {
      const shrunk = await Promise.all(files.slice(0, 4).map((f) => downscaleToDataUri(f)));
      setPhotos((prev) => [...prev, ...shrunk].slice(0, 4));
    } catch (e2) { setErr(e2.message); }
  }

  async function generate() {
    setBusy(true); setErr(null);
    try {
      const r = await callGenerate({ action: "write", kind: "persona", answers: ans, photos });
      setOut({ ...r.persona, _photoUrls: r.photo_urls || [], _photosFailed: r.photos_failed || [] });
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }

  return (
    <div onClick={onClose}
      style={{ position: "fixed", inset: 0, background: "rgba(9,9,11,.45)", display: "flex",
        alignItems: "center", justifyContent: "center", padding: 20, zIndex: 50 }}>
      <div className="card p6" onClick={(e) => e.stopPropagation()}
        style={{ width: "100%", maxWidth: 640, maxHeight: "88vh", overflowY: "auto" }}>
        <div className="row mb1" style={{ justifyContent: "space-between" }}>
          <div className="bold">{refine ? "✨ Perbaiki deskripsi dengan AI" : "✨ Bantu buat influencer dengan AI"}</div>
          <button type="button" onClick={onClose}
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--muted)", fontSize: 18 }}>×</button>
        </div>
        <p className="tiny muted mb3">
          {refine
            ? "Deskripsi yang sekarang dipakai sebagai acuan — AI akan merapikannya, bukan mengganti karakternya. Lengkapi yang masih kosong agar hasilnya lebih tepat."
            : "Jawab seadanya — yang kosong akan diisi AI. Hasilnya bisa kamu edit sebelum dipakai."}
        </p>

        {notice && (
          <div className="msg-warn mb3">{notice}</div>
        )}

        {!out && (
          <>
            <div className="card p4 mb3" style={{ background: "var(--subtle)" }}>
              <div className="row mb1" style={{ justifyContent: "space-between" }}>
                <span className="label" style={{ margin: 0 }}>Foto referensi (opsional, maks. 4)</span>
                <label className="tiny" style={{ color: "var(--brand)", fontWeight: 700, cursor: "pointer" }}>
                  + Pilih foto
                  <input type="file" accept="image/*" multiple onChange={addPhotos} style={{ display: "none" }} />
                </label>
              </div>
              <p className="tiny muted mb2">
                Kalau kamu upload foto, AI membaca ciri wajah dari foto itu — hasilnya jauh lebih akurat
                daripada menebak dari teks. Foto diperkecil dulu di browser, lalu disimpan sebagai Identity Kit.
                Upload hanya foto yang kamu berhak pakai.
              </p>
              {photos.length > 0 && (
                <div className="grid" style={{ gridTemplateColumns: "repeat(4,1fr)", gap: 8 }}>
                  {photos.map((p, i) => (
                    <div key={i} style={{ position: "relative" }}>
                      <div className="thumb" style={{ aspectRatio: "1" }}><img src={p} alt="" /></div>
                      <button type="button" title="Hapus"
                        onClick={() => setPhotos(photos.filter((_, k) => k !== i))}
                        style={{ position: "absolute", top: -6, right: -6, width: 20, height: 20, borderRadius: 99,
                          border: "none", background: "var(--text)", color: "#fff", cursor: "pointer", fontSize: 12, lineHeight: "20px", padding: 0 }}>×</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {PERSONA_QS.map((q) => (
              <div key={q.key} className="mb3">
                <label className="label">{q.label}</label>
                <input className="input" placeholder={q.ph} value={ans[q.key] || ""}
                  onChange={(e) => setAns({ ...ans, [q.key]: e.target.value })} />
              </div>
            ))}
            <div className="grid mb3" style={{ gridTemplateColumns: "1fr 1fr" }}>
              <div>
                <label className="label">Bahasa konten</label>
                <select className="input" value={ans.language} onChange={(e) => setAns({ ...ans, language: e.target.value })}>
                  <option value="id">Indonesia</option><option value="en">English</option><option value="mix">Campuran</option>
                </select>
              </div>
              <div>
                <label className="label">Basis karakter</label>
                <select className="input" value={ans.basis} onChange={(e) => setAns({ ...ans, basis: e.target.value })}>
                  <option value="flexible">Fleksibel</option>
                  <option value="fictional">Fiktif sepenuhnya</option>
                  <option value="real">Ikuti deskripsi saya</option>
                </select>
              </div>
            </div>
            {err && <div className="msg-err mb3">{err}</div>}
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="btn" disabled={busy} onClick={generate} data-tip={TIP_PENULIS_AI}>
                {busy ? (photos.length ? "Membaca foto…" : "Menulis…")
                  : photos.length ? `Buat dari ${photos.length} foto` : refine ? "Perbaiki deskripsi" : "Buatkan deskripsi"}
              </button>
              <button type="button" className="btn btn2" onClick={onClose}>Batal</button>
            </div>
            <p className="tiny muted mt2">Butuh API key penulis AI (Qwen/Kimi) di Settings → Penulis AI.</p>
          </>
        )}

        {out && (
          <>
            {out._photosFailed?.length > 0 && (
              <div className="msg-warn mb3">
                <b>{out._photosFailed.length} dari {out._photosFailed.length + out._photoUrls.length} foto gagal disimpan.</b>{" "}
                Deskripsi di bawah tetap dibuat dari semua foto yang kamu unggah, tapi Identity Kit
                hanya akan berisi {out._photoUrls.length} foto — dan itulah yang nanti dikirim sebagai
                acuan wajah saat generate gambar.
                <ul style={{ margin: "6px 0 0 18px", padding: 0 }}>
                  {out._photosFailed.map((f) => (
                    <li key={f.index}>Foto ke-{f.index}: {f.reason}</li>
                  ))}
                </ul>
                <div className="mt1">Unggah ulang foto itu lewat Identity Kit setelah influencer tersimpan.</div>
              </div>
            )}
            {(out.names?.length > 0 || out.handles?.length > 0) && (
              <div className="card p4 mb3" style={{ background: "var(--subtle)" }}>
                {out.names?.length > 0 && <div className="small mb1"><b>Usulan nama:</b> {out.names.join(" · ")}</div>}
                {out.handles?.length > 0 && <div className="small"><b>Usulan handle:</b> {out.handles.join(" · ")}</div>}
              </div>
            )}
            <label className="label">Niche</label>
            <input className="input mb3" value={out.niche} onChange={(e) => setOut({ ...out, niche: e.target.value })} />
            <label className="label">Bio / persona (Indonesia)</label>
            <textarea className="input mb3" rows={4} value={out.bio} onChange={(e) => setOut({ ...out, bio: e.target.value })} />
            <label className="label">Identity prompt (Inggris — kunci konsistensi wajah)<Info tip="Ciri fisik tetap saja, dalam bahasa Inggris. Latar, pose, dan pakaian ditulis di prompt tiap gambar — kalau dikunci di sini, ikut muncul di semua gambar." /></label>
            <textarea className="input mb1" rows={5} value={out.identity_prompt}
              onChange={(e) => setOut({ ...out, identity_prompt: e.target.value })} />
            <p className="tiny muted mb3">
              Sengaja bahasa Inggris (model gambar jauh lebih akurat) dan hanya ciri fisik tetap — tanpa latar,
              pose, atau baju. Latar tempat ditulis di prompt tiap gambar, bukan di sini.
            </p>
            {out.style_notes && (
              <div className="card p4 mb3" style={{ background: "var(--subtle)" }}>
                <div className="label" style={{ margin: 0 }}>Saran gaya visual (untuk prompt per-gambar)</div>
                <div className="small mt1">{out.style_notes}</div>
              </div>
            )}
            {err && <div className="msg-err mb3">{err}</div>}
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="btn" onClick={() => onApply(out)}>Pakai di formulir</button>
              <button type="button" className="btn btn2" onClick={() => setOut(null)}>← Ubah jawaban</button>
              <button type="button" className="btn btn2" onClick={onClose}>Tutup</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// Look-alike photo: 1 foto acuan → fragment prompt. User memilih APA yang ditiru.
// Wajah masuk ke identity prompt (dipakai ulang di semua gambar); ambience masuk
// ke catatan gaya visual — sengaja dipisah supaya suasana satu foto tidak ikut
// terkunci ke karakternya selamanya.
function LookAlikePanel({ onFace, onAmbience }) {
  const [aspect, setAspect] = useState("face");
  const [file, setFile] = useState(null);      // { dataUri }
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [out, setOut] = useState(null);        // { identity_prompt, style_notes, summary, _url }

  async function pick(e) {
    const f = (e.target.files || [])[0];
    e.target.value = "";
    if (!f) return;
    setErr(null); setOut(null);
    try { setFile({ dataUri: await downscaleToDataUri(f) }); }
    catch (e2) { setErr(e2.message); }
  }

  async function analyse() {
    if (!file) return;
    setBusy(true); setErr(null); setOut(null);
    try {
      const r = await callGenerate({ action: "write", kind: "lookalike", aspect, photos: [file.dataUri] });
      const failed = r.photos_failed || [];
      setOut({ ...r.lookalike, _url: (r.photo_urls || [])[0] || null, _failReason: failed[0]?.reason || null });
    } catch (e2) { setErr(e2.message); }
    setBusy(false);
  }

  const text = out ? (aspect === "face" ? out.identity_prompt : out.style_notes) : "";
  return (
    <div className="card p4 mb3" style={{ background: "var(--subtle)" }}>
      <div className="bold small mb1">📸 Look-alike photo (opsional)</div>
      <p className="tiny muted mb3">
        Unggah 1 foto acuan, lalu pilih apa yang ditiru: karakter wajahnya, atau ambience-nya
        (cahaya, warna, mood). Gunakan foto yang kamu punya haknya.
      </p>
      <div className="row mb3" style={{ gap: 16, flexWrap: "wrap" }}>
        <label className="row small" style={{ gap: 6, cursor: "pointer" }}>
          <input type="radio" name="lookalike_aspect" checked={aspect === "face"}
            onChange={() => { setAspect("face"); setOut(null); }} />
          Tiru karakter wajah
        </label>
        <label className="row small" style={{ gap: 6, cursor: "pointer" }}>
          <input type="radio" name="lookalike_aspect" checked={aspect === "ambience"}
            onChange={() => { setAspect("ambience"); setOut(null); }} />
          Tiru ambience / suasana
        </label>
      </div>
      <div className="row mb2" style={{ alignItems: "flex-start", gap: 12 }}>
        {file && <div className="thumb" style={{ width: 72, aspectRatio: "1", flexShrink: 0 }}><img src={file.dataUri} alt="" /></div>}
        <div style={{ flex: 1 }}>
          <input type="file" accept="image/*" className="input mb2" onChange={pick} />
          <button type="button" className="btn" style={{ fontSize: 12, padding: "6px 12px" }}
            disabled={!file || busy} onClick={analyse}>
            {busy ? "Menganalisis…" : "Analisis foto"}
          </button>
        </div>
      </div>
      {err && <div className="msg-err mb2">{err}</div>}
      {out && (
        <div className="mt2">
          {out._failReason && (
            <div className="msg-warn mb2">
              <b>Foto acuannya gagal disimpan</b> — {out._failReason}{" "}
              Hasil bacaan di bawah tetap bisa dipakai, tapi fotonya sendiri tidak ikut
              masuk Identity Kit, jadi tidak akan jadi acuan wajah saat generate gambar.
            </div>
          )}
          {out.summary && <p className="tiny muted mb2">{out.summary}</p>}
          <div className="card p4 mb2" style={{ background: "#fff" }}>
            <div className="label" style={{ margin: 0 }}>
              {aspect === "face" ? "Identity prompt dari foto" : "Catatan gaya visual (ambience)"}
            </div>
            <div className="small mt1" style={{ whiteSpace: "pre-wrap" }}>{text || "— kosong —"}</div>
          </div>
          <button type="button" className="btn" style={{ fontSize: 12, padding: "6px 12px" }}
            disabled={!text}
            onClick={() => {
              if (aspect === "face") onFace(text, out._url);
              else onAmbience(text);
              setOut(null);
            }}>
            {aspect === "face" ? "Pakai sebagai identity prompt" : "Pakai sebagai catatan gaya"}
          </button>
          {aspect === "face" && <span className="tiny muted" style={{ marginLeft: 8 }}>Foto ikut dilampirkan ke Identity Kit.</span>}
        </div>
      )}
    </div>
  );
}

export function Influencers({ ws, refresh, tick, mode }) {
  const [list, reload, listError] = useQuery(async () =>
    unwrap(await supa.from("influencers").select("*").order("created_at")), [ws.id, tick]);
  // Katalog model dibutuhkan karena pembuatan influencer berlanjut ke langkah
  // character sheet di halaman ini juga — bukan cuma di Production Studio.
  const [models] = useQuery(async () =>
    unwrap(await supa.from("provider_models_ranked").select("*").eq("active", true).order("task")), [ws.id, tick]);
  // Siapa yang sudah punya character sheet. Ditandai lewat nama asetnya, bukan
  // kolom tersendiri: sheet dibuat sebagai job biasa, jadi tidak ada status yang
  // bisa ikut basi kalau asetnya dihapus.
  const [sheetRows, reloadSheets] = useQuery(async () =>
    unwrap(await supa.from("assets").select("influencer_id").like("name", `${SHEET_LABEL_PREFIX}%`)), [ws.id, tick]);
  const punyaSheet = new Set((sheetRows || []).map((r) => r.influencer_id).filter(Boolean));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [niche, setNiche] = useState("");
  const [bioHint, setBioHint] = useState("");
  const [selectedIdea, setSelectedIdea] = useState(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [identityHint, setIdentityHint] = useState("");
  // Catatan gaya visual (ambience) — disimpan di persona.style_notes, bukan di
  // identity prompt, supaya tidak ikut disuntikkan ke setiap generate gambar.
  const [styleNotes, setStyleNotes] = useState("");
  // Form dibiarkan tertutup saat sudah ada influencer, supaya daftar tidak
  // tenggelam di bawah form panjang — tombol di header yang membukanya.
  const [formOpen, setFormOpen] = useState(false);

  // URL foto dari wizard disimpan dulu — influencer-nya belum ada, jadi baru
  // dilampirkan sebagai Identity Kit setelah insert berhasil.
  const [pendingRefs, setPendingRefs] = useState([]);
  // Influencer yang baru saja dibuat, untuk langkah character sheet. Disimpan
  // utuh dari isian form (bukan menunggu hasil reload) supaya panelnya langsung
  // punya identity_prompt & style_notes tanpa satu putaran render kosong.
  const [baruDibuat, setBaruDibuat] = useState(null);

  function applyPersona(p) {
    setNiche(p.niche || "");
    setBioHint(p.bio || "");
    setIdentityHint(p.identity_prompt || "");
    if (p.style_notes) setStyleNotes(p.style_notes);
    setPendingRefs(p._photoUrls || []);
    setSelectedIdea(null);
    setWizardOpen(false);
  }

  function pickIdea(idea) {
    setSelectedIdea(idea.id);
    setNiche(idea.niche);
    setBioHint(idea.bioHint);
  }

  async function create(e) {
    e.preventDefault();
    setBusy(true); setErr(null);
    const f = new FormData(e.target);
    const { data: inserted, error } = await supa.from("influencers").insert({
      workspace_id: ws.id,
      name: f.get("name"), handle: f.get("handle"), niche: f.get("niche"),
      language: f.get("language"),
      platforms: String(f.get("platforms") || "tiktok").split(",").map((s) => s.trim()).filter(Boolean),
      persona: { bio: f.get("bio"), style_notes: f.get("style_notes") || "" },
      identity_prompt: f.get("identity_prompt"),
    }).select("id").single();
    if (error) { setBusy(false); setErr(error.message); return; }
    if (pendingRefs.length && inserted?.id) {
      try { await callGenerate({ action: "attach_refs", influencer_id: inserted.id, urls: pendingRefs }); }
      catch (e2) { setErr(`Influencer dibuat, tapi foto referensi gagal dilampirkan: ${e2.message}`); }
    }
    // Pembuatan influencer belum selesai di sini: tanpa character sheet, setiap
    // produksi berikutnya berangkat dari nol dan wajahnya gampang bergeser.
    // Jadi langkah keduanya langsung dimunculkan, terisi untuk influencer ini.
    setBaruDibuat({
      id: inserted.id,
      name: String(f.get("name") || ""),
      identity_prompt: String(f.get("identity_prompt") || ""),
      persona: { bio: String(f.get("bio") || ""), style_notes: String(f.get("style_notes") || "") },
    });
    setBusy(false);
    e.target.reset(); setNiche(""); setBioHint(""); setIdentityHint(""); setStyleNotes(""); setPendingRefs([]); setSelectedIdea(null);
    setFormOpen(false); reload(); refresh();
  }

  if (!list) return listError ? <div className="msg-err">Gagal memuat influencers: {listError}</div> : <div className="muted">Memuat…</div>;
  return (
    <div>
      <div className="row mb4" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800 }}>Influencers</h1>
          <p className="muted small mt1">{list.length} dari 25 slot terpakai. Setiap influencer punya identity kit untuk konsistensi karakter.</p>
        </div>
        {list.length < 25 && (
          <button type="button" className="btn" style={{ flexShrink: 0 }}
            onClick={() => { setFormOpen(true); setTimeout(() => document.getElementById("form-influencer-baru")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); }}>
            + Buat Influencer Baru
          </button>
        )}
      </div>
      {baruDibuat && (
        <div className="card p6 mb6" style={{ border: "2px solid var(--brand-line)", background: "var(--brand-soft)" }}>
          <div className="row mb1" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div className="bold">Langkah 2 — character sheet untuk {baruDibuat.name}</div>
            <button type="button" className="btn btn2" style={{ fontSize: 12, padding: "6px 12px", flexShrink: 0 }}
              onClick={() => { setBaruDibuat(null); reloadSheets(); }}>
              Lewati dulu
            </button>
          </div>
          <p className="tiny muted mb3">
            {baruDibuat.name} sudah tersimpan, tapi belum punya foto acuan. Character sheet adalah
            beberapa foto wajah dari sudut & ekspresi berbeda yang jadi patokan di semua produksi
            berikutnya — tanpa itu tiap generate berangkat dari nol dan wajahnya gampang bergeser.
            Kalau dilewati, influencer ini akan ditandai di daftar dan bisa dibuatkan kapan saja.
          </p>
          {models ? (
            <CharacterSheetPanel
              models={models}
              influencers={[baruDibuat]}
              lockInfluencerId={baruDibuat.id}
              mode={mode}
              refresh={() => { reloadSheets(); refresh(); }}
            />
          ) : (
            <div className="muted small">Memuat katalog model…</div>
          )}
        </div>
      )}
      <div className="grid mb6" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(280px,1fr))" }}>
        {list.map((i) => (
          <a key={i.id} href={`#/influencers/${i.id}`} className="card p4">
            <div className="row">
              <span className="avatar" style={{ width: 44, height: 44, fontSize: 18 }}><AvatarIsi url={i.avatar_url} nama={i.name} /></span>
              <div style={{ flex: 1 }}>
                <div className="bold">{i.name}</div>
                <div className="tiny muted">{i.handle || "@?"} · {i.niche || "niche?"}</div>
              </div>
              <Badge tone={statusTone(i.status)}>{STATUS_LABELS[i.status]}</Badge>
            </div>
            <div className="tiny muted mt2">{i.persona?.bio || "Belum ada persona."}</div>
            {/* Ditampilkan hanya kalau datanya sudah dimuat — daftar yang masih
                null tidak boleh terbaca sebagai "semua belum punya sheet". */}
            {sheetRows && !punyaSheet.has(i.id) && (
              <div className="tiny mt2" style={{ color: "var(--warn)" }}>⚠️ Character sheet belum dibuat</div>
            )}
          </a>
        ))}
      </div>
      {list.length < 25 && (formOpen || list.length === 0) && (
        <form id="form-influencer-baru" onSubmit={create} className="card p6" style={{ maxWidth: 620 }}>
          <div className="row mb3" style={{ justifyContent: "space-between" }}>
            <div className="bold">Buat influencer baru</div>
            <div className="row" style={{ gap: 6 }}>
              <button type="button" className="btn" style={{ fontSize: 12, padding: "6px 12px" }}
                onClick={() => setWizardOpen(true)}>✨ Bantu buat dengan AI{biayaNaskahLabel()}</button>
              {list.length > 0 && (
                <button type="button" className="btn btn2" style={{ fontSize: 12, padding: "6px 12px" }}
                  onClick={() => setFormOpen(false)}>Tutup</button>
              )}
            </div>
          </div>
          <label className="label">Ide niche (opsional, klik untuk isi otomatis)</label>
          <div className="grid mb3" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(200px,1fr))", gap: 8 }}>
            {NICHE_IDEAS.map((idea) => (
              <button type="button" key={idea.id} onClick={() => pickIdea(idea)}
                className="card p3" style={{
                  textAlign: "left", cursor: "pointer",
                  border: selectedIdea === idea.id ? "2px solid var(--brand)" : "1px solid var(--border)",
                }}>
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <span className="bold small">{idea.label}</span>
                  {selectedIdea === idea.id && <span className="tiny" style={{ color: "var(--brand)" }}>✓ Terpilih</span>}
                </div>
                {idea.warning && <div className="tiny mt1" style={{ color: "var(--warn)" }}>⚠️ {idea.warning}</div>}
              </button>
            ))}
          </div>
          <div className="grid mb3" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <div><label className="label">Nama *</label><input name="name" className="input" required placeholder="mis. Kirana" /></div>
            <div><label className="label">Handle</label><input name="handle" className="input" placeholder="@kirana.id" /></div>
            <div><label className="label">Niche</label><input name="niche" className="input" placeholder="skincare / kuliner / tech" value={niche} onChange={(e) => setNiche(e.target.value)} /></div>
            <div><label className="label">Bahasa</label>
              <select name="language" className="input"><option value="id">Indonesia</option><option value="en">English</option><option value="mix">Campuran</option></select>
            </div>
          </div>
          <label className="label">Platform (pisahkan koma)</label>
          <input name="platforms" className="input mb3" defaultValue="tiktok, instagram" />
          <label className="label">Bio / persona</label>
          <textarea name="bio" className="input mb3" rows={2} placeholder="Kepribadian, gaya bicara, backstory…" value={bioHint} onChange={(e) => setBioHint(e.target.value)} />
          <label className="label">Identity prompt (deskripsi fisik terkunci)<Info tip="Ciri fisik tetap saja, dalam bahasa Inggris. Latar, pose, dan pakaian ditulis di prompt tiap gambar — kalau dikunci di sini, ikut muncul di semua gambar." /></label>
          <textarea name="identity_prompt" className="input mb1" rows={3}
            value={identityHint} onChange={(e) => setIdentityHint(e.target.value)}
            placeholder="mis. Indonesian woman, 24yo, oval face, small mole under left eye, shoulder-length wavy black hair…" />
          <p className="tiny muted mb3">Fragment ini otomatis disuntikkan ke SEMUA generate untuk influencer ini — kunci konsistensi karakter.</p>
          <label className="label">Catatan gaya visual / ambience</label>
          <textarea name="style_notes" className="input mb1" rows={2}
            value={styleNotes} onChange={(e) => setStyleNotes(e.target.value)}
            placeholder="mis. warm golden hour light, soft film grain, muted earthy colors" />
          <p className="tiny muted mb3">Tidak disuntikkan otomatis — dipakai sebagai pilihan suasana saat generate & bikin character sheet.</p>
          <LookAlikePanel
            onFace={(txt, url) => { setIdentityHint(txt); if (url) setPendingRefs((r) => (r.includes(url) ? r : [...r, url])); }}
            onAmbience={(txt) => setStyleNotes(txt)}
          />
          {pendingRefs.length > 0 && (
            <div className="card p4 mb3" style={{ background: "var(--subtle)" }}>
              <div className="label" style={{ margin: 0 }}>{pendingRefs.length} foto referensi siap dilampirkan</div>
              <div className="grid mt2" style={{ gridTemplateColumns: "repeat(4,1fr)", gap: 8 }}>
                {pendingRefs.map((u) => <div key={u} className="thumb" style={{ aspectRatio: "1" }}><img src={u} alt="" /></div>)}
              </div>
              <div className="tiny muted mt2">Otomatis masuk Identity Kit setelah influencer dibuat.</div>
            </div>
          )}
          {err && <div className="msg-err mb2">{err}</div>}
          <button className="btn" disabled={busy}>Buat Influencer</button>
        </form>
      )}
      {wizardOpen && <PersonaWizard onApply={applyPersona} onClose={() => setWizardOpen(false)} />}
    </div>
  );
}

// ---------- Influencer Detail ----------
// Suara terkunci per influencer. Disimpan per model_key, bukan satu kolom,
// karena voice id itu milik provider: "Wise_Woman" adalah suara MiniMax dan
// tidak berarti apa-apa di ElevenLabs. Satu kolom akan tetap terisi saat model
// diganti, lalu dikirim ke provider yang tidak mengenalnya.
//
// Daftar di bawah SARAN dari dokumentasi provider, bukan hasil verifikasi app
// ini — kalau voice id-nya salah, yang memberi tahu adalah providernya saat
// generate pertama. Karena itu kolomnya tetap teks bebas: voice hasil cloning
// punya id sendiri yang tidak akan pernah ada di daftar mana pun.
//
// Suara Indonesian_* ditaruh paling atas karena hampir semua naskah di sini
// berbahasa Indonesia. Preset di bawahnya (Wise_Woman dst.) adalah penutur
// bahasa Inggris: diberi naskah Indonesia, intonasinya tetap Inggris dan
// hasilnya terdengar "AI banget". Daftar Indonesian_* dari halaman System
// Voice ID MiniMax (platform.minimax.io/docs/faq/system-voice-id); tiga di
// antaranya (CalmWoman, ConfidentWoman, GentleGirl) sudah terbukti jalan
// lewat fal pada 14 Okt 2026.
//
// Nama suara Eleven v4 disamakan dengan v3; yang disebut dokumentasi fal untuk
// v4 baru "Rachel" (bawaannya). Voice id dari pustaka ElevenLabs juga diterima.
const VOICE_SUGGESTIONS = {
  [TTS_UTAMA]: ["Rachel", "Aria", "Sarah", "Laura", "Bill", "Charlie"],
  "fal-ai/minimax/speech-02-hd": [
    "Indonesian_GentleGirl", "Indonesian_CalmWoman", "Indonesian_ConfidentWoman",
    "Indonesian_SweetGirl", "Indonesian_CharmingGirl",
    "Indonesian_CaringMan", "Indonesian_ReservedYoungMan", "Indonesian_DeterminedBoy", "Indonesian_BossyLeader",
    "Wise_Woman", "Friendly_Person", "Calm_Woman", "Casual_Guy",
    "Lively_Girl", "Deep_Voice_Man", "Patient_Man", "Sweet_Girl_2",
  ],
  "fal-ai/elevenlabs/tts/eleven-v3": ["Aria", "Rachel", "Bill", "Sarah", "Laura", "Charlie"],
};

function VoiceCard({ inf, models, onSaved }) {
  const ttsModels = (models || []).filter((m) => m.task === "tts" && m.voice_field).sort(byTts);
  const [voice, setVoice] = useState(inf.voice || {});
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!ttsModels.length) return null;

  async function save() {
    setBusy(true); setMsg(null);
    const clean = {};
    for (const [k, v] of Object.entries(voice)) if (String(v || "").trim()) clean[k] = String(v).trim();
    const { error } = await supa.from("influencers").update({ voice: clean }).eq("id", inf.id);
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    setMsg("Suara tersimpan.");
    onSaved?.();
  }

  const anySet = ttsModels.some((m) => String(voice[m.model_key] || "").trim());
  return (
    <div className="card p6 mb4">
      <div className="row mb1" style={{ justifyContent: "space-between" }}>
        <div className="bold">Suara<Info tip="Voice id untuk suara (TTS) di Production Studio. Satu id per model — id milik satu provider tidak bisa dipakai di provider lain." /></div>
        {/* "terkunci" dulu dipakai di sini, dan itu keliru: yang dimaksud
            adalah "sudah ditetapkan", tapi yang terbaca adalah gembok yang
            harus dibuka. Satu orang benar-benar berhenti di situ dan mencari
            cara meng-unlock-nya. Label status tidak boleh terdengar seperti
            penghalang. */}
        <Badge tone={anySet ? "green" : "amber"}>{anySet ? "sudah dipilih" : "belum dipilih"}</Badge>
      </div>
      <p className="tiny muted mb3">
        Tanpa ini semua influencer memakai suara default provider — 25 orang berbeda dengan satu suara
        yang sama, dan tidak ada error yang memberi tahu. Job TTS atas nama {inf.name} akan ditolak
        sampai suaranya dipilih.
        {ttsModels.some((m) => m.model_key === TTS_UTAMA) && (
          <> Kalau <b>Eleven v4</b> diisi, itu yang dipakai lebih dulu — termasuk di atas suara klon MiniMax.
          Kosongkan untuk kembali ke MiniMax.</>
        )}
      </p>
      {ttsModels.map((m) => (
        <div key={m.id} className="mb3">
          <label className="label">{m.label}</label>
          <input className="input" list={`voices-${m.id}`} placeholder="voice id dari provider…"
            value={voice[m.model_key] || ""}
            onChange={(e) => setVoice({ ...voice, [m.model_key]: e.target.value })} />
          <datalist id={`voices-${m.id}`}>
            {(VOICE_SUGGESTIONS[m.model_key] || []).map((v) => <option key={v} value={v} />)}
          </datalist>
        </div>
      ))}
      <p className="tiny muted mb3">
        Daftar sarannya dari dokumentasi provider, belum diuji oleh app ini — kalau id-nya salah,
        providernya yang akan menolak saat generate. Voice hasil cloning juga bisa ditempel di sini.
      </p>
      {msg && <div className={msg === "Suara tersimpan." ? "msg-ok mb2" : "msg-err mb2"}>{msg}</div>}
      <button type="button" className="btn" disabled={busy} onClick={save}>Simpan suara</button>
    </div>
  );
}

// Baca durasi file audio/video di browser, sebelum apa pun dikirim.
//
// Kling menolak sampel di luar 5-30 detik, dan menemukan itu SETELAH file 20 MB
// terunggah dan satu panggilan API terpakai adalah cara paling lambat untuk
// mengetahui hal yang bisa diketahui dalam sekejap di sini.
export function mediaDuration(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const el = document.createElement(file.type.startsWith("video") ? "video" : "audio");
    const done = (v) => { URL.revokeObjectURL(url); resolve(v); };
    el.preload = "metadata";
    el.onloadedmetadata = () => done(Number(el.duration) || 0);
    // Durasi yang tidak terbaca bukan alasan menolak — biar fal yang memutuskan.
    el.onerror = () => done(0);
    el.src = url;
  });
}

export const fileToDataUri = (file) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result));
  r.onerror = () => reject(new Error("File tidak bisa dibaca."));
  r.readAsDataURL(file);
});

// Klon suara untuk video multi-shot Kling.
//
// Beda dari VoiceCard di atas, dan bedanya penting: yang itu menempelkan voice
// id BUATAN PROVIDER LAIN untuk TTS. Yang ini membuat suara baru dari rekaman
// sungguhan, lalu mengikatnya ke karakter di dalam video — jadi suaranya keluar
// dari mulut orangnya, bukan ditempel belakangan.
// Klon suara untuk jalur avatar UGC (foto + audio → orang bicara).
//
// Kartu Kling di bawah menghasilkan voice id yang hanya dikenal endpoint video
// Kling. Model avatar (Kling Avatar, OmniHuman, Fabric) tidak menerima voice id
// — mereka menerima FILE AUDIO, jadi suara klonnya harus lahir di sisi TTS.
// Satu-satunya klon TTS lewat fal adalah MiniMax; hasilnya disimpan sebagai
// suara terkunci untuk model MiniMax Speech-02 HD, dan wizard UGC memakainya
// otomatis.
function MiniMaxCloneCard({ inf, models, onSaved }) {
  const TTS_KEY = "fal-ai/minimax/speech-02-hd";
  const tts = (models || []).find((m) => m.model_key === TTS_KEY);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [err, setErr] = useState(null);
  const [preview, setPreview] = useState(null);
  const voiceId = String(inf.voice?.[TTS_KEY] || "");
  if (!tts) return null;

  async function upload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErr(null); setMsg(null); setPreview(null);
    if (file.size > 25 * 1024 * 1024) { setErr("Filenya lebih dari 25 MB. Potong dulu jadi 10-60 detik."); return; }
    const dur = await mediaDuration(file);
    if (dur && dur < 10) {
      setErr(`Rekamannya ${dur.toFixed(1)} detik. MiniMax butuh minimal 10 detik — rekam lebih panjang.`);
      return;
    }
    setBusy(true);
    try {
      const dataUri = await fileToDataUri(file);
      const r = await callGenerate({ action: "clone_voice_tts", influencer_id: inf.id, sample_data_uri: dataUri });
      setMsg(`Suara ${r.influencer} tersimpan sebagai suara MiniMax. ` + (inf.voice?.[TTS_UTAMA]
        ? "Tapi suara Eleven v4 masih terisi dan dipakai lebih dulu — kosongkan di kartu Suara kalau ingin memakai klon ini."
        : "Wizard UGC akan memakainya."));
      if (r.preview_url) setPreview(r.preview_url);
      onSaved?.();
    } catch (e2) { setErr(e2.message); }
    setBusy(false);
  }

  return (
    <div className="card p6 mb4">
      <div className="row mb1" style={{ justifyContent: "space-between" }}>
        <div className="bold">Suara untuk video UGC (klon MiniMax)<Info tip="Yang dipakai wizard Video UGC. Tanpa ini, Video UGC menolak influencer ini di langkah audio." /></div>
        <Badge tone={voiceId ? "green" : "amber"}>{voiceId ? "sudah diklon" : "belum ada"}</Badge>
      </div>
      <p className="tiny muted mb3">
        Unggah satu rekaman <b>minimal 10 detik</b> berisi <b>satu suara saja</b>, tanpa musik atau suara latar.
        Hasil klonnya dipakai saat naskah dibacakan untuk video UGC (foto + audio). Kalau belum ada, wizard
        memakai suara preset yang dipilih di kartu Suara di atas. Klon yang tidak dipakai 7 hari dihapus
        otomatis oleh MiniMax — pemakaian di wizard memperpanjangnya.
      </p>
      {err && <div className="msg-err mb2">{err}</div>}
      {msg && <div className="msg-ok mb2">{msg}</div>}
      {preview && <audio src={preview} controls style={{ width: "100%", marginBottom: 8 }} />}
      {voiceId && (
        <p className="tiny muted mb2">Voice id: <code>{voiceId}</code> — unggah rekaman baru untuk menggantinya.</p>
      )}
      <label className="btn" style={{ cursor: busy ? "not-allowed" : "pointer" }}>
        {busy ? "Mengkloning…" : voiceId ? "Ganti rekaman" : "Unggah rekaman suara"}
        <input type="file" accept="audio/*,video/mp4,video/quicktime" hidden disabled={busy} onChange={upload} />
      </label>
    </div>
  );
}

function KlingVoiceCard({ inf, models, onSaved }) {
  const multishot = (models || []).find((m) => m.multishot_field);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [err, setErr] = useState(null);
  const voiceId = String(inf.voice?.kling_voice_id || "");
  if (!multishot) return null;

  async function upload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErr(null); setMsg(null);
    if (file.size > 25 * 1024 * 1024) { setErr("Filenya lebih dari 25 MB. Potong dulu jadi 5-30 detik."); return; }
    const dur = await mediaDuration(file);
    if (dur && (dur < 5 || dur > 30)) {
      setErr(`Rekamannya ${dur.toFixed(1)} detik. Kling hanya menerima 5-30 detik — potong dulu.`);
      return;
    }
    setBusy(true);
    try {
      const dataUri = await fileToDataUri(file);
      const r = await callGenerate({ action: "clone_voice", influencer_id: inf.id, sample_data_uri: dataUri });
      setMsg(`Suara ${r.influencer} tersimpan.`);
      onSaved?.();
    } catch (e2) { setErr(e2.message); }
    setBusy(false);
  }

  return (
    <div className="card p6 mb4">
      <div className="row mb1" style={{ justifyContent: "space-between" }}>
        <div className="bold">Suara di dalam video (Kling)<Info tip="Hanya dikenal video Kling di Storyboard. Tidak dipakai Video UGC — untuk itu, pakai kartu klon MiniMax." /></div>
        <Badge tone={voiceId ? "green" : "amber"}>{voiceId ? "sudah diklon" : "belum ada"}</Badge>
      </div>
      <p className="tiny muted mb3">
        Unggah satu rekaman <b>5-30 detik</b> berisi <b>satu suara saja</b>, tanpa musik atau suara latar.
        Rekaman itu dikloning jadi suara tetap milik {inf.name} — dipakai di video multi-shot, dan tetap
        sama di video berikutnya. Tanpa ini videonya tetap jadi, hanya saja suaranya dipilih model dan
        bisa berganti-ganti.
      </p>
      {err && <div className="msg-err mb2">{err}</div>}
      {msg && <div className="msg-ok mb2">{msg}</div>}
      {voiceId && (
        <p className="tiny muted mb2">
          Voice id: <code>{voiceId}</code> — unggah rekaman baru untuk menggantinya.
        </p>
      )}
      <label className="btn" style={{ cursor: busy ? "not-allowed" : "pointer" }}>
        {busy ? "Mengkloning…" : voiceId ? "Ganti rekaman" : "Unggah rekaman suara"}
        <input type="file" accept="audio/*,video/mp4,video/quicktime" hidden disabled={busy} onChange={upload} />
      </label>
    </div>
  );
}

export function InfluencerDetail({ id, ws, refresh, tick, mode }) {
  // Foto yang dipilih dari "Aset terbaru" untuk dipakai sebagai gambar awal.
  const [picked, setPicked] = useState(null);
  const genRef = React.useRef(null);
  function pickPhoto(url, task) {
    setPicked((prev) => ({ url, task, n: (prev?.n || 0) + 1 }));
    genRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  const [d, reload, loadError] = useQuery(async () => {
    const [inf, refs, models, assets] = await Promise.all([
      supa.from("influencers").select("*").eq("id", id).maybeSingle(),
      supa.from("character_assets").select("*").eq("influencer_id", id).order("created_at"),
      supa.from("provider_models_ranked").select("*").eq("active", true).order("task"),
      supa.from("assets").select("*").eq("influencer_id", id).order("created_at", { ascending: false }).limit(8),
    ]);
    return { inf: unwrap(inf, null), refs: unwrap(refs), models: unwrap(models), assets: unwrap(assets) };
  }, [id, tick]);

  const [saveErr, setSaveErr] = useState(null);
  const [saveOk, setSaveOk] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  // Bio & identity prompt dikelola state agar wizard AI bisa mengisinya.
  const [bio, setBio] = useState(null);
  const [identity, setIdentity] = useState(null);
  // null = belum disentuh: terkunci bila prompt sudah terisi, terbuka bila masih kosong.
  const [identityLocked, setIdentityLocked] = useState(null);

  if (!d) return loadError ? <div className="msg-err">Gagal memuat influencer: {loadError}</div> : <div className="muted">Memuat…</div>;
  if (!d.inf) return <div className="muted">Influencer tidak ditemukan. <a href="#/influencers" style={{ color: "var(--blue-strong)" }}>← Kembali</a></div>;
  const inf = d.inf;
  const bioVal = bio ?? (inf.persona?.bio || "");
  const identityVal = identity ?? (inf.identity_prompt || "");
  const lockedVal = identityLocked ?? !!(inf.identity_prompt || "").trim();

  async function save(e) {
    e.preventDefault();
    setSaveErr(null); setSaveOk(false);
    const f = new FormData(e.target);
    const { error } = await supa.from("influencers").update({
      name: f.get("name"), handle: f.get("handle"), niche: f.get("niche"),
      status: f.get("status"), language: f.get("language"),
      identity_prompt: f.get("identity_prompt"), persona: { bio: f.get("bio") },
    }).eq("id", id);
    if (error) { setSaveErr(error.message); return; }
    setSaveOk(true); reload(); refresh();
  }

  return (
    <div>
      <a href="#/influencers" className="small" style={{ color: "var(--blue-strong)" }}>← Semua influencer</a>
      <div className="row mt2 mb4">
        <span className="avatar" style={{ width: 60, height: 60, fontSize: 24 }}><AvatarIsi url={inf.avatar_url} nama={inf.name} /></span>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800 }}>{inf.name}</h1>
          <div className="small muted">{inf.handle} · {inf.niche} · {(inf.platforms || []).join(", ")}</div>
        </div>
      </div>
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(380px,1fr))" }}>
        <form onSubmit={save} className="card p6">
          <div className="row mb3" style={{ justifyContent: "space-between" }}>
            <div className="bold">Character Sheet</div>
            <button type="button" className="btn" style={{ fontSize: 12, padding: "6px 12px" }}
              onClick={() => setWizardOpen(true)}>✨ Perbaiki dengan AI{biayaNaskahLabel()}</button>
          </div>
          <div className="grid mb3" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <div><label className="label">Nama</label><input name="name" className="input" defaultValue={inf.name} /></div>
            <div><label className="label">Handle</label><input name="handle" className="input" defaultValue={inf.handle || ""} /></div>
            <div><label className="label">Niche</label><input name="niche" className="input" defaultValue={inf.niche || ""} /></div>
            <div><label className="label">Status</label>
              <select name="status" className="input" defaultValue={inf.status}>
                <option value="draft">Draft</option><option value="active">Aktif</option>
                <option value="paused">Jeda</option><option value="archived">Arsip</option>
              </select>
            </div>
          </div>
          <label className="label">Bahasa</label>
          <select name="language" className="input mb3" defaultValue={inf.language}>
            <option value="id">Indonesia</option><option value="en">English</option><option value="mix">Campuran</option>
          </select>
          <label className="label">Bio / persona</label>
          <textarea name="bio" className="input mb3" rows={3} value={bioVal} onChange={(e) => setBio(e.target.value)} />
          <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
            <label className="label" style={{ margin: 0 }}>Identity prompt (kunci konsistensi)<Info tip="Ciri fisik tetap saja, dalam bahasa Inggris. Latar, pose, dan pakaian ditulis di prompt tiap gambar — kalau dikunci di sini, ikut muncul di semua gambar." /></label>
            <button type="button" className="btn btn2" style={{ fontSize: 11, padding: "3px 10px" }}
              title={lockedVal ? "Buka kunci untuk mengedit" : "Kunci agar tidak ikut terubah"}
              onClick={() => setIdentityLocked(!lockedVal)}>
              {lockedVal ? "🔒 Terkunci" : "🔓 Terbuka"}
            </button>
          </div>
          <textarea name="identity_prompt" className="input mb1" rows={5} value={identityVal}
            readOnly={lockedVal} style={lockedVal ? { background: "var(--subtle)", color: "var(--muted)" } : undefined}
            onChange={(e) => setIdentity(e.target.value)} />
          <p className="tiny muted mb3">
            Teks ini disuntikkan ke SETIAP generate. Isi hanya ciri fisik tetap (wajah, rambut, kulit) —
            jangan latar tempat, pose, atau baju, karena akan bentrok dengan prompt tiap gambar.
            Bahasa Inggris memberi hasil paling akurat. Saat terkunci, teks tidak bisa diedit
            dan tidak ditimpa hasil wizard AI.
          </p>
          {saveErr && <div className="msg-err mb2">{saveErr}</div>}
          {saveOk && <div className="msg-ok mb2">Tersimpan.</div>}
          <button className="btn">Simpan</button>
        </form>
        {wizardOpen && (
          <PersonaWizard
            refine
            notice={
              <>
                <b>Sebelum lanjut.</b> Begitu kamu klik “Pakai di formulir”, isi <b>Bio / persona</b> di
                formulir diganti hasil AI
                {lockedVal
                  ? " — identity prompt aman karena sedang terkunci 🔒."
                  : ", dan identity prompt ikut ditimpa. Kunci 🔒 dulu kalau mau mempertahankannya."}
                <br />
                Perubahan teks itu baru permanen setelah kamu menekan <b>Simpan</b>. Kalau hasilnya kurang
                pas, tinggal muat ulang halaman tanpa menyimpan.
                <br />
                Foto referensi beda perlakuannya: begitu “Pakai di formulir” diklik, foto <b>langsung</b> masuk
                Identity Kit dan tetap tersimpan walaupun kamu tidak menekan Simpan.
              </>
            }
            initialAnswers={{
              niche: inf.niche || "",
              language: inf.language || "id",
              vibe: bioVal,
              current_bio: bioVal,
              current_identity: identityVal,
            }}
            onApply={async (pp) => {
              if (pp.bio) setBio(pp.bio);
              // Identity prompt yang terkunci tidak boleh ditimpa hasil wizard.
              if (pp.identity_prompt && !lockedVal) setIdentity(pp.identity_prompt);
              setWizardOpen(false);
              setSaveOk(false);
              // Foto referensi langsung masuk Identity Kit influencer ini.
              if (pp._photoUrls?.length) {
                try {
                  await callGenerate({ action: "attach_refs", influencer_id: id, urls: pp._photoUrls });
                  reload();
                } catch (e) { setSaveErr(e.message); }
              }
            }}
            onClose={() => setWizardOpen(false)}
          />
        )}
        <div>
          <div className="card p6 mb4">
            <div className="bold">Identity Kit<Info tip="Foto acuan wajah yang dikirim ke model penjaga wajah. Tanpa foto di sini, wajah influencer berganti di setiap generate." /></div>
            <p className="tiny muted mb3">Foto referensi multi-angle — dipakai sebagai reference saat generate agar wajah konsisten. Tandai foto dari Drive sebagai referensi.</p>
            {d.refs.length ? (
              <div className="grid" style={{ gridTemplateColumns: "repeat(4,1fr)", gap: 8 }}>
                {d.refs.map((r) => (
                  <div key={r.id} style={{ position: "relative" }}>
                    <div className="thumb">{r.url && <img src={r.url} alt="" />}</div>
                    <DeleteMedia kind="character_asset" id={r.id} compact
                      onDeleted={() => { reload(); refresh(); }} />
                  </div>
                ))}
              </div>
            ) : <div className="small muted">Belum ada foto referensi.</div>}
          </div>
          <VoiceCard inf={inf} models={d.models} onSaved={() => { reload(); refresh(); }} />
          <MiniMaxCloneCard inf={inf} models={d.models} onSaved={() => { reload(); refresh(); }} />
          <KlingVoiceCard inf={inf} models={d.models} onSaved={() => { reload(); refresh(); }} />
          <div className="card p6 mb4" ref={genRef}>
            <div className="bold mb3">Generate untuk {inf.name}</div>
            <GenerateForm models={d.models} influencerId={id} voice={inf.voice} refresh={() => { reload(); refresh(); }}
              mode={mode} picked={picked} />
          </div>
          {d.assets.length > 0 && (
            <div className="card p6">
              <div className="bold mb3">Aset terbaru</div>
              <p className="tiny muted mb3">
                Pilih satu foto untuk dipakai sebagai gambar awal — task dan URL-nya terisi otomatis.
              </p>
              <div className="grid" style={{ gridTemplateColumns: "repeat(3,1fr)", gap: 10 }}>
                {d.assets.map((a) => (
                  <div key={a.id} style={{ position: "relative" }}>
                    <DeleteMedia kind="asset" id={a.id} compact onDeleted={() => { reload(); refresh(); }} />
                    <a href={a.url || "#"} target="_blank" rel="noreferrer" className="thumb" style={{ aspectRatio: "1" }}>
                      {a.kind === "image" && a.url ? <img src={a.url} alt="" /> : a.kind === "video" ? "🎬" : a.kind === "audio" ? "🎧" : "📄"}
                    </a>
                    {a.kind === "image" && a.url && (
                      <div className="row mt1" style={{ gap: 4 }}>
                        <button type="button" className="btn btn2" style={{ fontSize: 10, padding: "3px 6px", flex: 1 }}
                          title="Pakai sebagai frame awal video b-roll"
                          onClick={() => pickPhoto(a.url, "video")}>B-roll</button>
                        <button type="button" className="btn btn2" style={{ fontSize: 10, padding: "3px 6px", flex: 1 }}
                          title="Pakai sebagai wajah untuk lipsync / talking head"
                          onClick={() => pickPhoto(a.url, "lipsync")}>Talking</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- GenerateForm ----------
export function GenerateForm({ models, influencers, influencerId, voice, refresh, mode, picked }) {
  const [task, setTask] = useState("image");
  const [prompt, setPrompt] = useState("");
  const [modelId, setModelId] = useState("");
  const [duration, setDuration] = useState(5);
  const [text, setText] = useState("");
  const [err, setErr] = useState(null);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceVideoUrl, setSourceVideoUrl] = useState("");
  const [ttsText, setTtsText] = useState("");
  const [step, setStep] = useState(null);
  const [formInfId, setFormInfId] = useState("");
  const [contentItemId, setContentItemId] = useState("");
  // Template/usulan pustaka yang mengisi kolom prompt, dicatat di jejak job
  // supaya "usulannya yang buruk" dan "editannya yang buruk" bisa dibedakan.
  const [templateId, setTemplateId] = useState(null);

  // Influencer yang sedang aktif: dari prop (halaman influencer) atau dari
  // dropdown (Production Studio). Menentukan foto Identity Kit mana yang relevan.
  const activeInfId = influencerId || formInfId || null;

  // Ide konten yang belum terbit, untuk menandai hasil produksi ini milik siapa.
  // Tanpa tanda itu, layar publish tidak punya cara tahu file mana yang harus
  // diposting untuk sebuah konten.
  const [openItems, setOpenItems] = useState([]);
  useEffect(() => {
    let alive = true;
    supa.from("content_items").select("id,title,content_type,influencer_id,status")
      .neq("status", "published").order("scheduled_date", { ascending: true })
      .then(({ data }) => { if (alive) setOpenItems(data || []); });
    return () => { alive = false; };
  }, [activeInfId]);
  // Konten milik influencer yang sedang dipilih. Kalau belum ada influencer
  // yang dipilih, tampilkan SEMUA — bukan hanya yang tidak terikat siapa pun.
  // Versi pertama menyaring ke `!it.influencer_id`, dan karena hampir semua
  // konten memang punya influencer, dropdownnya jadi tidak pernah muncul di
  // Production Studio: fiturnya ada tapi tak terlihat justru di layar tempat
  // orang generate.
  const itemChoices = openItems.filter((it) => !activeInfId || it.influencer_id === activeInfId);
  const infName = (id) => (influencers || []).find((i) => i.id === id)?.name || null;

  // Memilih konten milik seorang influencer TANPA memilih influencernya adalah
  // jebakan: hasilnya ditandai untuk konten Nadia, tapi identity prompt Nadia
  // tidak ikut disuntikkan, jadi wajahnya orang lain — dan itu baru ketahuan
  // setelah dibayar. Jadi memilih konten sekalian memilih pemiliknya.
  function pickContentItem(id) {
    setContentItemId(id);
    const it = openItems.find((x) => x.id === id);
    if (it?.influencer_id && !influencerId && it.influencer_id !== formInfId) {
      setFormInfId(it.influencer_id);
      setModelId("");
    }
  }
  const [refCount, setRefCount] = useState(0);
  // Suara influencer aktif, untuk memilih model TTS yang benar-benar bisa dia
  // pakai. Dulu selalu yang termurah, dan server menolaknya kalau influencer
  // itu hanya punya suara di provider lain.
  // Di halaman influencer suaranya datang dari prop, supaya suara yang baru
  // disimpan di kartu sebelah langsung berlaku tanpa muat ulang.
  const [voiceDb, setVoiceDb] = useState(null);
  const infVoice = influencerId ? (voice || {}) : voiceDb;
  useEffect(() => {
    setVoiceDb(null);
    if (!activeInfId) { setRefCount(0); return; }
    let alive = true;
    supa.from("influencers").select("voice").eq("id", activeInfId).maybeSingle()
      .then(({ data }) => { if (alive) setVoiceDb(data?.voice || {}); });
    supa.from("character_assets").select("id", { count: "exact", head: true })
      .eq("influencer_id", activeInfId).eq("kind", "reference")
      .then(({ count }) => { if (alive) setRefCount(count || 0); });
    return () => { alive = false; };
  }, [activeInfId]);

  // Foto yang dipilih dari daftar aset langsung memindahkan task sekaligus
  // mengisi URL-nya — sebelumnya URL harus disalin manual dari Drive.
  // `picked.n` naik tiap klik supaya memilih foto yang sama dua kali tetap jalan.
  useEffect(() => {
    if (!picked?.url) return;
    setTask(picked.task);
    setModelId("");
    setSourceUrl(picked.url);
  }, [picked?.n]);

  // Disaring per task — model video tidak pernah muncul saat task-nya gambar,
  // dst. Diurutkan termurah dulu supaya default-nya (elemen pertama) deterministik:
  // query katalog hanya mengurutkan per task, jadi tanpa ini "model pertama"
  // bergantung urutan baris yang dikembalikan Postgres.
  const taskModels = models.filter((m) => m.task === task).sort(byPrice);
  // Influencer tanpa suara sama sekali jatuh ke termurah; penolakan server
  // yang menjelaskan suara mana yang harus diisi.
  const ttsModel = modelTtsBawaan(models, infVoice) || modelTtsBawaan(models, null);
  // Hanya model image-edit yang benar-benar mengirim foto Identity Kit ke
  // provider; sisanya cuma menerima teks. Jadi kalau fotonya ada, model itu
  // yang dipilih duluan — user tetap bebas menggantinya.
  const editModel = taskModels.find((m) => m.keeps_identity);
  const selected = taskModels.find((m) => m.id === modelId)
    || (task === "image" && refCount > 0 && editModel)
    || (task === "tts" && ttsModel)
    || taskModels[0];
  const modelKeepsFace = !!selected?.keeps_identity;
  const initModel = taskModels.find((m) => m.accepts_init_image);

  // Key mana yang sudah terpasang — supaya model yang belum bisa dipakai
  // ditandai sebelum ditekan, bukan gagal setelah submit.
  const [keys, setKeys] = useState(null);
  useEffect(() => {
    let alive = true;
    callGenerate({ action: "status" }).then((r) => { if (alive) setKeys(r); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  // Katalog menulis provider fal dengan dua ejaan ('fal' di baris lama,
  // 'fal_key' sejak 0025); dua-duanya memakai key yang sama.
  const KEY_FIELD = { hf: "hf_token", fal: "fal_key", fal_key: "fal_key", dashscope: "dashscope_key" };
  // Belum tahu → jangan menghalangi. Hanya `false` yang tegas berarti belum ada.
  const keyReady = (m) => !keys || !m?.requires_key || keys[KEY_FIELD[m.requires_key]] !== false;
  let est = selected ? Number(selected.est_price_usd) : 0;
  if (selected?.unit === "per_second") est *= duration;
  if (selected?.unit === "per_1k_chars") est = (est * (text.length || 500)) / 1000;

  // Talking head dari naskah: suaranya dibuat dulu lewat `ttsModel` di
  // atas, lalu hasilnya langsung dipakai untuk lipsync — tanpa user perlu
  // menyalin URL audio dari Drive.
  const chaining = task === "lipsync" && ttsText.trim().length > 0;
  if (chaining && ttsModel) {
    let ttsEst = Number(ttsModel.est_price_usd);
    if (ttsModel.unit === "per_1k_chars") ttsEst = (ttsEst * ttsText.length) / 1000;
    if (ttsModel.unit === "per_second") ttsEst *= duration;
    est += ttsEst;
  }

  // Server tidak punya worker latar — job baru maju kalau `poll` dipanggil,
  // jadi penantian di sini yang memanggilnya.
  async function waitForAudio(jobId) {
    const deadline = Date.now() + 180000;
    for (;;) {
      const { data } = await supa.from("production_jobs")
        .select("status, output_url, error").eq("id", jobId).maybeSingle();
      if (data?.status === "succeeded" && data.output_url) return data.output_url;
      if (data?.status === "failed") throw new Error(data.error || "Pembuatan suara gagal.");
      if (Date.now() > deadline) {
        throw new Error("Suara belum selesai setelah 3 menit. Audionya tetap tersimpan di Drive — "
          + "tempel URL-nya ke kolom URL audio lalu generate lagi.");
      }
      await new Promise((r) => setTimeout(r, 3000));
      await callGenerate({ action: "poll" }).catch(() => {});
    }
  }

  async function submit(e) {
    e.preventDefault();
    setErr(null); setOk(false); setBusy(true); setStep(null);
    const f = new FormData(e.target);
    const infId = influencerId || f.get("influencer_id") || null;
    try {
      let audioUrl = f.get("audio_url") || null;

      // Naskah diisi → buat suaranya dulu, tunggu selesai, baru lipsync.
      if (chaining) {
        if (!sourceUrl) throw new Error("Pilih dulu foto sumbernya — talking head butuh wajah, bukan audio saja.");
        if (!ttsModel) throw new Error("Belum ada model suara aktif. Cek Settings → provider.");
        setStep("Membuat suara dari naskah…");
        const voice = await callGenerate({
          action: "submit", origin: "studio", task: "tts", model_id: ttsModel.id,
          influencer_id: infId, text: ttsText, duration: Number(f.get("duration") || 5),
        });
        audioUrl = await waitForAudio(voice.job_id);
        refresh?.();
        setStep("Menyusun talking head…");
      }

      await callGenerate({
        action: "submit", origin: "studio", prompt_template_id: templateId,
        task, model_id: selected?.id,
        influencer_id: infId,
        prompt: f.get("prompt") || "",
        text: f.get("text") || "",
        duration: Number(f.get("duration") || 5),
        source_image_url: f.get("source_image_url") || null,
        source_video_url: task === "video" ? (sourceVideoUrl || null) : null,
        audio_url: audioUrl,
        content_item_id: contentItemId || null,
      });
      setOk(true); setTtsText(""); refresh?.();
    } catch (e2) { setErr(e2.message); }
    setStep(null); setBusy(false);
  }

  return (
    <form onSubmit={submit}>
      <div className="grid mb3" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <div><label className="label">Task</label>
          <select className="input" value={task} onChange={(e) => { setTask(e.target.value); setModelId(""); setTemplateId(null); }}>
            <option value="image">Gambar</option><option value="video">Video (b-roll)</option>
            <option value="tts">Suara (TTS)</option><option value="lipsync">Talking / Lip Sync</option>
          </select>
        </div>
        <div>
          <ModelPicker models={taskModels} value={selected?.id || ""} onChange={setModelId} keyReady={keyReady} />
          {selected?.description && <p className="tiny muted" style={{ marginTop: 4 }}>{selected.description}</p>}
        </div>
        {!influencerId && influencers && (
          <div><label className="label">Influencer</label>
            <select name="influencer_id" className="input" value={formInfId}
              onChange={(e) => {
                const next = e.target.value;
                setFormInfId(next); setModelId("");
                // Konten yang terpilih bisa jadi milik influencer lain sekarang.
                // Dibiarkan, tandanya akan menunjuk orang yang salah.
                const it = openItems.find((x) => x.id === contentItemId);
                if (it && next && it.influencer_id !== next) setContentItemId("");
              }}>
              <option value="">— tanpa influencer —</option>
              {influencers.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select>
          </div>
        )}
        {task !== "tts" && itemChoices.length > 0 && (
          <div>
            <label className="label">Untuk konten (opsional)</label>
            <select className="input" value={contentItemId} onChange={(e) => pickContentItem(e.target.value)}>
              <option value="">— tidak terikat konten —</option>
              {itemChoices.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.title}{!activeInfId && infName(it.influencer_id) ? ` · ${infName(it.influencer_id)}` : ""}
                </option>
              ))}
            </select>
            <p className="tiny muted" style={{ marginTop: 4 }}>
              Ditandai untuk konten tertentu → layar publish tahu file mana yang harus diposting.
              Dikosongkan untuk b-roll umum atau uji prompt.
              {!influencerId && " Memilih konten sekalian memilih influencer pemiliknya."}
            </p>
          </div>
        )}
        {(task === "video" || task === "lipsync") && (
          <div><label className="label">Durasi (detik)</label>
            <input type="number" name="duration" className="input" min={3} max={15} value={duration} onChange={(e) => setDuration(Number(e.target.value))} />
          </div>
        )}
      </div>
      {task === "tts" ? (
        <div className="mb3"><label className="label">Teks / script</label>
          <textarea name="text" className="input" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Script yang akan diucapkan…" />
        </div>
      ) : (
        <div className="mb3">
          {/* Pencari prompt per industri: tiga paket lengkap dari penulis AI,
              langsung masuk pustaka. Hanya untuk video — paket ini berisi hook,
              script, dan CTA yang tidak punya tempat di task gambar. */}
          {task === "video" && (
            <PromptFinder seconds={duration} influencerId={activeInfId} model={selected} mode={mode}
              onPick={(t) => { setPrompt(t.prompt || ""); setTemplateId(t.id || null); if (t.seconds) setDuration(t.seconds); }} />
          )}
          {(task === "image" || task === "video") && (
            <LibraryPicker kind={task} onPick={(t) => { setPrompt(t.prompt || ""); setTemplateId(t.id || null); if (t.seconds) setDuration(t.seconds); }} />
          )}
          <label className="label">Prompt</label>
          <textarea name="prompt" className="input" rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)}
            placeholder={task === "image" ? "mis. selfie di cafe aesthetic, natural light, candid smile"
              : task === "lipsync" ? "Gaya penyampaian (opsional)"
              : "mis. walking through Jakarta street market, golden hour"} />
          {/* Kolom ini selama ini tidak dikirim ke mana pun untuk lipsync.
              Sekarang dikirim hanya ke model yang punya field prompt (Kling
              Avatar, OmniHuman); untuk yang lain dikatakan terang-terangan,
              daripada user mengetik gaya yang tidak pernah sampai. */}
          {task === "lipsync" && selected && (
            <p className="tiny muted mt1">
              {selected.prompt_field
                ? <>Model ini membaca prompt sebagai gaya penyampaian — mis. <i>"speaking excitedly to camera, holding the product up"</i>.</>
                : <>{selected.label.split(" —")[0]} tidak menerima prompt; gaya penyampaian sepenuhnya mengikuti audionya.</>}
            </p>
          )}
        </div>
      )}
      {/* Cocok-tidaknya model dengan maksud user, dijawab sebelum Generate ditekan.
          Kasus paling mahal: foto Identity Kit sudah ada tapi modelnya tidak
          membacanya — hasilnya wajah asing, dan baru ketahuan setelah dibayar. */}
      {task === "image" && activeInfId && refCount > 0 && !modelKeepsFace && (
        <div className="msg-warn mb3">
          Model ini <b>tidak membaca foto Identity Kit</b> — ia hanya menerima teks, jadi wajahnya
          akan mengikuti deskripsi dan berbeda tiap generate.
          {editModel && (
            <>
              {" "}
              <button type="button" className="btn" style={{ fontSize: 11, padding: "3px 10px", marginTop: 6 }}
                onClick={() => setModelId(editModel.id)}>Pakai {editModel.label.split(" —")[0]}</button>
            </>
          )}
        </div>
      )}
      {task === "image" && activeInfId && refCount > 0 && modelKeepsFace && (
        <p className="tiny muted mb3">✓ {Math.min(refCount, 3)} foto Identity Kit dipakai sebagai acuan wajah.</p>
      )}
      {task === "image" && activeInfId && refCount === 0 && modelKeepsFace && (
        <div className="msg-err mb3">
          Model ini butuh minimal 1 foto di Identity Kit — unggah dulu lewat “✨ Perbaiki dengan AI”
          di Character Sheet, atau pilih model gambar lain.
        </div>
      )}
      {task === "video" && sourceUrl && !selected?.accepts_init_image && (
        <div className="msg-warn mb3">
          Model ini <b>membuang gambar awal</b> — ia hanya mengirim teks ke provider, jadi wajah di
          videonya akan acak meski fotonya sudah kamu pilih.
          {initModel && (
            <>
              {" "}
              <button type="button" className="btn" style={{ fontSize: 11, padding: "3px 10px", marginTop: 6 }}
                onClick={() => setModelId(initModel.id)}>Pakai {initModel.label.split(" —")[0]}</button>
            </>
          )}
        </div>
      )}
      {task === "lipsync" && (
        <div className="card p4 mb3" style={{ background: "var(--brand-soft)", borderColor: "var(--brand-soft)" }}>
          <label className="label">Naskah yang diucapkan (opsional)</label>
          <textarea className="input" rows={3} value={ttsText} onChange={(e) => setTtsText(e.target.value)}
            placeholder="Tulis kalimat yang mau diucapkan — suaranya dibuat otomatis, lalu langsung jadi talking head." />
          <p className="tiny muted mt1">
            {chaining && ttsModel
              ? <>Suara dibuat dulu dengan <b>{ttsModel.label}</b>, lalu hasilnya langsung dipakai untuk lipsync.
                  Kolom URL audio di bawah diabaikan.</>
              : <>Kalau diisi, kamu tidak perlu menjalankan task Suara (TTS) terpisah lalu menyalin URL-nya.
                  Biarkan kosong kalau audionya sudah ada.</>}
          </p>
        </div>
      )}
      {task === "lipsync" && (
        <div className="grid mb3" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <div><label className="label">URL gambar sumber</label><input name="source_image_url" className="input"
            value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://… (pilih dari Aset terbaru)" /></div>
          <div><label className="label">URL audio</label><input name="audio_url" className="input" placeholder="https://… (hasil TTS)" /></div>
        </div>
      )}
      {task === "video" && (
        <div className="mb3"><label className="label">URL gambar awal (opsional, image-to-video)</label>
          <input name="source_image_url" className="input" value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://… (pilih dari Aset terbaru)" />
          <p className="tiny muted mt1">
            {selected?.accepts_init_image
              ? "Kosong = text-to-video, wajahnya akan acak. Isi dengan foto karakter supaya videonya bergerak dari wajah yang benar."
              : "Model yang dipilih sekarang tidak menerima gambar awal — kolom ini akan diabaikan."}
          </p></div>
      )}
      {task === "video" && selected?.ref_video_field && (
        <div className="mb3"><label className="label">URL video sumber (multi-angle, opsional)</label>
          <input name="source_video_url" className="input" value={sourceVideoUrl}
            onChange={(e) => setSourceVideoUrl(e.target.value)} placeholder="https://… (video yang mau dirender ulang dari sudut lain)" />
          <p className="tiny muted mt1">
            Sebut videonya di prompt sebagai <code>@Video1</code>, misal "sudut atas, orang dan
            gerakan sama seperti di @Video1". Fitur baru, belum pernah diuji ke provider — coba
            dulu dengan job murah sebelum dipakai untuk konten yang dikejar tayang.
          </p></div>
      )}
      <div className="row mb2">
        <button className="btn" disabled={busy || !selected} data-tip={mode === "mock" ? undefined : TIP_BERBAYAR}>{busy ? (step || "Generating…") : "Generate"}</button>
        <span className="tiny muted">Estimasi: <b style={{ color: "var(--orange)" }}>${est.toFixed(3)}</b>{mode === "mock" ? " (mock — gratis)" : " (indikatif)"}</span>
      </div>
      {err && <div className="msg-err mb2">{err}</div>}
      {ok && <div className="msg-ok mb2">Job dikirim — hasil muncul di riwayat job / Drive.</div>}
      <p className="tiny muted">
        Identity prompt influencer otomatis disuntikkan untuk konsistensi karakter.
        Untuk wajah yang benar-benar mirip, pilih model <b>Qwen-Image Edit Plus</b> —
        foto referensi Identity Kit ikut dikirim sebagai acuan wajah.
      </p>
    </form>
  );
}

// ---------- Character sheet (gambar) ----------
// Satu klik = beberapa job gambar sekaligus, satu per sudut/ekspresi, semuanya
// memakai identity prompt influencer yang sama. Prompt shot sengaja bahasa
// Inggris karena model gambar dilatih dominan dengan caption Inggris.
// ---------- Pemilih model ----------
// Katalog model terentang dari gratis sampai $0.40 per detik. Dalam satu
// dropdown, memilih "yang aman untuk coba-coba" berarti memindai seluruh
// daftar dan membandingkan angka satu per satu. Dipisah dua, keputusan
// biayanya diambil lebih dulu — sebelum melihat nama modelnya.
const CHEAP_MAX_USD = 0.08;
const isCheapModel = (m) => Number(m?.est_price_usd || 0) < CHEAP_MAX_USD;

// Perbandingan harga di sini SELALU dalam satu task, dan satu task memakai satu
// satuan (gambar per_image, video & lipsync per_second, TTS per_1k_chars), jadi
// angkanya sejenis. Satuannya tetap ikut ditulis, karena "murah" per DETIK bukan
// berarti murah per klip: $0.05/detik masuk kelompok murah, tapi klip 5 detik
// tetap $0.25. Estimasi total yang sebenarnya tetap ditampilkan di dekat tombol.
export const UNIT_SUFFIX = { per_image: "/gambar", per_second: "/detik", per_1k_chars: "/1k karakter" };
// Label harga mengikuti tampilan yang dipilih pelanggan (rupiah atau dolar,
// src/harga.js). Dulu selalu dolar tiga desimal; aturan desimalnya pindah ke
// formatDolar() di sana supaya dropdown model, tombol, dan Settings menulis
// angka yang sama persis. Nama `priceLabel` dipertahankan karena ugc.jsx dan
// storyboard.jsx mengimpornya dari sini.
export const priceLabel = (n) => hargaLabel(n);
export const byPrice = (a, b) => Number(a.est_price_usd) - Number(b.est_price_usd);

// Biaya satu job di daftar riwayat. Job gagal tidak pernah ditagih — pemakaian
// baru dicatat ke ledger saat job 'succeeded' (lihat 0048) — tapi dulu baris
// gagal tetap menampilkan estimasinya (mis. "Rp 21.600"), sehingga orang
// mengira saldonya terpotong dan berhenti mencoba. Job yang masih berjalan
// diberi "≈ … (ditahan)" karena angkanya belum final.
export function biayaJobLabel(j) {
  if (j.status === "failed" || j.status === "canceled") return "Rp 0 · tidak ditagih";
  if (j.cost_actual_usd != null) return hargaLabel(j.cost_actual_usd);
  if (j.status === "queued" || j.status === "running") return `${hargaLabel(j.cost_estimate_usd)} (ditahan)`;
  return hargaLabel(j.cost_estimate_usd);
}

// Aturan pemilihan model hidup di src/routing.js (tanpa React, supaya bisa
// diuji sendiri). Di-export ulang dari sini karena ugc.jsx dan storyboard.jsx
// sudah mengimpornya lewat views.jsx.
export {
  triesPerResult, effectiveCost, recordBadge, recordSentence,
  byEffectivePrice, estimateFor, nextTierUp,
} from "./routing.js";

// `models` yang masuk ke sini WAJIB sudah tersaring per task oleh pemanggilnya.
export function ModelPicker({ models, value, onChange, keyReady = () => true, label = "Model" }) {
  // Pengelompokan tetap memakai harga PANGGILAN: "berapa yang keluar sekali
  // tekan" adalah keputusan yang diambil lebih dulu, dan itu tidak berubah.
  // Yang berubah urutan DI DALAM kelompok — memakai harga panggilan dikali
  // pengali percobaan, jadi model yang selalu jadi naik ke atas.
  const groups = [
    { key: "murah", pendek: `yang murah (di bawah ${priceLabel(CHEAP_MAX_USD)})`, list: models.filter(isCheapModel).sort(byEffectivePrice) },
    { key: "mahal", pendek: `yang premium (${priceLabel(CHEAP_MAX_USD)} ke atas)`, list: models.filter((m) => !isCheapModel(m)).sort(byEffectivePrice) },
  ];
  const chosen = models.find((m) => m.id === value) || null;
  return (
    <div>
      <label className="label">{label}</label>
      {groups.map((g, i) => {
        const holdsValue = g.list.some((m) => m.id === value);
        return (
          <select
            key={g.key}
            className={`input${i === 0 ? " mb1" : ""}`}
            // Satu model saja yang aktif. Dropdown yang tidak memuatnya kembali
            // ke baris pertamanya.
            value={holdsValue ? value : ""}
            disabled={!g.list.length}
            onChange={(e) => e.target.value && onChange(e.target.value)}
            // Yang memegang pilihan diberi garis tegas; yang kosong dibuat
            // redup. Tanpa beda ini keduanya terlihat sama-sama "terisi", dan
            // itu yang bikin orang mengira dua model terpilih sekaligus.
            style={holdsValue
              ? { borderColor: "var(--brand)", borderWidth: 2, fontWeight: 600 }
              : { color: "var(--dim)" }}
          >
            {/* Baris pertama ditulis sebagai PERINTAH, bukan sebagai nilai.
                Sebelumnya isinya judul kelompok ("Gratis & murah — di bawah
                $0.08"), yang terbaca persis seperti sebuah pilihan — jadi
                dropdown yang sebenarnya kosong tampak seolah ada isinya. */}
            <option value="">
              {g.list.length
                ? `— pilih ${g.pendek} (${g.list.length} model) —`
                : `— tidak ada model ${g.pendek} untuk task ini —`}
            </option>
            {g.list.map((m) => (
              <option key={m.id} value={m.id} disabled={!keyReady(m)}>
                {m.label} · {priceLabel(m.est_price_usd)}{UNIT_SUFFIX[m.unit] || ""}
                {recordBadge(m)}
                {keyReady(m) ? "" : ` — butuh key ${m.requires_key}`}
              </option>
            ))}
          </select>
        );
      })}
      {/* Satu kalimat yang menyebut model yang BENAR-BENAR akan dijalankan.
          Dua dropdown selalu bisa disalahbaca; satu baris pernyataan tidak. */}
      {chosen ? (
        <>
          <p className="tiny" style={{ marginTop: 4, color: "var(--brand)", fontWeight: 600 }}>
            Terpilih: {chosen.label} · {priceLabel(chosen.est_price_usd)}{UNIT_SUFFIX[chosen.unit] || ""}
          </p>
          {/* Rekaman disebut sebagai KALIMAT, bukan angka telanjang. "1.4×"
              sendirian tidak memberi tahu apa pun; "3 jadi dari 4× dicoba"
              bisa dinilai orang sendiri, termasuk menilai bahwa 4 percobaan
              terlalu sedikit untuk dipercaya. */}
          <p className="tiny muted" style={{ marginTop: 2 }}>{recordSentence(chosen)}</p>
        </>
      ) : (
        <p className="tiny muted" style={{ marginTop: 4 }}>Belum ada model terpilih.</p>
      )}
      <p className="tiny muted" style={{ marginTop: 2 }}>
        Dua daftar, satu pilihan — memilih di satu daftar mengosongkan yang lain.
        {models.some((m) => m.unit === "per_second") && " Harga di sini per detik, jadi kalikan durasinya untuk biaya satu klip."}
      </p>
    </div>
  );
}

const SHEET_SHOTS = [
  { id: "front", label: "Depan (netral)", prompt: "front view head and shoulders portrait, facing camera directly, neutral relaxed expression, eyes to camera" },
  { id: "threeq", label: "Serong 3/4", prompt: "three-quarter view head and shoulders portrait, head turned 45 degrees, neutral expression" },
  { id: "profile", label: "Samping (profil)", prompt: "side profile head and shoulders portrait, 90 degree profile view, neutral expression" },
  { id: "back", label: "Belakang (rambut)", prompt: "back view of head and shoulders from behind, showing hairstyle and hair length" },
  { id: "smile", label: "Ekspresi: senyum", prompt: "head and shoulders portrait, warm genuine smile, facing camera" },
  { id: "serious", label: "Ekspresi: serius", prompt: "head and shoulders portrait, calm serious focused expression, facing camera" },
  { id: "half", label: "Setengah badan", prompt: "waist-up half body shot, hands visible, relaxed natural posture, facing camera" },
  { id: "full", label: "Full body (depan)", prompt: "full body standing straight, arms relaxed at sides, facing camera, entire figure visible from head to feet" },
  { id: "fullq", label: "Full body (3/4)", prompt: "full body three-quarter view, standing in a natural relaxed posture, entire figure visible from head to feet" },
];
const DEFAULT_SHOTS = ["front", "threeq", "profile", "smile", "half", "full"];
const SHEET_BACKDROPS = [
  { id: "studio", label: "Studio abu netral (disarankan)", prompt: "plain seamless light grey studio background, soft even diffused lighting" },
  { id: "white", label: "Latar putih bersih", prompt: "plain white seamless background, bright soft lighting" },
  { id: "daylight", label: "Cahaya alami netral", prompt: "plain neutral beige background, soft natural daylight from the side" },
];
const SHEET_BASE = "character reference sheet photo, photorealistic, sharp focus, high detail, consistent same person, single subject, no text, no watermark, no collage";
// Prefix ini dipakai dua arah: untuk MENAMAI aset hasil character sheet, dan
// untuk MENDETEKSI influencer mana yang sudah punya. Kalau teksnya diubah di
// satu sisi saja, deteksinya diam-diam berhenti mengenali sheet lama — jadi
// satu konstanta, dipakai keduanya.
const SHEET_LABEL_PREFIX = "Character sheet — ";

// `lockInfluencerId` dipakai saat panel ini muncul sebagai langkah lanjutan
// pembuatan influencer: influencernya sudah pasti, jadi dropdownnya tidak
// perlu ada — dan tidak boleh bisa diganti ke orang lain tanpa sengaja.
function CharacterSheetPanel({ models, influencers, refresh, mode, lockInfluencerId }) {
  const imgModels = models.filter((m) => m.task === "image").sort(byPrice);
  const [infId, setInfId] = useState(lockInfluencerId || "");
  const [modelId, setModelId] = useState("");
  const [shots, setShots] = useState(DEFAULT_SHOTS);
  const [backdrop, setBackdrop] = useState("studio");
  const [extra, setExtra] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [fails, setFails] = useState([]);
  const [done, setDone] = useState(null);

  const inf = influencers.find((i) => i.id === infId);
  const styleNotes = inf?.persona?.style_notes || "";
  // Jumlah foto referensi Identity Kit influencer terpilih — menentukan model default.
  const [refCount, setRefCount] = useState(0);
  useEffect(() => {
    if (!infId) { setRefCount(0); return; }
    let alive = true;
    supa.from("character_assets").select("id", { count: "exact", head: true })
      .eq("influencer_id", infId).eq("kind", "reference")
      .then(({ count }) => { if (alive) setRefCount(count || 0); });
    return () => { alive = false; };
  }, [infId]);
  // Ada foto referensi → default ke model image-edit: wajah diambil dari foto,
  // bukan ditebak dari teks. User tetap bebas memilih model lain.
  const editModel = imgModels.find((m) => m.keeps_identity);
  const model = imgModels.find((m) => m.id === modelId) || (refCount > 0 && editModel) || imgModels[0];
  const est = (model ? Number(model.est_price_usd) : 0) * shots.length;
  const modelIsEdit = !!model?.keeps_identity;

  function toggle(id) {
    setShots((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  async function run() {
    if (!inf || !model || !shots.length) return;
    setBusy(true); setFails([]); setDone(null);
    const list = SHEET_SHOTS.filter((s) => shots.includes(s.id));
    const bd = backdrop === "persona"
      ? { prompt: styleNotes }
      : SHEET_BACKDROPS.find((b) => b.id === backdrop) || SHEET_BACKDROPS[0];
    const bad = [];
    let ok = 0;
    for (let i = 0; i < list.length; i++) {
      setProgress({ done: i, total: list.length });
      const s = list[i];
      try {
        await callGenerate({
          action: "submit", origin: "character_sheet", task: "image", model_id: model.id, influencer_id: inf.id,
          prompt: [s.prompt, bd.prompt, SHEET_BASE, extra.trim()].filter(Boolean).join(", "),
          label: `${SHEET_LABEL_PREFIX}${inf.name} — ${s.label}`,
        });
        ok++;
      } catch (e) { bad.push(`${s.label}: ${e.message}`); }
    }
    setProgress(null); setBusy(false); setFails(bad); setDone(ok);
    refresh?.();
  }

  return (
    <div>
      <p className="tiny muted mb3">
        Satu klik menghasilkan beberapa gambar acuan karakter — sudut, ekspresi, dan full body —
        semuanya memakai identity prompt influencer yang sama. Hasilnya masuk ke Drive dengan nama yang terbaca.
      </p>
      <div className="grid mb3" style={{ gridTemplateColumns: lockInfluencerId ? "1fr" : "1fr 1fr" }}>
        {!lockInfluencerId && (
          <div><label className="label">Influencer *</label>
            <select className="input" value={infId} onChange={(e) => setInfId(e.target.value)}>
              <option value="">— pilih influencer —</option>
              {influencers.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select>
          </div>
        )}
        <div>
          <ModelPicker models={imgModels} value={model?.id || ""} onChange={setModelId} label="Model gambar" />
          {model?.description && <p className="tiny muted" style={{ marginTop: 4 }}>{model.description}</p>}
        </div>
      </div>
      {infId && modelIsEdit && refCount > 0 && (
        <p className="tiny muted mb3">✓ {Math.min(refCount, 3)} foto Identity Kit dipakai sebagai acuan wajah di setiap shot.</p>
      )}
      {infId && modelIsEdit && refCount === 0 && (
        <div className="msg-err mb3">
          Model ini butuh minimal 1 foto referensi di Identity Kit {inf?.name} — tambahkan dulu lewat wizard ✨, atau pilih model gambar lain.
        </div>
      )}
      {/* Peringatan ini SEBELUMNYA HANYA ADA di form Generate biasa, tidak di
          sini — padahal di sinilah taruhannya paling besar.

          Character sheet ada justru untuk menghasilkan satu wajah yang konsisten
          di banyak sudut. Model yang tidak membaca Identity Kit menghasilkan
          enam orang yang berbeda-beda, dibayar enam kali, dan itu baru ketahuan
          setelah semuanya jadi. */}
      {infId && !modelIsEdit && (
        <div className="msg-warn mb3">
          Model ini <b>tidak membaca foto Identity Kit</b> — wajahnya ditebak dari teks, jadi
          {shots.length > 1 ? ` ${shots.length} gambar ini akan menampilkan orang yang berbeda-beda` : " wajahnya akan berbeda"},
          bukan {inf?.name || "influencer ini"}. Untuk character sheet itu hampir selalu bukan yang kamu mau.
          {editModel && (
            <>
              {" "}
              <button type="button" className="btn" style={{ fontSize: 11, padding: "3px 10px", marginTop: 6 }}
                onClick={() => setModelId(editModel.id)}>
                Pakai {editModel.label.split(" —")[0]} ({priceLabel(editModel.est_price_usd)}/gambar)
              </button>
            </>
          )}
        </div>
      )}
      {infId && !inf?.identity_prompt && (
        <div className="msg-err mb3">
          {inf?.name} belum punya identity prompt — hasilnya tidak akan konsisten antar gambar.
          Isi dulu di halaman influencer (bisa pakai ✨ wizard).
        </div>
      )}
      <label className="label">Shot yang dibuat ({shots.length} gambar)</label>
      <div className="grid mb3" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(170px,1fr))", gap: 8 }}>
        {SHEET_SHOTS.map((s) => (
          <label key={s.id} className="card p3 row small" style={{
            gap: 8, padding: 10, cursor: "pointer",
            border: shots.includes(s.id) ? "2px solid var(--brand)" : "1px solid var(--border)",
          }}>
            <input type="checkbox" checked={shots.includes(s.id)} onChange={() => toggle(s.id)} />
            {s.label}
          </label>
        ))}
      </div>
      <div className="grid mb3" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <div><label className="label">Latar & pencahayaan</label>
          <select className="input" value={backdrop} onChange={(e) => setBackdrop(e.target.value)}>
            {SHEET_BACKDROPS.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
            {styleNotes && <option value="persona">Catatan gaya influencer ini</option>}
          </select>
        </div>
        <div><label className="label">Tambahan prompt (opsional)</label>
          <input className="input" value={extra} onChange={(e) => setExtra(e.target.value)}
            placeholder="mis. wearing a plain white t-shirt" />
        </div>
      </div>
      {backdrop === "persona" && <p className="tiny muted mb3">Dipakai: {styleNotes}</p>}
      <div className="row mb2">
        <button type="button" className="btn" disabled={busy || !infId || !shots.length || !model} onClick={run}
          data-tip={mode === "mock" ? undefined : "Satu job gambar per sudut yang dicentang, semuanya memakai saldo. Perkiraan totalnya tertulis di samping."}>
          {busy ? `Mengirim ${(progress?.done ?? 0) + 1}/${progress?.total ?? shots.length}…` : `Buat character sheet (${shots.length} gambar)`}
        </button>
        <span className="tiny muted">
          Estimasi: <b style={{ color: "var(--orange)" }}>${est.toFixed(3)}</b>
          {mode === "mock" ? " (mock — gratis)" : " (indikatif)"}
        </span>
      </div>
      {done !== null && done > 0 && (
        <div className="msg-ok mb2">{done} job dikirim — hasilnya muncul di riwayat job & Drive.</div>
      )}
      {fails.length > 0 && (
        <div className="msg-err mb2">
          {fails.length} shot gagal:
          <ul style={{ margin: "4px 0 0 16px" }}>{fails.map((f) => <li key={f}>{f}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

// ---------- Jejak produksi ----------
// Satu job, semua yang menentukannya: dari mana dikirim, model dan knob-nya,
// prompt yang benar-benar disusun, acuan yang ikut, dan apa yang provider
// kembalikan. Dibuat karena pertanyaan "kenapa hasilnya begini?" selama ini
// hanya bisa dijawab dengan menebak — alasannya panjang di migrasi 0048.
const ORIGIN_LABELS = {
  studio: "Production Studio", character_sheet: "Character sheet", ugc: "Wizard Video UGC",
  storyboard: "Storyboard", mcp: "Claude (MCP)", unknown: "tidak tercatat",
};

// Apa yang dipangkas supaya muat di batas provider.
//
// Kling memeriksa panjang tiap prompt shot SETELAH mengganti @Element1 dengan
// sesuatu yang lebih panjang, jadi anggarannya dibuat longgar dan sebagian
// tulisan orang memang harus dibuang. Yang tidak boleh adalah pembuangan itu
// terjadi tanpa sepengetahuannya: kontinuitas hilang dari satu shot, videonya
// jadi kurang nyambung, dan tidak ada satu pun tempat yang menjelaskan kenapa.
//
// Urutan pengorbanannya sengaja: visual dan kalimat yang diucapkan dipertahankan
// lebih dulu, kontinuitas dipangkas duluan. Jadi "visual dipotong" adalah kabar
// yang paling perlu dilihat — itu berarti anggarannya benar-benar mepet.
const TRIM_LABEL = {
  visual_dipotong: ["Deskripsi adegan terpotong", "var(--warn-strong)"],
  kontinuitas_dipangkas: ["Kontinuitas dipangkas", "var(--ink-2)"],
  kontinuitas_hilang: ["Kontinuitas tidak muat sama sekali", "var(--warn-strong)"],
  // Blok gaya (mis. Vox) dipertahankan sebelum visual; hilang hanya kalau
  // narasinya sendiri hampir memenuhi anggaran shot.
  gaya_hilang: ["Gaya visual tidak muat — shot ini tanpa gaya", "var(--warn-strong)"],
};

function TrimRow({ composed }) {
  const trim = Array.isArray(composed?.trim) ? composed.trim : null;
  if (!trim) return null;  // job lama, atau jalur prompt naratif yang tanpa batas per shot
  const budget = composed.trim_budget_byte;

  if (!trim.length) {
    return (
      <TrailRow label="Pemangkasan">
        <span className="muted">Tidak ada. Semua shot muat utuh{budget ? ` dalam anggaran ${budget} byte` : ""}.</span>
      </TrailRow>
    );
  }

  const perShot = new Map();
  for (const t of trim) {
    if (!perShot.has(t.shot)) perShot.set(t.shot, []);
    perShot.get(t.shot).push(t.apa);
  }

  return (
    <TrailRow label="Pemangkasan">
      {[...perShot.entries()].sort((a, b) => a[0] - b[0]).map(([shot, apa]) => (
        <div key={shot} className="tiny" style={{ marginBottom: 3 }}>
          <b>Shot {shot}</b>
          {apa.map((k) => {
            const [teks, warna] = TRIM_LABEL[k] || [k, "var(--ink-2)"];
            return <span key={k} style={{ color: warna }}> · {teks}</span>;
          })}
        </div>
      ))}
      <div className="tiny muted mt1">
        Prompt tiap shot dibatasi {budget || 400} byte oleh Kling, dan batas itu dihitung setelah provider
        mengganti acuan wajah — jadi anggarannya sengaja dibuat longgar. Kalau kontinuitas sering hilang,
        pendekkan deskripsi kontinuitas di storyboard; visual dan narasi tidak pernah dikorbankan lebih dulu.
      </div>
    </TrailRow>
  );
}

function TrailRow({ label, children }) {
  return (
    <div className="row mb2" style={{ alignItems: "flex-start", gap: 10 }}>
      <div className="tiny bold muted" style={{ width: 130, flex: "none", textTransform: "uppercase", letterSpacing: ".04em", paddingTop: 2 }}>{label}</div>
      <div className="small" style={{ flex: 1, minWidth: 0 }}>{children}</div>
    </div>
  );
}

// Tombol "naik kelas" di riwayat job — lihat nextTierUp() untuk alasannya.
//
// Masukannya diambil dari JEJAK job (audit, migrasi 0048), bukan disusun ulang
// dari layar. Itu yang membuat tombol ini bisa muncul di baris job mana pun,
// termasuk yang dikirim dari wizard UGC, Storyboard, atau Claude lewat MCP —
// halaman ini tidak perlu tahu apa-apa tentang tiga alur itu.
//
// Job lama (sebelum 13 Sep) tidak punya jejak, jadi tombolnya tidak muncul di
// sana. Itu jujur: masukannya memang tidak tersimpan, dan menebaknya berarti
// mengirim job berbayar dengan prompt yang belum tentu sama.
function Escalate({ job, models, onDone }) {
  const [state, setState] = useState("idle"); // idle | confirm | busy
  const [err, setErr] = useState(null);

  const audit = job.audit && typeof job.audit === "object" ? job.audit : {};
  const rq = audit.request || {};
  if (job.status !== "succeeded") return null;

  // Sisanya — jejak kosong, aksi selain `submit`, kemampuan model tujuan —
  // diputuskan nextTierUp(). Aturan yang sama ditulis dua kali cepat atau
  // lambat jadi dua aturan yang berbeda, dan yang di sini akan jadi yang
  // ketinggalan. Tidak ada tujuan berarti tidak ada tombol.
  const target = nextTierUp(models, job, audit);
  if (!target) return null;

  const detik = Number(rq.duration_requested) || 5;
  const est = estimateFor(target, { seconds: detik, chars: Number(rq.text_chars) || 0 });

  async function kirim() {
    setState("busy"); setErr(null);
    try {
      await callGenerate({
        action: "submit",
        origin: audit.origin || job.origin || "studio",
        task: rq.task,
        model_id: target.id,
        influencer_id: job.influencer_id || null,
        prompt: rq.prompt || "",
        duration: detik,
        source_image_url: rq.source_image_url || null,
        audio_url: rq.audio_url || null,
        extra_ref_urls: Array.isArray(rq.extra_ref_urls) ? rq.extra_ref_urls : [],
        content_item_id: rq.content_item_id || null,
        label: rq.label || null,
        prompt_template_id: rq.prompt_template?.id || null,
      });
      setState("idle");
      onDone?.();
    } catch (e) {
      setErr(e.message);
      setState("idle");
    }
  }

  if (state === "confirm" || state === "busy") {
    return (
      <div className="tiny" style={{ marginTop: 4, maxWidth: 260 }}>
        <div className="mb1">
          Buat ulang dengan <b>{target.label.split(" —")[0]}</b>, memakai prompt dan acuan yang sama.
        </div>
        {/* Rekaman model tujuan ikut disebut. Model yang lebih mahal belum
            tentu lebih terbukti — sebagian tier atas di katalog ini belum
            pernah dipakai sama sekali, dan orang berhak tahu itu sebelum
            membayar, bukan sesudah. */}
        <div className="mb1 muted">{recordSentence(target)}</div>
        {/* Biayanya disebut SEBELUM tombolnya ditekan, bukan sesudah. Mode mock
            bukan milik pelanggan, jadi tidak ada cara mencoba tanpa membayar. */}
        <div className="mb2 muted">
          Perkiraan ≈ {hargaLabel(est)}{target.unit === "per_second" ? ` (${detik} detik)` : ""}. Job lama tetap ada.
        </div>
        <button type="button" className="btn tiny" disabled={state === "busy"} onClick={kirim}
          style={{ padding: "4px 9px", marginRight: 6 }}>
          {state === "busy" ? "Mengirim…" : `Kirim · ≈ ${hargaLabel(est)}`}
        </button>
        <button type="button" className="btn btn2 tiny" disabled={state === "busy"}
          style={{ padding: "4px 9px" }} onClick={() => { setState("idle"); setErr(null); }}>Batal</button>
        {err && <div className="msg-err tiny mt2" style={{ whiteSpace: "pre-wrap" }}>{err}</div>}
      </div>
    );
  }

  return (
    <>
      <button type="button" className="btn btn2 tiny" style={{ padding: "4px 9px", marginRight: 6 }}
        data-tip={`Hasilnya kurang? Buat ulang dengan ${target.label.split(" —")[0]} — prompt dan acuan sama. Memakai saldo, ≈ ${hargaLabel(est)}.`}
        onClick={() => setState("confirm")}>Naik kelas</button>
      {err && <div className="msg-err tiny mt1" style={{ maxWidth: 240, whiteSpace: "pre-wrap" }}>{err}</div>}
    </>
  );
}

function JobTrail({ job }) {
  const a = job.audit && typeof job.audit === "object" ? job.audit : {};
  if (!Object.keys(a).length) {
    return (
      <div className="tiny muted" style={{ padding: "4px 0 8px" }}>
        Job ini dibuat sebelum jejak produksi ada (13 Sep 2026), jadi yang tersimpan hanya model dan prompt terpotong di kolom atas.
      </div>
    );
  }
  const m = a.model || {}, rq = a.request || {}, c = a.composed || {}, r = a.result || {};
  const mono = { fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 12, whiteSpace: "pre-wrap", background: "var(--subtle-2)", borderRadius: 8, padding: "8px 10px", wordBreak: "break-word" };
  const link = (url, text) => <a href={url} target="_blank" rel="noreferrer" style={{ color: "var(--blue)", fontWeight: 600 }}>{text}</a>;
  const pick = c.duration_picked;
  const originKey = a.origin || job.origin || "unknown";
  return (
    <div className="card p4 mb2" style={{ background: "var(--subtle)" }}>
      <TrailRow label="Asal">
        {ORIGIN_LABELS[originKey] || originKey}
        {a.action && a.action !== "submit" ? ` · ${a.action}` : ""}
        {a.mode === "mock" ? " · mode mock" : ""}
      </TrailRow>
      <TrailRow label="Model">
        <b>{m.label || job.model_key}</b>
        <span className="muted"> · {m.provider} · {priceLabel(m.est_price_usd)}{UNIT_SUFFIX[m.unit] || ""}</span>
        <div className="tiny muted mt1">
          {m.keeps_identity
            ? "✓ membaca foto Identity Kit sebagai acuan wajah"
            : "✗ tidak membaca foto Identity Kit — wajah mengikuti teks dan berbeda tiap generate"}
          {m.accepts_init_image ? " · menerima foto awal" : ""}
          {m.duration_field ? ` · knob durasi: ${m.duration_field}` : " · tanpa knob durasi (panjang klip ditentukan model)"}
        </div>
      </TrailRow>
      {rq.prompt_template && (
        <TrailRow label="Template">
          {rq.prompt_template.title}
          <span className="muted"> ({rq.prompt_template.source === "suggested" ? "usulan AI" : "pustaka"})</span>
          {rq.prompt_template.prompt_changed
            ? <span className="badge" style={{ background: "var(--warn-soft)", color: "var(--warn-strong)", marginLeft: 6 }}>diubah sebelum dikirim</span>
            : <span className="badge" style={{ background: "var(--subtle-2)", color: "var(--ink-3)", marginLeft: 6 }}>dipakai apa adanya</span>}
        </TrailRow>
      )}
      {c.final_prompt !== undefined && (
        <TrailRow label="Prompt dikirim">
          <div style={mono}>{c.final_prompt || <i className="muted">(kosong)</i>}</div>
          {c.identity_prompt_injected && (
            <div className="tiny muted mt1">
              Identity prompt influencer ({c.identity_prompt_chars} karakter) ditempel di depan prompt adegan.
              {!m.keeps_identity ? " Model ini tidak melihat fotonya, jadi teks itulah satu-satunya acuan wajah — dan ia bersaing dengan deskripsi adegan." : ""}
            </div>
          )}
        </TrailRow>
      )}
      {r.actual_prompt && (
        <TrailRow label="Ditulis ulang provider">
          <div style={mono}>{r.actual_prompt}</div>
          <div className="tiny muted mt1">DashScope merender prompt versi ini, bukan yang kita kirim. Kalau hasilnya melenceng, bandingkan keduanya.</div>
        </TrailRow>
      )}
      <TrailRow label="Acuan">
        {(c.ref_photos || []).length ? `${c.ref_photos.length} foto Identity Kit` : "tanpa foto Identity Kit"}
        {rq.source_image_url ? <> · foto awal: {link(rq.source_image_url, "buka")}</> : " · tanpa foto awal"}
        {rq.audio_url ? <> · audio: {link(rq.audio_url, "buka")}</> : ""}
        {(rq.extra_ref_urls || []).length ? ` · ${rq.extra_ref_urls.length} foto produk` : ""}
        {c.voice_locked ? " · suara terkunci" : ""}
      </TrailRow>
      {(rq.duration_requested || pick || c.total_seconds) ? (
        <TrailRow label="Durasi">
          {c.total_seconds
            ? `${c.total_seconds} detik total (${(c.shot_seconds || []).join(" + ")})`
            : <>diminta {rq.duration_requested} detik → {pick
                ? `dikirim ${String(pick.value)} (${pick.seconds} detik ditagih)`
                : `model tidak punya knob durasi; ditagih ${c.billed_seconds} detik, panjang klip ditentukan model`}</>}
        </TrailRow>
      ) : null}
      <TrimRow composed={c} />
      {(r.task_status || r.seed !== undefined || r.request_id) ? (
        <TrailRow label="Provider">
          {r.task_status ? `status ${r.task_status}` : ""}
          {r.seed !== undefined ? ` · seed ${r.seed}` : ""}
          {r.request_id ? ` · request ${String(r.request_id).slice(0, 8)}…` : ""}
        </TrailRow>
      ) : null}
      <TrailRow label="Waktu">
        {a.submitted_at ? new Date(a.submitted_at).toLocaleString("id-ID") : "—"}
        {a.finished_at ? ` → selesai ${new Date(a.finished_at).toLocaleString("id-ID")}` : ""}
        {a.actor ? <span className="muted"> · pelaku {String(a.actor).slice(0, 8)}…</span> : <span className="muted"> · tanpa pelaku (otomatis / MCP)</span>}
      </TrailRow>
      <details className="mt2">
        <summary className="tiny muted" style={{ cursor: "pointer" }}>JSON lengkap (termasuk body yang dikirim ke provider)</summary>
        <pre style={{ ...mono, marginTop: 6, maxHeight: 320, overflow: "auto" }}>{JSON.stringify(a, null, 2)}</pre>
      </details>
    </div>
  );
}

// ---------- Production Studio ----------
// Tiga pekerjaan yang berbeda hidup di satu layar ini, dan hanya satu yang
// sedang dikerjakan orang pada satu waktu: mengirim job baru, memotret satu
// karakter dari banyak sudut, atau melihat hasil yang sudah ada. Ditumpuk
// vertikal, riwayat job terdorong jauh ke bawah oleh dua formulir panjang —
// padahal di situlah tombol "naik kelas" dan kolom biaya berada.
//
// YANG SENGAJA TIDAK DIPISAH: pemilih Task (gambar / video / suara / talking)
// di dalam formulir Generate. Itu terlihat seperti empat tab, tapi bukan:
// mengisi "Naskah yang diucapkan" pada task Talking membuat satu submit
// mengerjakan TTS lalu lipsync sekaligus. Memberi TTS tabnya sendiri
// mengajarkan hal yang justru sudah kita hilangkan — bikin suara dulu, salin
// URL-nya, baru bikin videonya.
const STUDIO_TABS = [
  ["generate", "Generate"],
  ["sheet", "🎭 Character sheet"],
  ["riwayat", "Riwayat job"],
];
const STUDIO_HINTS = {
  generate: "Kirim satu job: gambar, video b-roll, suara, atau orang bicara (lipsync).",
  sheet: "Beberapa gambar sekaligus, satu per sudut wajah. Biaya = harga satu gambar × sudut yang dicentang.",
  riwayat: "20 job terakhir: hasil, biaya sebenarnya, jejak, dan naik kelas.",
};

// Tab dibaca dari URL supaya bisa ditautkan: layar lain menyuruh orang
// "generate dulu di Production Studio", dan tautan itu harus mendarat di
// formulirnya, bukan di tab mana pun yang terakhir dibuka.
function studioTabFromQuery(query) {
  const t = new URLSearchParams(query || "").get("tab");
  return STUDIO_TABS.some(([k]) => k === t) ? t : "generate";
}

export function Studio({ ws, refresh, tick, mode, query }) {
  const [d, reload, loadError] = useQuery(async () => {
    const [models, inf, jobs] = await Promise.all([
      supa.from("provider_models_ranked").select("*").eq("active", true).order("task"),
      supa.from("influencers").select("id,name,identity_prompt,persona").order("name"),
      supa.from("production_jobs").select("*, influencers(name)").order("created_at", { ascending: false }).limit(20),
    ]);
    return { models: unwrap(models), inf: unwrap(inf), jobs: unwrap(jobs) };
  }, [ws.id, tick]);
  // Job yang jejaknya sedang dibuka di riwayat.
  const [trail, setTrail] = useState(null);
  // Tab tidak disimpan di state komponen: URL-nya yang menentukan, titik.
  //
  // Settings memakai cara lain (state lokal + replaceState) dan karena itu
  // punya satu kelakuan yang tidak enak: menekan menu sidebar-nya saat tab
  // selain yang pertama terbuka tidak melakukan apa pun, karena hash yang
  // ditulis replaceState tidak pernah sampai ke state route. Di sini hash-nya
  // benar-benar diganti, jadi "🎬 Production Studio" di sidebar selalu
  // mengembalikan orang ke formulir Generate. Ongkosnya: tombol Back
  // memundurkan tab satu per satu — wajar untuk tab yang bisa ditautkan.
  const tab = studioTabFromQuery(query);
  const goTab = useCallback((key) => { window.location.hash = `/studio?tab=${key}`; }, []);

  // Poll job berjalan tiap 8 detik. Sengaja di sini, BUKAN di dalam tab
  // Riwayat: server tidak punya worker latar, jadi job hanya maju kalau `poll`
  // dipanggil. Ditaruh di dalam tab, job yang dikirim lalu ditinggal di tab
  // Generate akan menggantung sampai ada yang membuka tab riwayatnya.
  useEffect(() => {
    const t = setInterval(async () => {
      try {
        const r = await callGenerate({ action: "poll" });
        if (r.updated > 0) { reload(); refresh(); }
      } catch {}
    }, 8000);
    return () => clearInterval(t);
  }, [reload, refresh]);

  if (!d) return loadError ? <div className="msg-err">Gagal memuat studio: {loadError}</div> : <div className="muted">Memuat…</div>;

  // Job yang masih berjalan dihitung untuk label tab. Tanpa angka ini,
  // memisahkan riwayat ke tab lain berarti menyembunyikan satu-satunya tanda
  // bahwa sesuatu yang sudah dibayar sedang dikerjakan — orang menekan
  // Generate lagi karena mengira yang pertama tidak terkirim.
  const berjalan = d.jobs.filter((j) => j.status === "queued" || j.status === "running").length;
  const tabs = STUDIO_TABS.map(([k, label]) =>
    k === "riwayat" && berjalan ? [k, `${label} · ${berjalan} jalan`] : [k, label]);

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 800 }}>Production Studio</h1>
      <p className="muted small mb4">
        Alat satuan: satu gambar, video, atau suara per kirim. Pilih influencer agar Identity Kit-nya dipakai otomatis.
        Untuk video yang dipandu langkah demi langkah, pakai <a href="#/ugc">Video UGC</a> (bicara ke kamera)
        atau <a href="#/storyboard">Storyboard</a> (multi-shot).
      </p>
      <TabStrip current={tab} onGo={goTab} tabs={tabs} hints={STUDIO_HINTS} />
      {tab === "generate" && (
      <div className="card p6 mb4">
        <div className="bold mb3">Generate baru</div>
        <GenerateForm models={d.models} influencers={d.inf} refresh={() => { reload(); refresh(); }} mode={mode} />
        {/* Kalimat sukses di dalam formulir menyebut "riwayat job", dan sejak
            riwayat pindah ke tab lain kalimat itu jadi tanpa alamat. Jalannya
            ditaruh di sini, satu klik, tanpa mengubah formulir yang juga
            dipakai halaman influencer. */}
        <p className="tiny muted" style={{ marginTop: 10 }}>
          Hasil dan biaya sebenarnya muncul di{" "}
          <button type="button" className="btn btn2 tiny" style={{ padding: "2px 8px" }}
            onClick={() => goTab("riwayat")}>Riwayat job{berjalan ? ` · ${berjalan} jalan` : ""}</button>
        </p>
      </div>
      )}
      {tab === "sheet" && (
      <div className="card p6 mb4">
        <div className="bold mb3">🎭 Character sheet (gambar)</div>
        <CharacterSheetPanel models={d.models} influencers={d.inf} refresh={() => { reload(); refresh(); }} mode={mode} />
      </div>
      )}
      {tab === "riwayat" && (
      <div className="card p6">
        <div className="bold mb3">Riwayat job</div>
        {d.jobs.length ? (
          <table>
            <thead><tr><th></th><th>Task</th><th>Influencer</th><th>Model</th><th>Status</th><th>Biaya</th><th>Hasil</th><th></th></tr></thead>
            <tbody>
              {d.jobs.map((j) => (
                <React.Fragment key={j.id}>
                <tr>
                  {/* Pratinjau media. Tanpa ini satu-satunya cara tahu apa yang
                      dihasilkan sebuah job adalah membuka tautannya satu per
                      satu — dan job yang salah hasilnya baru ketahuan setelah
                      dibuka. */}
                  <td style={{ width: 52 }}>
                    {j.output_url ? (
                      <a href={j.output_url} target="_blank" rel="noreferrer"
                        className="thumb" style={{ width: 44, height: 44, display: "block" }}
                        title="Buka hasil">
                        {j.task === "image" ? <img src={j.output_url} alt="" />
                          : j.task === "video" || j.task === "lipsync" ? "🎬"
                          : j.task === "tts" ? "🎧" : "📄"}
                      </a>
                    ) : <span className="muted tiny">—</span>}
                  </td>
                  <td>{TYPE_LABELS[j.task]}</td>
                  <td className="muted">{j.influencers?.name || "—"}</td>
                  <td className="tiny muted">{j.model_key}</td>
                  <td>
                    <Badge tone={statusTone(j.status)}>{STATUS_LABELS[j.status]}</Badge>
                    {j.error && <div className="tiny" style={{ color: "var(--err)", maxWidth: 220 }} title={j.error}>{j.error.slice(0, 80)}</div>}
                  </td>
                  <td>{biayaJobLabel(j)}</td>
                  <td>{j.output_url ? <a href={j.output_url} target="_blank" rel="noreferrer" style={{ color: "var(--blue-strong)", fontWeight: 600 }}>Buka →</a> : "—"}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button type="button" className="btn btn2 tiny" style={{ padding: "4px 9px", marginRight: 6 }}
                      data-tip="Apa yang sebenarnya dikirim ke provider: prompt akhir, foto acuan, model, dan pesan error. Gratis."
                      onClick={() => setTrail(trail === j.id ? null : j.id)}>{trail === j.id ? "Tutup" : "Jejak"}</button>
                    {/* Tombol ini sengaja duduk di RIWAYAT, bukan di formulir
                        generate: keputusan "kurang bagus" baru bisa diambil
                        setelah hasilnya kelihatan, dan di sinilah hasilnya
                        kelihatan. */}
                    <Escalate job={j} models={d.models} onDone={() => { reload(); refresh(); }} />
                    <DeleteMedia kind="job" id={j.id} onDeleted={reload} />
                  </td>
                </tr>
                {trail === j.id && (
                  <tr><td colSpan={8} style={{ paddingTop: 0 }}><JobTrail job={j} /></td></tr>
                )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        ) : <div className="small muted">Belum ada job.</div>}
      </div>
      )}
    </div>
  );
}

// ---------- Planner ----------
// Panel penulis AI untuk satu konten: draft dulu, user review, baru simpan.
function AiDraftPanel({ item, onSaved, onClose }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [draft, setDraft] = useState(null);

  useEffect(() => {
    let alive = true;
    setBusy(true); setErr(null);
    callGenerate({ action: "write", kind: "script", content_item_id: item.id, influencer_id: item.influencer_id })
      .then((r) => { if (alive) setDraft(r.draft); })
      .catch((e) => { if (alive) setErr(e.message); })
      .finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; };
  }, [item.id, item.influencer_id]);

  async function save() {
    setBusy(true); setErr(null);
    try {
      await callGenerate({
        action: "apply_draft", content_item_id: item.id,
        hook: draft.hook, script: draft.script,
        caption: draft.caption || "",
        hashtags: draft.hashtags || [],
      });
      onSaved?.();
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }

  const tagText = (draft?.hashtags || []).map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ");

  // Modal: kolom kanban terlalu sempit untuk mereview naskah dengan nyaman.
  return (
    <div onClick={onClose}
      style={{ position: "fixed", inset: 0, background: "rgba(9,9,11,.45)", display: "flex",
        alignItems: "center", justifyContent: "center", padding: 20, zIndex: 50 }}>
      <div className="card p6" onClick={(e) => e.stopPropagation()}
        style={{ width: "100%", maxWidth: 620, maxHeight: "88vh", overflowY: "auto" }}>
        <div className="row mb1" style={{ justifyContent: "space-between" }}>
          <div className="bold">✨ Tulis dengan AI<span className="muted" style={{ fontWeight: 400 }}>{biayaNaskahLabel()}</span></div>
          <button type="button" onClick={onClose}
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--muted)", fontSize: 18 }}>×</button>
        </div>
        <p className="tiny muted mb3">Draft untuk “{item.title}” — edit dulu sesuai gayamu sebelum disimpan.</p>

        {busy && !draft && <div className="small muted">Menulis…</div>}
        {err && <div className="msg-err mb3">{err}</div>}
        {draft && (
          <>
            <label className="label">Hook</label>
            <textarea className="input mb3" rows={2}
              value={draft.hook} onChange={(e) => setDraft({ ...draft, hook: e.target.value })} />
            <label className="label">Script</label>
            <textarea className="input mb3" rows={8}
              value={draft.script} onChange={(e) => setDraft({ ...draft, script: e.target.value })} />
            {/* Caption itu yang DIBACA orang di bawah video; script yang
                DIDENGAR. Dua-duanya disimpan, dan publish memakai caption. */}
            <label className="label">Caption <span className="tiny muted">— yang tampil di bawah video, bukan naskahnya</span></label>
            <textarea className="input mb2" rows={3} maxLength={2000}
              value={draft.caption || ""} onChange={(e) => setDraft({ ...draft, caption: e.target.value })} />
            <label className="label">Hashtag</label>
            <input className="input mb1" value={tagText}
              onChange={(e) => setDraft({
                ...draft,
                hashtags: e.target.value.split(/[\s,]+/).map((h) => h.replace(/^#+/, "")).filter(Boolean),
              })} />
            <div className="tiny muted mb3">Dipisah spasi. Tanda # boleh ditulis atau tidak — disimpan tanpa tanda pagar.</div>
          </>
        )}
        <div className="row" style={{ gap: 8 }}>
          {draft && <button type="button" className="btn" disabled={busy} onClick={save}>Simpan naskah & caption</button>}
          <button type="button" className="btn btn2" onClick={onClose}>Tutup</button>
        </div>
      </div>
    </div>
  );
}

const BOARD = ["idea", "scripting", "producing", "review", "scheduled", "published"];

// Kalender bulanan: setiap konten ber-tanggal ditempatkan di sel harinya,
// dengan titik warna pillar sebagai identitas. Minggu mulai hari Senin.
const MONTH_FULL_ID = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function PlannerCalendar({ items, pillars, month, setMonth }) {
  const pillarColor = Object.fromEntries(pillars.map((p) => [p.id, p.color || "var(--brand)"]));
  const byDay = {};
  for (const it of items) if (it.scheduled_date) (byDay[it.scheduled_date] ||= []).push(it);
  const unscheduled = items.filter((it) => !it.scheduled_date && it.status !== "published").length;

  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const gridStart = new Date(first);
  gridStart.setDate(gridStart.getDate() - ((first.getDay() + 6) % 7));
  const todayIso = isoDay(new Date());
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const day = new Date(gridStart);
    day.setDate(day.getDate() + i);
    cells.push(day);
  }
  // Buang baris terakhir jika seluruhnya bulan berikutnya
  const rows = [];
  for (let r = 0; r < 6; r++) {
    const week = cells.slice(r * 7, r * 7 + 7);
    if (r > 0 && week.every((d) => d.getMonth() !== month.getMonth())) break;
    rows.push(week);
  }
  const shift = (n) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));

  return (
    <div className="card p4">
      <div className="row mb3" style={{ justifyContent: "space-between" }}>
        <div className="bold">{MONTH_FULL_ID[month.getMonth()]} {month.getFullYear()}</div>
        <div className="row" style={{ gap: 6 }}>
          <button type="button" className="btn btn2" style={{ fontSize: 12, padding: "4px 10px" }} onClick={() => shift(-1)}>←</button>
          <button type="button" className="btn btn2" style={{ fontSize: 12, padding: "4px 10px" }} onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>Hari ini</button>
          <button type="button" className="btn btn2" style={{ fontSize: 12, padding: "4px 10px" }} onClick={() => shift(1)}>→</button>
        </div>
      </div>
      <div className="grid" style={{ gridTemplateColumns: "repeat(7,1fr)", gap: 4 }}>
        {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((h) => (
          <div key={h} className="tiny bold muted" style={{ textAlign: "center", textTransform: "uppercase" }}>{h}</div>
        ))}
        {rows.flat().map((day) => {
          const iso = isoDay(day);
          const inMonth = day.getMonth() === month.getMonth();
          const dayItems = byDay[iso] || [];
          return (
            <div key={iso} style={{
              minHeight: 88, borderRadius: 8, padding: 4,
              border: "1px solid var(--border)",
              background: inMonth ? "#fff" : "var(--subtle)",
              opacity: inMonth ? 1 : 0.55,
            }}>
              <div className="tiny" style={{
                fontWeight: iso === todayIso ? 800 : 500,
                color: iso === todayIso ? "var(--brand)" : "var(--muted)",
                marginBottom: 2,
              }}>{day.getDate()}{iso === todayIso ? " · hari ini" : ""}</div>
              {dayItems.map((it) => (
                <div key={it.id} className="tiny row" title={`${it.title} — ${it.influencers?.name || "tanpa influencer"} · ${STATUS_LABELS[it.status]}${it.platform ? ` · ${it.platform}` : ""}${it.funnel_stage ? ` · tujuan ${labelTujuan(it.funnel_stage)}` : ""}`}
                  style={{
                    gap: 4, alignItems: "center", borderRadius: 6, padding: "2px 4px", marginBottom: 2,
                    background: it.status === "published" ? "var(--ok-soft)" : "var(--brand-soft)",
                  }}>
                  <span style={{ width: 7, height: 7, borderRadius: 99, flexShrink: 0, background: pillarColor[it.pillar_id] || "var(--dim)" }} />
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textDecoration: it.status === "published" ? "line-through" : "none" }}>{it.title}</span>
                  <PilTujuan v={it.funnel_stage} kecil />
                  {it.status === "published" && <span style={{ color: "var(--ok)", flexShrink: 0 }}>✓</span>}
                </div>
              ))}
            </div>
          );
        })}
      </div>
      <div className="tiny muted mt2">● warna titik = pillar konten; label Kenalan · Percaya · Beli = tujuan kontennya. {unscheduled > 0 ? `${unscheduled} konten aktif belum punya tanggal — atur lewat papan atau form di atas.` : "Semua konten aktif sudah terjadwal."}</div>
    </div>
  );
}
// ---------- Wizard rencana konten ----------
// Warna pillar otomatis: dipilih supaya tetap terbaca sebagai teks di badge
// terang dan cukup beda satu sama lain (termasuk untuk mata CVD).
// Warna pillar DISIMPAN ke database sebagai `pillar.color`, jadi ini data —
// bukan style. Harus hex literal: `var(--…)` kehilangan artinya begitu
// nilainya keluar dari konteks CSS app (ekspor, laporan, klien lain).
// Enam hue yang saling terbedakan, diselaraskan dengan palet merek.
export const PLAN_COLORS = ["#7c3aed", "#2563eb", "#ea580c", "#0f7b56", "#b0308f", "#b45309"];

// Slot hari per minggu untuk tiap frekuensi. Sengaja tidak beruntun agar ada
// jeda produksi, dan menyisakan akhir pekan hanya saat frekuensinya memang tinggi.
// 0 = Senin … 6 = Minggu.
const WEEK_SLOTS = {
  1: [2], 2: [1, 4], 3: [0, 2, 4], 4: [0, 2, 4, 6],
  5: [0, 1, 2, 4, 6], 6: [0, 1, 2, 3, 4, 6], 7: [0, 1, 2, 3, 4, 5, 6],
};
const HARI_SENIN = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const hariSenin = (d) => (d.getDay() + 6) % 7;            // Minggu(0) → 6

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Tanggal KOSONG yang akan diisi wizard. Dihitung di sini, bukan oleh model:
// model bahasa sering salah memasangkan tanggal dengan hari, dan di sini satu
// tanggal yang meleset berarti menimpa konten yang sudah ada. Server menerima
// daftar ini (`dates`), menyaringnya sekali lagi, dan menempelkan satu ide
// per tanggal.
//
// Aturan (spek §3.5 no. 4 belum diputuskan pemilik; sementara "hanya tanggal
// kosong", tertulis di layar):
// - Periode = `weeks` blok 7 hari mulai HARI INI, bukan Senin–Minggu, supaya
//   rencana yang dibuat Kamis tidak kehilangan separuh minggu pertamanya.
// - Tanggal yang sudah berisi konten tidak disentuh, dan ikut dihitung dalam
//   frekuensi minggu itu: 4× per minggu dengan 1 konten yang sudah ada = 3
//   ide baru. Tanpa itu "isi sebulan" dua kali berturut-turut melipatgandakan
//   frekuensi yang dipilih orangnya.
// - Hari istirahat tidak pernah diisi. Kalau hari yang biasanya dipakai
//   frekuensi itu (WEEK_SLOTS) libur atau terisi, diganti hari lain yang
//   kosong di minggu yang sama.
// - Maksimal 40 tanggal, sama dengan batas server.
function tanggalKosong({ weeks, perWeek, daysOff, occupied, from = new Date() }) {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const libur = new Set(daysOff);
  const slotFrek = WEEK_SLOTS[perWeek] || WEEK_SLOTS[4];
  const urutan = [...slotFrek, ...[0, 1, 2, 3, 4, 5, 6].filter((h) => !slotFrek.includes(h))];
  const out = [];
  for (let w = 0; w < weeks; w++) {
    const hari = [];
    for (let k = 0; k < 7; k++) { const d = new Date(start); d.setDate(start.getDate() + w * 7 + k); hari.push(d); }
    const sudahAda = hari.filter((d) => occupied.has(ymd(d))).length;
    const kuota = Math.max(perWeek - sudahAda, 0);
    const pilih = hari
      .filter((d) => !libur.has(hariSenin(d)) && !occupied.has(ymd(d)))
      .sort((x, y) => urutan.indexOf(hariSenin(x)) - urutan.indexOf(hariSenin(y)))
      .slice(0, kuota)
      .sort((x, y) => x - y);
    out.push(...pilih.map(ymd));
  }
  return out.slice(0, 40);
}

function PlanWizard({ ws, influencers, pillars, items, onClose, onSaved }) {
  const [step, setStep] = useState(1);
  const [brief, setBrief] = useState({
    influencer_id: influencers[0]?.id || "", weeks: 4, per_week: 4,
    platform: "tiktok", focus: "", make_pillars: pillars.length === 0,
    // Tidak ada hari istirahat bawaan: berapa hari libur adalah keputusan
    // orangnya (dan pemilik produk belum menetapkan default apa pun).
    days_off: [],
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [plan, setPlan] = useState(null);      // { pillars:[{name,target_ratio,why,color}], series, items:[{…,date,funnel_stage,_on}] }
  const [ritme, setRitme] = useState(null);    // funnel_ratio dari blueprint influencer terpilih, kalau ada

  // Ritme Kenalan/Percaya/Beli dari Arah Konten, hanya untuk ditampilkan —
  // server membacanya sendiri lewat blokBlueprint. Gagal = tidak ditampilkan
  // (influencer tanpa blueprint, atau migrasi 0060 belum diterapkan).
  useEffect(() => {
    let batal = false;
    setRitme(null);
    if (!brief.influencer_id) return undefined;
    supa.from("brand_blueprints").select("blueprint").eq("influencer_id", brief.influencer_id).maybeSingle()
      .then(({ data }) => {
        const fr = data?.blueprint?.funnel_ratio;
        if (!batal && fr && [fr.tofu, fr.mofu, fr.bofu].some((x) => Number(x) > 0)) setRitme(fr);
      }, () => {});
    return () => { batal = true; };
  }, [brief.influencer_id]);

  // Tanggal terisi: konten influencer yang sama (atau semua konten kalau
  // tanpa influencer). Konten influencer lain tidak menutup tanggal — dua
  // tokoh boleh tayang di hari yang sama.
  const periodeAwal = ymd(new Date());
  const terisi = new Set((items || [])
    .filter((it) => it.scheduled_date && (!brief.influencer_id || it.influencer_id === brief.influencer_id))
    .map((it) => it.scheduled_date));
  const slots = tanggalKosong({ weeks: brief.weeks, perWeek: brief.per_week, daysOff: brief.days_off, occupied: terisi });
  const periodeAkhir = (() => { const d = new Date(); d.setDate(d.getDate() + brief.weeks * 7 - 1); return ymd(d); })();
  const terisiDiPeriode = [...terisi].filter((t) => t >= periodeAwal && t <= periodeAkhir).sort();
  const total = slots.length;

  function toggleLibur(h) {
    setBrief((b) => ({ ...b, days_off: b.days_off.includes(h) ? b.days_off.filter((x) => x !== h) : [...b.days_off, h].sort() }));
  }

  async function generate() {
    setBusy(true); setErr(null);
    try {
      const r = await callGenerate({
        action: "write", kind: "plan",
        influencer_id: brief.influencer_id || null,
        weeks: brief.weeks, per_week: brief.per_week, platform: brief.platform,
        focus: brief.focus, make_pillars: brief.make_pillars,
        pillars: pillars.map((p) => p.name),
        days_off: brief.days_off, occupied_dates: terisiDiPeriode,
        dates: slots, start_date: periodeAwal,
      });
      const p = r.plan || {};
      // Server menempelkan `date` per ide. Server versi lama tidak — saat itu
      // ide dipasangkan ke tanggal kosong berurutan, dan sisanya tanpa tanggal.
      setPlan({
        series: p.series || [],
        pillars: (p.pillars || []).map((x, i) => ({ ...x, color: PLAN_COLORS[i % PLAN_COLORS.length] })),
        items: (p.items || []).map((it, i) => ({
          ...it, date: it.date || slots[i] || "", funnel_stage: it.funnel_stage || "", _on: true,
        })),
      });
      setStep(2);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }

  function patchItem(i, patch) {
    setPlan((p) => ({ ...p, items: p.items.map((it, k) => (k === i ? { ...it, ...patch } : it)) }));
  }

  const chosen = plan ? plan.items.filter((it) => it._on) : [];
  // Semua nama pillar yang bisa dipakai: yang sudah ada di workspace + usulan baru.
  const pillarNames = plan
    ? [...new Set([...pillars.map((p) => p.name), ...plan.pillars.map((p) => p.name)])]
    : [];
  const ratioSum = plan ? plan.pillars.reduce((s, p) => s + Number(p.target_ratio || 0), 0) : 0;

  // Sebaran nyata vs target — inilah yang bikin kolom "Target %" berhenti jadi hiasan.
  const mix = pillarNames.map((name) => {
    const n = chosen.filter((it) => it.pillar === name).length;
    const target = plan.pillars.find((p) => p.name === name)?.target_ratio
      ?? pillars.find((p) => p.name === name)?.target_ratio ?? null;
    return {
      name, n,
      actual: chosen.length ? Math.round((n / chosen.length) * 100) : 0,
      target: target === null ? null : Number(target),
      color: plan.pillars.find((p) => p.name === name)?.color
        || pillars.find((p) => p.name === name)?.color || "var(--muted)",
    };
  }).filter((m) => m.n > 0 || m.target !== null);

  async function save() {
    setBusy(true); setErr(null);
    try {
      const byName = Object.fromEntries(pillars.map((p) => [p.name.toLowerCase(), p.id]));
      const fresh = plan.pillars.filter((p) => !byName[p.name.toLowerCase()]);
      if (fresh.length) {
        const { data, error } = await supa.from("content_pillars").insert(fresh.map((p) => ({
          workspace_id: ws.id, name: p.name, target_ratio: p.target_ratio,
          color: p.color, influencer_id: brief.influencer_id || null,
        }))).select("id,name");
        if (error) throw new Error(error.message);
        for (const row of data || []) byName[row.name.toLowerCase()] = row.id;
      }
      const rows = chosen.map((it) => ({
        workspace_id: ws.id, title: it.title,
        influencer_id: brief.influencer_id || null,
        pillar_id: byName[(it.pillar || "").toLowerCase()] || null,
        content_type: it.content_type, platform: brief.platform,
        scheduled_date: it.date || null, hook: it.hook, status: "idea",
        funnel_stage: it.funnel_stage || null,
      }));
      if (!rows.length) throw new Error("Tidak ada item yang dicentang.");
      const { error: e2 } = await supa.from("content_items").insert(rows);
      if (e2) throw new Error(e2.message);
      onSaved(rows.length, fresh.length);
    } catch (e) { setErr(e.message); setBusy(false); }
  }

  return (
    <div onClick={onClose}
      style={{ position: "fixed", inset: 0, background: "rgba(9,9,11,.45)", display: "flex",
        alignItems: "center", justifyContent: "center", padding: 20, zIndex: 50 }}>
      <div className="card p6" onClick={(e) => e.stopPropagation()}
        style={{ width: "100%", maxWidth: step === 1 ? 640 : 980, maxHeight: "90vh", overflowY: "auto" }}>
        <div className="row mb1" style={{ justifyContent: "space-between" }}>
          <div className="bold">✨ Rencanakan sebulan dengan AI<span className="muted" style={{ fontWeight: 400 }}>{biayaNaskahLabel()}</span></div>
          <button type="button" onClick={onClose}
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--muted)", fontSize: 18 }}>×</button>
        </div>

        {step === 1 && (
          <>
            <p className="tiny muted mb3">
              Jawab 4 hal, AI menyusun content pillar + {total} ide beserta hook dan tanggalnya.
              Semuanya bisa kamu ubah atau buang sebelum disimpan.
            </p>
            <div className="grid mb3" style={{ gridTemplateColumns: "1fr 1fr" }}>
              <div><label className="label">Influencer</label>
                <select className="input" value={brief.influencer_id}
                  onChange={(e) => setBrief({ ...brief, influencer_id: e.target.value })}>
                  <option value="">— tanpa influencer —</option>
                  {influencers.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                </select>
              </div>
              <div><label className="label">Platform utama</label>
                <select className="input" value={brief.platform}
                  onChange={(e) => setBrief({ ...brief, platform: e.target.value })}>
                  <option value="tiktok">TikTok</option>
                  <option value="instagram">Instagram Reels</option>
                  <option value="youtube">YouTube Shorts</option>
                </select>
              </div>
              <div><label className="label">Periode</label>
                <select className="input" value={brief.weeks}
                  onChange={(e) => setBrief({ ...brief, weeks: Number(e.target.value) })}>
                  <option value={2}>2 minggu</option><option value={4}>4 minggu (sebulan)</option>
                  <option value={6}>6 minggu</option><option value={8}>8 minggu</option>
                </select>
              </div>
              <div><label className="label">Frekuensi</label>
                <select className="input" value={brief.per_week}
                  onChange={(e) => setBrief({ ...brief, per_week: Number(e.target.value) })}>
                  {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n}× per minggu</option>)}
                </select>
              </div>
            </div>
            <label className="label">Hari istirahat<Info tip="Hari yang tidak pernah diisi ide. Kalau hari yang biasanya dipakai jatuh di hari istirahat, AI memakai hari lain yang kosong di minggu yang sama." /></label>
            <div className="row mb2" style={{ gap: 12, flexWrap: "wrap" }}>
              {HARI_SENIN.map((h, i) => (
                <label key={h} className="row small" style={{ gap: 4, cursor: "pointer" }}>
                  <input type="checkbox" checked={brief.days_off.includes(i)} onChange={() => toggleLibur(i)} /> {h}
                </label>
              ))}
            </div>
            <p className="small mb1"><b>Hanya tanggal yang masih kosong yang diisi; yang sudah ada tidak disentuh.</b></p>
            <p className="tiny muted mb3">
              {total
                ? `${total} tanggal kosong antara ${periodeAwal} dan ${periodeAkhir} akan diisi.`
                : `Tidak ada tanggal kosong antara ${periodeAwal} dan ${periodeAkhir}.`}
              {terisiDiPeriode.length > 0 && ` ${terisiDiPeriode.length} tanggal sudah berisi konten${brief.influencer_id ? " influencer ini" : ""} dan ikut dihitung dalam frekuensi per minggu.`}
            </p>
            {ritme && (
              <p className="tiny mb3">
                Ritme dari Arah Konten: {Number(ritme.tofu) || 0} Kenalan · {Number(ritme.mofu) || 0} Percaya · {Number(ritme.bofu) || 0} Beli per minggu
                <Info tip="Tujuan ide tiap minggu dibagi dengan perbandingan ini. Kalau frekuensimu berbeda dari jumlahnya, perbandingannya yang dipertahankan. Ubah ritmenya di Arah Konten → Blueprint." />
              </p>
            )}
            <label className="label">Fokus periode ini (opsional)</label>
            <input className="input mb1" value={brief.focus}
              onChange={(e) => setBrief({ ...brief, focus: e.target.value })}
              placeholder="mis. launching serum baru, atau: naikkan awareness sebelum Ramadan" />
            <p className="tiny muted mb3">Kosongkan kalau belum ada tema khusus — AI akan pakai niche influencer-nya.</p>
            {pillars.length > 0 && (
              <label className="row small mb3" style={{ gap: 8, cursor: "pointer" }}>
                <input type="checkbox" checked={brief.make_pillars}
                  onChange={(e) => setBrief({ ...brief, make_pillars: e.target.checked })} />
                Usulkan pillar baru (kalau tidak dicentang, AI memakai {pillars.length} pillar yang sudah ada)
              </label>
            )}
            <div className="card p4 mb3" style={{ background: "var(--subtle)" }}>
              <div className="tiny bold mb1">Yang akan dijaga AI</div>
              <ul className="tiny muted" style={{ margin: "0 0 0 16px" }}>
                <li>Pillar jualan dibatasi maksimal 20% — sisanya edukasi/hiburan</li>
                <li>2-3 format berulang bernama, jatuh di hari yang sama tiap minggu</li>
                <li>Tipe konten divariasikan, tidak 100% talking head</li>
                <li>Sebaran pillar mengikuti target %, dan ditampilkan sebelum disimpan</li>
                <li>{ritme ? "Tujuan Kenalan · Percaya · Beli tiap minggu mengikuti ritme di Arah Konten" : "Tiap ide diberi tujuan Kenalan · Percaya · Beli (belum ada ritme di Arah Konten, jadi AI yang menimbang campurannya)"}</li>
                <li>Hanya ide dan hook — naskah ditulis nanti per ide, supaya sebulan tetap satu kali panggilan</li>
              </ul>
            </div>
            {err && <div className="msg-err mb3">{err}</div>}
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="btn" disabled={busy || !total} onClick={generate}>
                {busy ? `Menyusun ${total} ide…` : `Susun rencana (${total} ide)`}
              </button>
              <button type="button" className="btn btn2" onClick={onClose}>Batal</button>
            </div>
            <p className="tiny muted mt2">Butuh API key penulis AI (Qwen/Kimi) di Settings → Penulis AI.</p>
          </>
        )}

        {step === 2 && plan && (
          <>
            <p className="tiny muted mb3">
              {chosen.length} dari {plan.items.length} ide akan disimpan sebagai kartu “Ide” di papan.
              Hilangkan centang yang tidak kamu suka, atau edit judul & tanggalnya langsung di tabel.
            </p>

            {plan.pillars.length > 0 && (
              <div className="card p4 mb3" style={{ background: "var(--subtle)" }}>
                <div className="row mb2" style={{ justifyContent: "space-between" }}>
                  <span className="label" style={{ margin: 0 }}>Pillar baru yang akan dibuat</span>
                  <span className="tiny" style={{ color: ratioSum === 100 ? "var(--muted)" : "var(--warn)", fontWeight: 700 }}>
                    Total {ratioSum}%{ratioSum === 100 ? "" : " — idealnya 100%"}
                  </span>
                </div>
                {plan.pillars.map((p, i) => (
                  <div key={i} className="row mb2" style={{ gap: 8 }}>
                    <input type="color" className="input" style={{ width: 44, height: 34, padding: 2 }} value={p.color}
                      onChange={(e) => setPlan({ ...plan, pillars: plan.pillars.map((x, k) => k === i ? { ...x, color: e.target.value } : x) })} />
                    <input className="input" style={{ flex: 1 }} value={p.name}
                      onChange={(e) => setPlan({ ...plan, pillars: plan.pillars.map((x, k) => k === i ? { ...x, name: e.target.value } : x) })} />
                    <input type="number" min={0} max={100} className="input" style={{ width: 80 }} value={p.target_ratio}
                      onChange={(e) => setPlan({ ...plan, pillars: plan.pillars.map((x, k) => k === i ? { ...x, target_ratio: Number(e.target.value) } : x) })} />
                    <span className="tiny muted" style={{ flex: 2 }}>{p.why}</span>
                  </div>
                ))}
              </div>
            )}

            {plan.series.length > 0 && (
              <div className="card p4 mb3" style={{ background: "var(--subtle)" }}>
                <div className="label" style={{ margin: "0 0 6px" }}>Format berulang</div>
                {plan.series.map((s, i) => (
                  <div key={i} className="tiny mb1"><b>{s.name}</b> <span className="muted">— {s.format}</span></div>
                ))}
              </div>
            )}

            {chosen.some((it) => it.funnel_stage) && (
              <p className="small mb3" style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                Tujuan ide yang dicentang:
                {TUJUAN.map(([k, l]) => {
                  const n = chosen.filter((it) => it.funnel_stage === k).length;
                  return n ? <span key={k}><PilTujuan v={k} /> <span className="tiny muted">×{n}</span></span> : null;
                })}
                {ritme && <span className="tiny muted">— ritme Arah Konten {Number(ritme.tofu) || 0} · {Number(ritme.mofu) || 0} · {Number(ritme.bofu) || 0} per minggu</span>}
              </p>
            )}

            {mix.length > 0 && (
              <div className="card p4 mb3" style={{ background: "var(--subtle)" }}>
                <div className="label" style={{ margin: "0 0 6px" }}>Sebaran nyata vs target</div>
                {mix.map((m) => (
                  <div key={m.name} className="row mb1" style={{ gap: 8 }}>
                    <span className="tiny" style={{ width: 130, flexShrink: 0 }}>{m.name}</span>
                    <span style={{ flex: 1, height: 10, background: "var(--border)", borderRadius: 99, position: "relative" }}>
                      <span style={{ display: "block", width: `${m.actual}%`, height: "100%", background: m.color, borderRadius: 99 }} />
                      {m.target !== null && (
                        <span title={`Target ${m.target}%`} style={{
                          position: "absolute", left: `${m.target}%`, top: -3, width: 2, height: 16, background: "var(--ink-2)",
                        }} />
                      )}
                    </span>
                    <span className="tiny muted" style={{ width: 96, flexShrink: 0, textAlign: "right" }}>
                      {m.n} item · {m.actual}%{m.target !== null ? ` / ${m.target}%` : ""}
                    </span>
                  </div>
                ))}
                <p className="tiny muted mt2">Garis gelap = target pillar. Batang = porsi nyata dari ide yang kamu centang.</p>
              </div>
            )}

            <div style={{ maxHeight: "38vh", overflowY: "auto" }}>
              <table>
                <thead><tr><th style={{ width: 28 }}></th><th style={{ width: 120 }}>Tanggal</th><th>Judul & hook</th><th style={{ width: 150 }}>Pillar</th><th style={{ width: 110 }}>Tujuan</th><th style={{ width: 110 }}>Tipe</th></tr></thead>
                <tbody>
                  {plan.items.map((it, i) => (
                    <tr key={i} style={{ opacity: it._on ? 1 : 0.45 }}>
                      <td><input type="checkbox" checked={it._on} onChange={(e) => patchItem(i, { _on: e.target.checked })} /></td>
                      <td><input type="date" className="input" style={{ fontSize: 11, padding: "3px 6px" }}
                        value={it.date} onChange={(e) => patchItem(i, { date: e.target.value })} /></td>
                      <td>
                        <input className="input" style={{ fontSize: 12, padding: "4px 8px" }}
                          value={it.title} onChange={(e) => patchItem(i, { title: e.target.value })} />
                        <div className="tiny muted mt1">
                          {it.series && <b style={{ color: "var(--brand)" }}>{it.series} · </b>}{it.hook}
                        </div>
                      </td>
                      <td>
                        <select className="input" style={{ fontSize: 11, padding: "3px 6px" }}
                          value={it.pillar} onChange={(e) => patchItem(i, { pillar: e.target.value })}>
                          <option value="">—</option>
                          {pillarNames.map((n) => <option key={n} value={n}>{n}</option>)}
                        </select>
                      </td>
                      <td>
                        <select className="input" style={{ fontSize: 11, padding: "3px 6px" }}
                          value={it.funnel_stage || ""} onChange={(e) => patchItem(i, { funnel_stage: e.target.value })}>
                          <option value="">—</option>
                          {TUJUAN.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                        </select>
                      </td>
                      <td>
                        <select className="input" style={{ fontSize: 11, padding: "3px 6px" }}
                          value={it.content_type} onChange={(e) => patchItem(i, { content_type: e.target.value })}>
                          <option value="talking">Talking</option><option value="broll">B-Roll</option>
                          <option value="photo">Foto</option><option value="carousel">Carousel</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {err && <div className="msg-err mt3">{err}</div>}
            <div className="row mt3" style={{ gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn" disabled={busy || !chosen.length} onClick={save}>
                {busy ? "Menyimpan…" : `Simpan ${chosen.length} ide ke planner`}
              </button>
              <button type="button" className="btn btn2" disabled={busy} onClick={generate}>↻ Susun ulang</button>
              <button type="button" className="btn btn2" onClick={() => setStep(1)}>← Ubah brief</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function Planner({ ws, refresh, tick }) {
  const [d, reload, loadError] = useQuery(async () => {
    const [pillars, items, inf, connRes, jobs, assets] = await Promise.all([
      supa.from("content_pillars").select("*, influencers(name)").order("created_at"),
      supa.from("content_items").select("*, influencers(name)").order("scheduled_date", { ascending: true }),
      supa.from("influencers").select("id,name").order("name"),
      // Selama koneksi sosial dimatikan, edge function-nya tidak dipanggil sama
      // sekali: daftar kosong membuat tombol Publish tidak muncul.
      KONEKSI_SOSIAL_AKTIF
        ? callSocial({ action: "list_connections" }).catch(() => ({ connections: [] }))
        : Promise.resolve({ connections: [] }),
      supa.from("publish_jobs").select("*, content_items(title)").order("created_at", { ascending: false }).limit(20),
      // Media kandidat untuk layar publish. Diambil di sini supaya form publish
      // bisa menunjukkan file mana yang akan diposting — sebelumnya server yang
      // menebak, dan tebakannya tidak pernah terlihat oleh siapa pun.
      supa.from("assets").select("id,name,kind,influencer_id,content_item_id,created_at")
        .in("kind", ["image", "video"]).order("created_at", { ascending: false }).limit(200),
    ]);
    const conns = connRes.connections || [];
    const connById = Object.fromEntries(conns.map((c) => [c.id, c]));
    const jobsRaw = unwrap(jobs) || [];
    return {
      pillars: unwrap(pillars), items: unwrap(items), inf: unwrap(inf), conns, assets: unwrap(assets),
      jobs: jobsRaw.map((j) => ({ ...j, _connAccountName: connById[j.connection_id]?.external_account_name || null })),
    };
  }, [ws.id, tick]);
  const [err, setErr] = useState(null);
  const [publishOpenId, setPublishOpenId] = useState(null);
  const [publishBusy, setPublishBusy] = useState(false);
  const [publishMsg, setPublishMsg] = useState(null);
  const [view, setView] = useState("board");
  const [aiDraftId, setAiDraftId] = useState(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [planMsg, setPlanMsg] = useState(null);
  const [calMonth, setCalMonth] = useState(() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1); });
  if (!d) return loadError ? <div className="msg-err">Gagal memuat planner: {loadError}</div> : <div className="muted">Memuat…</div>;

  async function doPublish(e, item) {
    e.preventDefault();
    const f = new FormData(e.target);
    const connectionId = f.get("connection_id");
    if (!connectionId) { setPublishMsg("Pilih akun tujuan dulu."); return; }
    if (f.get("ai_disclosure") !== "on") { setPublishMsg("AI-disclosure wajib dicentang sebelum publish."); return; }
    setPublishBusy(true); setPublishMsg(null);
    try {
      const r = await callSocial({
        action: "publish",
        content_item_id: item.id,
        connection_id: connectionId,
        asset_id: f.get("asset_id") || null,
        compliance: {
          title: f.get("title") || item.title,
          privacy: f.get("privacy") || "SELF_ONLY",
          allow_comment: f.get("allow_comment") === "on",
          allow_duet: f.get("allow_duet") === "on",
          allow_stitch: f.get("allow_stitch") === "on",
          is_branded_content: f.get("is_branded_content") === "on",
          ai_disclosure: true,
        },
      });
      setPublishMsg(r.ok !== false
        ? `Publish ${r.status === "succeeded" ? "berhasil" : "diproses"} (job ${String(r.job_id || "").slice(0, 8)}).`
        : `Publish gagal: ${r.error}`);
      setPublishOpenId(null);
      reload(); refresh();
    } catch (e2) { setPublishMsg(e2.message); }
    setPublishBusy(false);
  }

  async function addPillar(e) {
    e.preventDefault(); setErr(null); const f = new FormData(e.target);
    const ratio = Number(f.get("target_ratio") || 25);
    if (!Number.isFinite(ratio) || ratio < 0 || ratio > 100) {
      setErr("Target % harus antara 0-100."); return;
    }
    const { error } = await supa.from("content_pillars").insert({
      workspace_id: ws.id, name: f.get("name"),
      influencer_id: f.get("influencer_id") || null,
      target_ratio: ratio, color: f.get("color"),
    });
    if (error) { setErr(error.message); return; }
    e.target.reset(); reload();
  }
  async function addItem(e) {
    e.preventDefault(); setErr(null); const f = new FormData(e.target);
    const scheduledDate = f.get("scheduled_date") || null;
    const { data: inserted, error } = await supa.from("content_items").insert({
      workspace_id: ws.id, title: f.get("title"),
      influencer_id: f.get("influencer_id") || null, pillar_id: f.get("pillar_id") || null,
      content_type: f.get("content_type"), platform: f.get("platform"),
      scheduled_date: scheduledDate,
      hook: f.get("hook"), script: f.get("script"),
      caption: f.get("caption") || null,
    }).select("id").single();
    if (error) { setErr(error.message); return; }
    e.target.reset(); reload(); refresh();
    // Best-effort Google Calendar reminder — silently ignore "not connected"/no-op
    // errors so this never blocks the planner if Ron hasn't set up the calendar yet.
    if (scheduledDate && inserted?.id) {
      callCalendar({ action: "sync_item", content_item_id: inserted.id }).catch(() => {});
    }
  }
  // Tujuan ditulis langsung ke baris (RLS anggota workspace mengizinkan);
  // Laporan "Per pilar & tujuan" membaca kolom yang sama.
  async function setTujuan(id, funnel_stage) {
    const { error } = await supa.from("content_items").update({ funnel_stage: funnel_stage || null }).eq("id", id);
    if (error) { setErr(error.message); return; }
    reload();
  }
  async function setStatus(id, status) {
    const { error } = await supa.from("content_items").update({ status }).eq("id", id);
    if (error) { setErr(error.message); return; }
    reload();
    if (status === "scheduled") {
      callCalendar({ action: "sync_item", content_item_id: id }).catch(() => {});
    }
  }

  return (
    <div>
      <div className="row mb4" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800 }}>Content Planner</h1>
          <p className="muted small mt1">Content pillars → ide → produksi → publish. Konten AI wajib berlabel disclosure saat diunggah.</p>
          {/* Jalur yang menulis naskah tanpa memotong saldo: server MCP tidak
              pernah memanggil chat() — Claude menulis sendiri lalu menyimpan
              lewat update_content (lihat supabase/functions/mcp/index.ts). */}
          <p className="tiny muted mt1">
            Punya Claude? Ia bisa menulis ide dan naskah lalu menyimpannya langsung ke sini, tanpa memotong saldo
            penulis AI — <a href="#/settings?tab=koneksi">hubungkan di Settings → Koneksi</a>.
          </p>
        </div>
        <button type="button" className="btn" style={{ flexShrink: 0 }} onClick={() => setPlanOpen(true)}
          data-tip={`Isi brief sekali, AI menyusun jadwal beberapa minggu; kamu memilih ide mana yang disimpan. ${TIP_PENULIS_AI}`}>
          ✨ Rencanakan sebulan dengan AI{biayaNaskahLabel()}
        </button>
      </div>
      {err && <div className="msg-err mb3">{err}</div>}
      {planMsg && <div className="msg-ok mb3">{planMsg}</div>}
      {!d.items.length && (
        <div className="card p6 mb4" style={{ background: "var(--brand-soft)", borderColor: "var(--brand-line)" }}>
          <div className="bold mb1">Papan masih kosong</div>
          <p className="small muted mb3">
            Mengisi sebulan konten lewat formulir di bawah berarti ratusan isian manual. Wizard AI menyusun
            content pillar, ide, hook, dan tanggalnya sekaligus — kamu tinggal buang yang tidak cocok.
          </p>
          <button type="button" className="btn" onClick={() => setPlanOpen(true)}>✨ Susun rencana pertama{biayaNaskahLabel()}</button>
        </div>
      )}
      {publishMsg && <div className={publishMsg.startsWith("Publish gagal") ? "msg-err mb3" : "msg-ok mb3"}>{publishMsg}</div>}

      {planOpen && (
        <PlanWizard ws={ws} influencers={d.inf} pillars={d.pillars} items={d.items}
          onClose={() => setPlanOpen(false)}
          onSaved={(nItems, nPillars) => {
            setPlanOpen(false);
            setPlanMsg(`${nItems} ide masuk ke papan${nPillars ? ` dan ${nPillars} pillar baru dibuat` : ""}. Geser kartu ke "Terjadwal" untuk mengirim reminder ke Google Calendar.`);
            reload(); refresh();
          }} />
      )}

      <div className="card p6 mb4">
        <div className="bold mb2">Content Pillars<Info tip="Tema besar konten beserta target persen. Laporan membandingkan porsi nyata dengan target ini." /></div>
        <div className="row mb3" style={{ flexWrap: "wrap", gap: 8 }}>
          {d.pillars.map((p) => (
            <span key={p.id} className="badge" style={{ background: `${p.color}22`, color: p.color }}>
              {p.name} · {p.target_ratio}%{p.influencers?.name ? ` · ${p.influencers.name}` : ""}
            </span>
          ))}
          {!d.pillars.length && <span className="small muted">Belum ada pillar.</span>}
        </div>
        <form onSubmit={addPillar} className="row" style={{ flexWrap: "wrap", alignItems: "flex-end", gap: 10 }}>
          <div><label className="label">Nama pillar</label><input name="name" className="input" required placeholder="mis. Edukasi" /></div>
          <div><label className="label">Influencer</label>
            <select name="influencer_id" className="input" defaultValue=""><option value="">Semua</option>
              {d.inf.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></div>
          <div style={{ width: 90 }}><label className="label">Target %</label><input name="target_ratio" type="number" min={0} max={100} className="input" defaultValue={25} /></div>
          <div><label className="label">Warna</label><input name="color" type="color" className="input" defaultValue="var(--brand)" style={{ height: 38, width: 60 }} /></div>
          <button className="btn">Tambah</button>
        </form>
      </div>

      <div className="card p6 mb4">
        <div className="bold mb3">Rencanakan konten</div>
        <form onSubmit={addItem} className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10 }}>
          <div style={{ gridColumn: "span 2" }}><label className="label">Judul / ide *</label><input name="title" className="input" required placeholder="mis. 3 kesalahan skincare pemula" /></div>
          <div><label className="label">Influencer</label>
            <select name="influencer_id" className="input" defaultValue=""><option value="">—</option>
              {d.inf.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></div>
          <div><label className="label">Pillar</label>
            <select name="pillar_id" className="input" defaultValue=""><option value="">—</option>
              {d.pillars.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          <div><label className="label">Tipe</label>
            <select name="content_type" className="input">
              <option value="talking">Talking Video</option><option value="broll">B-Roll</option>
              <option value="photo">Foto</option><option value="carousel">Carousel</option></select></div>
          <div><label className="label">Platform</label>
            <select name="platform" className="input">
              <option value="tiktok">TikTok</option><option value="instagram">Instagram</option><option value="youtube">YouTube Shorts</option></select></div>
          <div><label className="label">Tanggal</label><input name="scheduled_date" type="date" className="input" /></div>
          <div style={{ gridColumn: "span 2" }}><label className="label">Hook<Info tip="Kalimat pembuka, 1–3 detik pertama. Penentu orang berhenti menggulir atau tidak." /></label><input name="hook" className="input" placeholder="Kalimat pembuka 1-3 detik pertama" /></div>
          <div style={{ gridColumn: "span 2" }}><label className="label">Script <span className="tiny muted">— yang dibacakan di video</span></label><textarea name="script" className="input" rows={2} /></div>
          <div style={{ gridColumn: "span 2" }}><label className="label">Caption <span className="tiny muted">— yang tampil di bawah video saat diposting</span><Info tip="Tulis pendek, jangan salin script. Caption berisi naskah lengkap adalah tanda paling jelas akun ini bukan dijalankan manusia." /></label><textarea name="caption" className="input" rows={2} /></div>
          <div style={{ alignSelf: "end" }}><button className="btn" style={{ width: "100%", justifyContent: "center" }}>Tambah</button></div>
        </form>
      </div>

      <div className="row mb3" style={{ gap: 6 }}>
        <button type="button" className={`btn ${view === "board" ? "" : "btn2"}`} style={{ fontSize: 12, padding: "6px 12px" }} onClick={() => setView("board")}>🗂 Papan</button>
        <button type="button" className={`btn ${view === "calendar" ? "" : "btn2"}`} style={{ fontSize: 12, padding: "6px 12px" }} onClick={() => setView("calendar")}>📅 Kalender</button>
      </div>
      {view === "calendar" ? (
        <PlannerCalendar items={d.items} pillars={d.pillars} month={calMonth} setMonth={setCalMonth} />
      ) : (
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10 }}>
        {BOARD.map((status) => {
          const col = d.items.filter((c) => c.status === status);
          return (
            <div key={status} className="card p4" style={{ background: "var(--subtle)" }}>
              <div className="tiny bold muted mb2" style={{ textTransform: "uppercase" }}>{STATUS_LABELS[status]} ({col.length})</div>
              {col.map((c) => (
                <div key={c.id} className="card p4 mb2">
                  <div className="small bold">{c.title}</div>
                  <div className="tiny muted mt1">{c.influencers?.name || "—"} · {TYPE_LABELS[c.content_type]}{c.scheduled_date ? ` · ${c.scheduled_date}` : ""}</div>
                  {(c.ai_disclosure || c.funnel_stage) && (
                    <div className="row mt1" style={{ gap: 4, flexWrap: "wrap" }}>
                      <PilTujuan v={c.funnel_stage} />
                      {c.ai_disclosure && <Badge tone="blue">AI-label</Badge>}
                    </div>
                  )}
                  <select className="input mt2" style={{ fontSize: 12, padding: "4px 8px" }} value={c.status} onChange={(e) => setStatus(c.id, e.target.value)}>
                    {BOARD.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
                  </select>
                  <select className="input mt1" style={{ fontSize: 12, padding: "4px 8px" }} value={c.funnel_stage || ""}
                    aria-label="Tujuan konten" onChange={(e) => setTujuan(c.id, e.target.value)}>
                    <option value="">Tujuan: belum ditentukan</option>
                    {TUJUAN.map(([k, l]) => <option key={k} value={k}>Tujuan: {l}</option>)}
                  </select>
                  <button type="button" className="tiny mt2" style={{ background: "none", border: "none", color: "var(--brand)", fontWeight: 700, cursor: "pointer", padding: 0, display: "block" }}
                    data-tip={`Langsung menulis draf hook, script, dan caption. ${TIP_PENULIS_AI}`}
                    onClick={() => setAiDraftId(c.id)}>✨ Tulis dengan AI{biayaNaskahLabel()}</button>
                  {aiDraftId === c.id && (
                    <AiDraftPanel item={c} onClose={() => setAiDraftId(null)}
                      onSaved={() => { setAiDraftId(null); reload(); }} />
                  )}
                  {/* Tanpa flag, tombol ini hanya bisa "berhasil" di mode mock —
                      orang mengira kontennya tayang padahal tidak. */}
                  {KONEKSI_SOSIAL_AKTIF && d.conns.length > 0 && (
                    publishOpenId === c.id ? (
                      <form onSubmit={(e) => doPublish(e, c)} className="mt2" style={{ borderTop: "1px solid var(--border)", paddingTop: 8 }}>
                        <select name="connection_id" className="input mb1" style={{ fontSize: 11, padding: "3px 6px" }} required defaultValue="">
                          <option value="" disabled>Pilih akun tujuan…</option>
                          {d.conns.map((cn) => <option key={cn.id} value={cn.id}>{cn.platform === "instagram" ? "IG" : "TT"}: {cn.external_account_name}</option>)}
                        </select>
                        {(() => {
                          // Kandidat media: yang sudah ditandai untuk konten ini
                          // lebih dulu, lalu milik influencer yang sama yang belum
                          // terikat konten mana pun. Yang tidak pernah muncul di
                          // sini: media milik konten LAIN — dulu justru itu yang
                          // bisa terposting karena servernya mengambil yang terbaru.
                          const perlu = c.content_type === "photo" || c.content_type === "carousel" ? "image" : "video";
                          const cocok = d.assets.filter((a) => a.kind === perlu);
                          const terikat = cocok.filter((a) => a.content_item_id === c.id);
                          const bebas = cocok.filter((a) => !a.content_item_id && a.influencer_id === c.influencer_id);
                          const pilihan = [...terikat, ...bebas];
                          return pilihan.length ? (
                            <select name="asset_id" className="input mb1" style={{ fontSize: 11, padding: "3px 6px" }}
                              defaultValue={terikat[0]?.id || ""}>
                              {!terikat.length && <option value="" disabled>Pilih {perlu} yang diposting…</option>}
                              {terikat.length > 0 && <optgroup label="Ditandai untuk konten ini">
                                {terikat.map((a) => <option key={a.id} value={a.id}>{a.name || a.id.slice(0, 8)}</option>)}
                              </optgroup>}
                              {bebas.length > 0 && <optgroup label="Belum terikat konten">
                                {bebas.map((a) => <option key={a.id} value={a.id}>{a.name || a.id.slice(0, 8)}</option>)}
                              </optgroup>}
                            </select>
                          ) : (
                            <div className="msg-warn tiny mb1">
                              Belum ada {perlu} untuk konten ini. Generate dulu di Production Studio,
                              pilih konten ini di kolom “Untuk konten”.
                            </div>
                          );
                        })()}
                        <input name="title" className="input mb1" style={{ fontSize: 11, padding: "3px 6px" }} placeholder="Judul (untuk TikTok)" defaultValue={c.title} />
                        <select name="privacy" className="input mb1" style={{ fontSize: 11, padding: "3px 6px" }} defaultValue="SELF_ONLY">
                          <option value="SELF_ONLY">Privat</option>
                          <option value="PUBLIC_TO_EVERYONE">Publik</option>
                        </select>
                        <label className="tiny row mb1" style={{ gap: 4 }}><input type="checkbox" name="allow_comment" defaultChecked /> Izinkan komentar</label>
                        <label className="tiny row mb1" style={{ gap: 4 }}><input type="checkbox" name="allow_duet" defaultChecked /> Izinkan duet (TikTok)</label>
                        <label className="tiny row mb1" style={{ gap: 4 }}><input type="checkbox" name="allow_stitch" defaultChecked /> Izinkan stitch (TikTok)</label>
                        <label className="tiny row mb1" style={{ gap: 4 }}><input type="checkbox" name="is_branded_content" /> Konten bersponsor/iklan</label>
                        <label className="tiny row mb2" style={{ gap: 4, fontWeight: 700 }}><input type="checkbox" name="ai_disclosure" required /> Saya mengungkapkan ini konten AI (wajib)</label>
                        <div className="row" style={{ gap: 6 }}>
                          <button className="btn" style={{ fontSize: 11 }} disabled={publishBusy}>Publish</button>
                          <button type="button" className="btn btn2" style={{ fontSize: 11 }} onClick={() => setPublishOpenId(null)}>Batal</button>
                        </div>
                      </form>
                    ) : (
                      <button type="button" className="tiny mt2" style={{ background: "none", border: "none", color: "var(--brand)", fontWeight: 700, cursor: "pointer", padding: 0, display: "block" }}
                        data-tip="Membuka formulir posting. Belum memposting apa pun — kamu memilih akun dan berkas dulu. Posting ke akun live tidak bisa dibatalkan."
                        onClick={() => setPublishOpenId(c.id)}>📤 Publish ke sosial</button>
                    )
                  )}
                  {/* Hanya untuk yang sudah tayang: sebelum itu tidak ada angka
                      untuk disalin. Statusnya diubah tangan lewat pemilih di
                      atas, karena posting dilakukan orangnya sendiri. */}
                  {c.status === "published" && <CatatAngka item={c} />}
                </div>
              ))}
            </div>
          );
        })}
      </div>
      )}

      {/* Tetap tampil kalau ada riwayat lama, supaya percobaan sebelum koneksi
          dimatikan tidak lenyap diam-diam; workspace tanpa riwayat tidak perlu
          melihat kartu untuk fitur yang tidak ditawarkan. */}
      {(KONEKSI_SOSIAL_AKTIF || d.jobs.length > 0) && (
      <div className="card p6 mt4">
        <div className="bold mb1">Riwayat Publish</div>
        <p className="tiny muted mb3">Percobaan publish ke Instagram/TikTok terbaru (mock atau live).</p>
        {d.jobs.length ? (
          <table>
            <thead><tr><th>Konten</th><th>Platform</th><th>Akun</th><th>Status</th><th>Hasil / Error</th><th>Waktu</th></tr></thead>
            <tbody>
              {d.jobs.map((j) => (
                <tr key={j.id}>
                  <td className="bold">{j.content_items?.title || "—"}</td>
                  <td className="muted">{j.platform === "instagram" ? "Instagram" : "TikTok"}</td>
                  <td className="tiny muted">{j._connAccountName || "—"}</td>
                  <td><Badge tone={statusTone(j.status === "succeeded" ? "succeeded" : j.status === "failed" ? "failed" : "queued")}>{j.status}</Badge></td>
                  <td className="tiny" style={{ maxWidth: 220 }} title={j.error || j.external_post_id || ""}>
                    {j.error ? <span style={{ color: "var(--err)" }}>{j.error.slice(0, 60)}</span> : (j.external_post_id || "—")}
                  </td>
                  <td className="tiny muted">{new Date(j.created_at).toLocaleString("id-ID")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="small muted">Belum ada percobaan publish.</div>}
      </div>
      )}
    </div>
  );
}

// ---------- Tasks ----------
const TCOLS = ["todo", "in_progress", "blocked", "done"];
export function Tasks({ ws, refresh, tick }) {
  const [list, reload, loadError] = useQuery(async () =>
    unwrap(await supa.from("tasks").select("*").order("created_at", { ascending: false })), [ws.id, tick]);
  const [err, setErr] = useState(null);
  if (!list) return loadError ? <div className="msg-err">Gagal memuat tasks: {loadError}</div> : <div className="muted">Memuat…</div>;

  async function add(e) {
    e.preventDefault(); setErr(null); const f = new FormData(e.target);
    const { error } = await supa.from("tasks").insert({
      workspace_id: ws.id, title: f.get("title"), tag: f.get("tag"), due_date: f.get("due_date") || null,
    });
    if (error) { setErr(error.message); return; }
    e.target.reset(); reload(); refresh();
  }
  async function setStatus(id, status) {
    const { error } = await supa.from("tasks").update({ status }).eq("id", id);
    if (error) { setErr(error.message); return; }
    reload();
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 800 }}>Tasks</h1>
      <p className="muted small mb4">Pekerjaan tim yang dikerjakan orang, bukan mesin. Tidak terhubung ke produksi maupun saldo.</p>
      {err && <div className="msg-err mb3">{err}</div>}
      <form onSubmit={add} className="card p6 mb4 row" style={{ flexWrap: "wrap", alignItems: "flex-end", gap: 10 }}>
        <div style={{ flex: 2, minWidth: 220 }}><label className="label">Task *</label><input name="title" className="input" required placeholder="mis. Review 5 video minggu ini" /></div>
        <div><label className="label">Tag</label><input name="tag" className="input" placeholder="video / admin / riset" /></div>
        <div><label className="label">Due date</label><input name="due_date" type="date" className="input" /></div>
        <button className="btn">Tambah</button>
      </form>
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 10 }}>
        {TCOLS.map((status) => {
          const col = list.filter((t) => t.status === status);
          return (
            <div key={status} className="card p4" style={{ background: "var(--subtle)" }}>
              <div className="tiny bold muted mb2" style={{ textTransform: "uppercase" }}>{STATUS_LABELS[status]} ({col.length})</div>
              {col.map((t) => (
                <div key={t.id} className="card p4 mb2">
                  <div className="small bold">{t.title}</div>
                  <div className="tiny muted mt1">{t.tag || "—"}{t.due_date ? ` · due ${t.due_date}` : ""}</div>
                  <select className="input mt2" style={{ fontSize: 12, padding: "4px 8px" }} value={t.status} onChange={(e) => setStatus(t.id, e.target.value)}>
                    {TCOLS.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
                  </select>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Drive ----------
// Jenis media yang benar-benar ditulis ke `assets`: image, video, audio.
// Label pakai kata yang dipakai orang di layar lain ("Suara", bukan "Audio"),
// supaya satu berkas tidak punya dua nama di dua halaman.
const DRIVE_KINDS = [
  ["all", "Semua"],
  ["image", "🖼️ Gambar"],
  ["video", "🎬 Video"],
  ["audio", "🎧 Suara"],
];

// "2 jam lalu". Cukup kasar untuk menjawab "yang mana tadi", yang memang
// satu-satunya pertanyaan di daftar Sedang dibuat.
function umurLalu(iso) {
  const menit = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (menit < 1) return "baru saja";
  if (menit < 60) return `${menit} menit lalu`;
  const jam = Math.round(menit / 60);
  if (jam < 24) return `${jam} jam lalu`;
  return `${Math.round(jam / 24)} hari lalu`;
}

// Video yang belum jadi. Buat Video menyerahkan orang ke #/ugc atau
// #/storyboard, dan Karya hanya berisi berkas yang sudah jadi — jadi orang
// yang menutup tab di tengah produksi tidak punya jalan kembali ke videonya
// selain menebak menu Video UGC / Storyboard, dua nama yang justru
// disembunyikan wizard (TINJAUAN-PLATFORM-NOV-2026 masalah #1).
//
// "Belum jadi" = video_url masih kosong — patokan yang sama dengan layar
// produksinya sendiri (ugc.jsx videoReady, storyboard.jsx videoReady), bukan
// `status`: status "done" ditulis BERSAMA video_url, jadi keduanya sama, tapi
// video_url yang benar-benar dibaca layar itu. Yang diarsipkan disembunyikan.
// Disaring per workspace aktif secara eksplisit, tidak hanya mengandalkan
// RLS: orang yang anggota beberapa workspace (operator, agensi) lolos RLS di
// semuanya, dan video workspace lain tidak boleh muncul di Karya yang ini.
function SedangDibuat({ ws, tick }) {
  const [rows, , loadError] = useQuery(async () => {
    const [u, s] = await Promise.all([
      supa.from("ugc_projects").select("id,title,created_at").eq("workspace_id", ws.id).is("video_url", null).neq("status", "archived")
        .order("created_at", { ascending: false }).limit(10),
      supa.from("storyboards").select("id,title,created_at").eq("workspace_id", ws.id).is("video_url", null).neq("status", "archived")
        .order("created_at", { ascending: false }).limit(10),
    ]);
    return [
      ...unwrap(u).map((r) => ({ ...r, label: "Video bicara", href: `#/ugc?project=${r.id}` })),
      ...unwrap(s).map((r) => ({ ...r, label: "Video cerita", href: `#/storyboard?board=${r.id}` })),
    ].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 10);
  }, [ws.id, tick]);
  if (loadError) return <div className="msg-err mb4">Daftar video yang sedang dibuat tidak bisa dimuat. Muat ulang halaman sebentar lagi; video yang sudah jadi tetap ada di bawah.</div>;
  if (!rows?.length) return null;
  return (
    <div className="card p4 mb4">
      <div className="bold mb2">Sedang dibuat<span className="tiny muted" style={{ marginLeft: 6, fontWeight: 400 }}>video yang belum selesai — buka untuk melanjutkan</span></div>
      {rows.map((r) => (
        <a key={r.href} href={r.href} className="row" data-tip="Buka layar produksinya. Tidak ada yang dibayar hanya dengan membukanya."
          style={{ justifyContent: "space-between", gap: 8, padding: "6px 0", borderTop: "1px solid var(--line-soft)", color: "inherit", textDecoration: "none" }}>
          <span className="small" style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.title}</span>
          <span className="tiny muted" style={{ flexShrink: 0 }}>{r.label} · {umurLalu(r.created_at)} →</span>
        </a>
      ))}
    </div>
  );
}

export function Drive({ ws, refresh, tick }) {
  // Filternya ikut ke QUERY, bukan menyaring larik yang sudah sampai di
  // browser — dan itu bukan soal rapi-rapian.
  //
  // Halaman ini hanya mengambil 60 aset terbaru. Saat ditulis, workspace ini
  // punya 106 aset, dan di dalam 60 teratas cuma ada 39 dari 78 gambar serta
  // 14 dari 21 video. Menyaring di browser berarti tombol "Video" menampilkan
  // 14 lalu berhenti, tanpa satu pun tanda bahwa tujuh sisanya ada. Kegagalan
  // yang menyamar jadi "memang segitu isinya" adalah yang paling mahal dicari
  // — persis jebakan yang pernah memakan halaman Storyboard.
  const [kind, setKind] = useState("all");
  const [d, reload, loadError] = useQuery(async () => {
    let q = supa.from("assets").select("*, influencers(name)")
      .order("created_at", { ascending: false }).limit(60);
    if (kind !== "all") q = q.eq("kind", kind);
    const [assets, inf] = await Promise.all([
      q,
      supa.from("influencers").select("id,name").order("name"),
    ]);
    return { assets: unwrap(assets), inf: unwrap(inf) };
  }, [ws.id, tick, kind]);

  // Hitungan per jenis: query SENDIRI, dan sengaja TANPA `kind` di dep-nya.
  //
  // Dua alasan, dan yang kedua yang terlihat user. Pertama, angkanya dihitung
  // dari SELURUH aset — bukan dari 60 yang tampil — karena angka yang menjawab
  // "ada berapa yang kebetulan termuat" diam-diam mengajari orang bahwa isinya
  // lebih sedikit daripada yang sebenarnya. Kedua, `useQuery` mengosongkan
  // datanya tiap kali dep berubah; ikut menumpang query di atas berarti angka
  // di semua tombol berkedip hilang lalu muncul lagi setiap kali satu filter
  // ditekan — gerakan yang menarik mata ke tempat yang tidak sedang berubah.
  //
  // Menghapus aset memanggil refresh(), yang menaikkan `tick`, jadi angkanya
  // tetap ikut turun tanpa perlu dep tambahan.
  const [jumlah] = useQuery(async () => {
    const rows = unwrap(await supa.from("assets").select("kind"));
    const j = { all: rows.length };
    for (const r of rows) j[r.kind] = (j[r.kind] || 0) + 1;
    return j;
  }, [ws.id, tick]);

  const [marking, setMarking] = useState(null);
  const [err, setErr] = useState(null);

  async function markRef(asset, infId) {
    setErr(null);
    const { error } = await supa.from("character_assets").insert({ influencer_id: infId, kind: "reference", url: asset.url });
    if (error) { setErr(error.message); setMarking(null); return; }
    const { data: i } = await supa.from("influencers").select("avatar_url").eq("id", infId).single();
    if (i && !i.avatar_url) await supa.from("influencers").update({ avatar_url: asset.url }).eq("id", infId);
    setMarking(null); reload(); refresh();
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 800 }}>Drive</h1>
      <p className="muted small mb3">Semua hasil produksi. Foto terbaik bisa dijadikan referensi identity kit influencer.</p>
      <SedangDibuat ws={ws} tick={tick} />
      {/* Bentuknya tombol btn/btn2, sama dengan penyaring periode di Laporan
          dan pengalih Papan/Kalender di Planner. Ini penyaring, bukan
          perpindahan halaman, jadi sengaja TIDAK memakai TabStrip — tab
          mengubah halaman, chip mempersempit daftar yang sama. */}
      <div className="row mb4" style={{ gap: 6, flexWrap: "wrap" }}>
        {DRIVE_KINDS.map(([k, label]) => (
          <button key={k} type="button" onClick={() => setKind(k)}
            className={`btn ${kind === k ? "" : "btn2"}`} style={{ fontSize: 12, padding: "6px 12px" }}>
            {label}
            {/* Jenis yang belum punya satu berkas pun tetap ditampilkan, dengan
                angka 0. Menyembunyikannya membuat orang mengira aplikasinya
                tidak bisa menghasilkan jenis itu sama sekali. Sebelum hitungan
                pertama sampai, angkanya belum ditulis apa pun — menulis 0 di
                situ adalah berbohong tentang sesuatu yang belum kita tahu. */}
            {jumlah && <span className="tiny muted" style={{ marginLeft: 6 }}>{jumlah[k] || 0}</span>}
          </button>
        ))}
      </div>
      {err && <div className="msg-err mb3">{err}</div>}
      {/* Judul dan baris filter di atas sengaja dirender lebih dulu dan TIDAK
          ikut hilang saat memuat: filter yang lenyap sesaat setelah ditekan
          membuat orang menekannya dua kali. Yang berganti hanya isi di bawah. */}
      {loadError ? (
        <div className="msg-err">Gagal memuat drive: {loadError}</div>
      ) : !d ? (
        <div className="muted">Memuat…</div>
      ) : d.assets.length ? (
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(160px,1fr))" }}>
          {d.assets.map((a) => (
            <div key={a.id} className="card" style={{ overflow: "hidden" }}>
              <a href={a.url || "#"} target="_blank" rel="noreferrer">
                <div className="thumb" style={{ borderRadius: 0 }}>
                  {a.kind === "image" && a.url ? <img src={a.url} alt="" />
                    : a.kind === "video" ? <video src={a.url} muted />
                    : a.kind === "audio" ? "🎧" : "📄"}
                </div>
              </a>
              <div style={{ padding: 8 }}>
                <div className="tiny bold" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name}</div>
                <div className="tiny muted">{a.influencers?.name || "umum"} · {a.kind}</div>
                {a.kind === "image" && (marking === a.id ? (
                  <select className="input mt1" style={{ fontSize: 11, padding: "3px 6px" }} defaultValue=""
                    onChange={(e) => e.target.value && markRef(a, e.target.value)}>
                    <option value="">pilih influencer…</option>
                    {d.inf.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                  </select>
                ) : (
                  <button className="tiny" style={{ background: "none", border: "none", color: "var(--brand)", fontWeight: 700, cursor: "pointer", padding: 0 }}
                    data-tip="Jadikan foto ini acuan wajah (Identity Kit) seorang influencer, supaya generate berikutnya memakai wajah ini."
                    onClick={() => setMarking(a.id)}>+ jadikan referensi</button>
                ))}
                <div className="mt1">
                  <DeleteMedia kind="asset" id={a.id} onDeleted={() => { reload(); refresh(); }} />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="card p6" style={{ textAlign: "center" }}>
          {/* Kosong karena filter dan kosong karena belum pernah produksi adalah
              dua keadaan berbeda, dan menyamakannya membuat orang mencari-cari
              aset yang sebetulnya ada satu klik di sebelahnya. */}
          {kind === "all" ? (
            <span className="small muted">Belum ada aset. Generate lewat Production Studio.</span>
          ) : (
            <span className="small muted">
              Belum ada {DRIVE_KINDS.find(([k]) => k === kind)?.[1].replace(/^\S+\s/, "").toLowerCase()} di workspace ini.{" "}
              <button type="button" onClick={() => setKind("all")}
                style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: "var(--blue-strong)", fontWeight: 600 }}>
                Lihat semua aset
              </button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

// ---------- Social Connections (Instagram/TikTok publish connector) ----------
function SocialConnections({ ws, tick, query }) {
  const [status, statusReload, statusErr] = useQuery(async () =>
    callSocial({ action: "config_status" }), [ws.id, tick]);
  const [conns, connReload, connErr] = useQuery(async () =>
    (await callSocial({ action: "list_connections" })).connections, [ws.id, tick]);
  const [inf] = useQuery(async () =>
    unwrap(await supa.from("influencers").select("id,name").order("name")), [ws.id, tick]);
  const [connectInfId, setConnectInfId] = useState("");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!query) return;
    const p = new URLSearchParams(query);
    const connected = p.get("social_connected");
    const socialErr = p.get("social_error");
    if (connected) setMsg(`${connected === "instagram" ? "Instagram" : "TikTok"} berhasil terhubung.`);
    if (socialErr) setMsg(`Gagal menghubungkan akun: ${socialErr}`);
    // Query dibersihkan supaya refresh tidak memunculkan pesan yang sama lagi
    // — tapi tabnya IKUT ditulis balik. Tanpa itu, refresh sesudah OAuth
    // melempar user ke tab Akun, jauh dari kartu yang baru saja dia hubungkan.
    if (connected || socialErr) window.history.replaceState(null, "", window.location.pathname + window.location.search + "#/settings?tab=koneksi");
  }, [query]);

  async function saveConfig(platform, e) {
    e.preventDefault();
    const f = new FormData(e.target);
    const idVal = String(f.get("id") || "").trim();
    const secretVal = String(f.get("secret") || "").trim();
    if (idVal.length < 3 || secretVal.length < 3) { setMsg("App ID dan App Secret wajib diisi (min. 3 karakter)."); return; }
    setBusy(true); setMsg(null);
    try {
      await callSocial({ action: "set_config", platform, app_id: idVal, app_secret: secretVal });
      setMsg("Konfigurasi disimpan."); e.target.reset(); statusReload();
    } catch (e2) { setMsg(e2.message); }
    setBusy(false);
  }
  async function setMode(platform, mode) {
    setBusy(true); setMsg(null);
    try {
      await callSocial({ action: "set_mode", platform, mode });
      setMsg(`Mode ${platform === "instagram" ? "Instagram" : "TikTok"} diubah ke ${mode}.`); statusReload();
    } catch (e2) { setMsg(e2.message); }
    setBusy(false);
  }
  async function connect(platform) {
    setBusy(true); setMsg(null);
    try {
      const r = await callSocial({ action: "oauth_start", platform, influencer_id: connectInfId || null });
      if (r.authorize_url) { window.location.href = r.authorize_url; return; }
      setMsg("Akun test (mock) berhasil terhubung."); connReload();
    } catch (e2) { setMsg(e2.message); }
    setBusy(false);
  }
  async function disconnect(id) {
    setBusy(true); setMsg(null);
    try { await callSocial({ action: "disconnect", connection_id: id }); connReload(); }
    catch (e2) { setMsg(e2.message); }
    setBusy(false);
  }

  if (!status || !conns) return (statusErr || connErr)
    ? <div className="msg-err">Gagal memuat koneksi sosial: {statusErr || connErr}</div>
    : <div className="muted">Memuat…</div>;

  const Platform = ({ id, label }) => {
    const s = status[id];
    return (
      <div className="card p4" style={{ background: "var(--subtle)" }}>
        <div className="row mb2" style={{ justifyContent: "space-between" }}>
          <div className="bold">{label}</div>
          <Badge tone={s.mode === "live" ? "green" : "zinc"}>mode: {s.mode}</Badge>
        </div>
        <div className="small mb2">App: {s.configured ? <Badge tone="green">terpasang</Badge> : <Badge tone="amber">belum diisi</Badge>}</div>
        <form onSubmit={(e) => saveConfig(id, e)} className="mb2">
          <input name="id" className="input mb1" placeholder={id === "instagram" ? "Meta App ID" : "TikTok Client Key"} style={{ fontSize: 12 }} />
          <input name="secret" type="password" className="input mb2" placeholder={id === "instagram" ? "Meta App Secret" : "TikTok Client Secret"} style={{ fontSize: 12 }} />
          <button className="btn" style={{ fontSize: 12, width: "100%", justifyContent: "center" }} disabled={busy}>Simpan App ID/Secret</button>
        </form>
        <div className="row mb2" style={{ gap: 6 }}>
          <button type="button" className="btn btn2" style={{ fontSize: 12, flex: 1, justifyContent: "center" }} onClick={() => setMode(id, "mock")} disabled={busy}>Mode Mock</button>
          <button type="button" className="btn" style={{ fontSize: 12, flex: 1, justifyContent: "center" }} onClick={() => setMode(id, "live")} disabled={busy || !s.configured}>Mode Live</button>
        </div>
        <button type="button" className="btn" style={{ width: "100%", justifyContent: "center" }} disabled={busy} onClick={() => connect(id)}>
          + Hubungkan {label}
        </button>
      </div>
    );
  };

  return (
    <div className="card p6 mb4">
      <div className="bold mb1">Koneksi Media Sosial</div>
      <p className="tiny muted mb3">
        Mode Mock (default) tidak pernah memanggil API asli — aman untuk uji coba alur connect → publish tanpa akun developer Meta/TikTok.
        Mode Live butuh App ID/Secret dari Meta/TikTok Developer App, dan redirect URI berikut harus didaftarkan di dashboard masing-masing:
      </p>
      <div className="card p3 mb3" style={{ background: "var(--subtle-2)" }}>
        <code className="tiny" style={{ wordBreak: "break-all" }}>{status.callback_url}</code>
      </div>

      {/* Penjadwal. Default mati, dan konsekuensinya ditulis di sini — tanggal
          di planner sering dipakai sebagai rencana, bukan perintah tayang. */}
      <div className="card p4 mb3" style={{
        border: `1px solid ${status.autopublish ? "var(--warn-line)" : "var(--border)"}`,
        background: status.autopublish ? "var(--warn-soft)" : "var(--subtle)",
      }}>
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
          <div>
            <div className="bold small">Publish otomatis sesuai jadwal</div>
            <p className="tiny muted mt1" style={{ maxWidth: "62ch" }}>
              Tiap 15 menit, konten berstatus <b>Terjadwal</b> yang tanggalnya sudah tiba diposting
              sendiri — asalkan medianya sudah ditandai untuk konten itu dan akunnya sudah terhubung.
              Ke koneksi <b>mode live ini tidak bisa dibatalkan</b>. Konten tanpa media tidak dipaksa
              terbit: ia dilewati, dan alasannya tercatat di Riwayat Publish.
            </p>
          </div>
          <button type="button" className={status.autopublish ? "btn btn-orange" : "btn btn2"}
            style={{ fontSize: 12, flexShrink: 0 }} disabled={busy}
            onClick={async () => {
              setBusy(true); setMsg(null);
              try {
                await callSocial({ action: "set_autopublish", enabled: !status.autopublish });
                setMsg(status.autopublish ? "Publish otomatis dimatikan." : "Publish otomatis dinyalakan.");
                statusReload();
              } catch (e) { setMsg(e.message); }
              setBusy(false);
            }}>
            {status.autopublish ? "Matikan" : "Nyalakan"}
          </button>
        </div>
      </div>
      {msg && <div className="msg-ok mb3">{msg}</div>}
      <div className="mb3"><label className="label">Influencer untuk koneksi baru (opsional)</label>
        <select className="input" value={connectInfId} onChange={(e) => setConnectInfId(e.target.value)} style={{ maxWidth: 280 }}>
          <option value="">— tanpa influencer spesifik —</option>
          {(inf || []).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select>
      </div>
      <div className="grid mb4" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))" }}>
        <Platform id="instagram" label="Instagram" />
        <Platform id="tiktok" label="TikTok" />
      </div>
      <div className="bold mb2">Akun Terhubung</div>
      {conns.length ? (
        <table>
          <thead><tr><th>Platform</th><th>Akun</th><th>Mode</th><th>Terhubung</th><th></th></tr></thead>
          <tbody>
            {conns.map((c) => (
              <tr key={c.id}>
                <td className="bold">{c.platform === "instagram" ? "Instagram" : "TikTok"}</td>
                <td className="muted">{c.external_account_name || "—"}</td>
                <td>
                  <Badge tone={c.provider_mode === "live" ? "green" : "zinc"}>{c.provider_mode}</Badge>
                  {c.provider_mode === "mock" && <> <Badge tone="amber">TIDAK DIPOSTING — koneksi uji coba</Badge></>}
                </td>
                <td className="tiny muted">{new Date(c.connected_at).toLocaleDateString("id-ID")}</td>
                <td><button type="button" className="tiny" style={{ background: "none", border: "none", color: "var(--err)", fontWeight: 700, cursor: "pointer" }} onClick={() => disconnect(c.id)}>Putuskan</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <div className="small muted">Belum ada akun terhubung.</div>}
    </div>
  );
}

// ---------- Google Calendar reminder connection ----------
function CalendarConnection({ ws, tick, query }) {
  const [status, statusReload, statusErr] = useQuery(async () =>
    callCalendar({ action: "config_status" }), [ws.id, tick]);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!query) return;
    const p = new URLSearchParams(query);
    const connected = p.get("calendar_connected");
    const calErr = p.get("calendar_error");
    if (connected) setMsg("Google Calendar berhasil terhubung.");
    if (calErr) setMsg(`Gagal menghubungkan Google Calendar: ${calErr}`);
    if (connected || calErr) window.history.replaceState(null, "", window.location.pathname + window.location.search + "#/settings?tab=koneksi");
  }, [query]);

  async function saveConfig(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    const idVal = String(f.get("client_id") || "").trim();
    const secretVal = String(f.get("client_secret") || "").trim();
    if (idVal.length < 3 || secretVal.length < 3) { setMsg("Client ID dan Client Secret wajib diisi (min. 3 karakter)."); return; }
    setBusy(true); setMsg(null);
    try {
      await callCalendar({ action: "set_config", client_id: idVal, client_secret: secretVal });
      setMsg("Konfigurasi disimpan."); e.target.reset(); statusReload();
    } catch (e2) { setMsg(e2.message); }
    setBusy(false);
  }
  async function connect() {
    setBusy(true); setMsg(null);
    try {
      const r = await callCalendar({ action: "connect_url" });
      if (r.authorize_url) { window.location.href = r.authorize_url; return; }
    } catch (e2) { setMsg(e2.message); }
    setBusy(false);
  }
  async function disconnect() {
    setBusy(true); setMsg(null);
    try { await callCalendar({ action: "disconnect" }); statusReload(); }
    catch (e2) { setMsg(e2.message); }
    setBusy(false);
  }

  if (!status) return statusErr
    ? <div className="msg-err">Gagal memuat status Google Calendar: {statusErr}</div>
    : <div className="muted">Memuat…</div>;

  return (
    <div className="card p6 mb4">
      <div className="bold mb1">Reminder Google Calendar</div>
      <p className="tiny muted mb3">
        Tidak ada auto-post ke sosial media dari sini — fitur ini hanya membuat event pengingat (all-day)
        di Google Calendar-mu setiap kali konten di Planner diberi tanggal jadwal, supaya kamu ingat untuk
        publish manual. Butuh Google Cloud OAuth Client (Calendar API) — redirect URI berikut harus
        didaftarkan sebagai "Authorized redirect URI":
      </p>
      <div className="card p3 mb3" style={{ background: "var(--subtle-2)" }}>
        <code className="tiny" style={{ wordBreak: "break-all" }}>{status.callback_url}</code>
      </div>
      {msg && <div className={msg.startsWith("Gagal") ? "msg-err mb3" : "msg-ok mb3"}>{msg}</div>}
      <div className="card p4 mb3" style={{ background: "var(--subtle)" }}>
        <div className="row mb2" style={{ justifyContent: "space-between" }}>
          <div className="bold">Google Client ID/Secret</div>
          <Badge tone={status.configured ? "green" : "amber"}>{status.configured ? "terpasang" : "belum diisi"}</Badge>
        </div>
        <form onSubmit={saveConfig} className="mb2">
          <input name="client_id" className="input mb1" placeholder="Google OAuth Client ID" style={{ fontSize: 12 }} />
          <input name="client_secret" type="password" className="input mb2" placeholder="Google OAuth Client Secret" style={{ fontSize: 12 }} />
          <button className="btn" style={{ fontSize: 12, width: "100%", justifyContent: "center" }} disabled={busy}>Simpan Client ID/Secret</button>
        </form>
      </div>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <Badge tone={status.connected ? "green" : "zinc"}>{status.connected ? "terhubung" : "belum terhubung"}</Badge>
          {status.connected && status.google_email && <span className="tiny muted ml2">{status.google_email}</span>}
        </div>
        {status.connected ? (
          <button type="button" className="tiny" style={{ background: "none", border: "none", color: "var(--err)", fontWeight: 700, cursor: "pointer" }} onClick={disconnect} disabled={busy}>Putuskan</button>
        ) : (
          <button type="button" className="btn" disabled={busy || !status.configured} onClick={connect}>+ Hubungkan Google Calendar</button>
        )}
      </div>
    </div>
  );
}

// ---------- Penulis AI (provider teks OpenAI-compatible: Qwen / Kimi / custom) ----------
function AiWriterSettings({ keyState, onSaved }) {
  const [provider, setProvider] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const cur = keyState?.text;
  const presets = keyState?.text_presets || {};
  const active = provider ?? cur?.provider ?? "qwen";
  const preset = presets[active];

  async function save(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true); setMsg(null);
    try {
      await callGenerate({
        action: "set_text_config",
        provider: active,
        api_key: f.get("api_key") || "",
        base_url: f.get("base_url") || "",
        model: f.get("model") || "",
        vision_model: f.get("vision_model") || "",
      });
      setMsg("Konfigurasi penulis AI tersimpan.");
      e.target.reset();
      onSaved?.();
    } catch (e2) { setMsg(`Gagal: ${e2.message}`); }
    setBusy(false);
  }

  return (
    <div className="card p6 mb4">
      <div className="row mb1" style={{ gap: 8 }}>
        <div className="bold">Penulis AI (hook, script, caption, ide)</div>
        <Badge tone={cur?.configured ? "green" : "amber"}>{cur?.configured ? "aktif" : "belum diisi"}</Badge>
      </div>
      <p className="tiny muted mb3">
        Dipakai tombol <b>✨ Tulis dengan AI</b> di Content Planner. Provider apa pun yang OpenAI-compatible bisa dipakai —
        Qwen dan Kimi sudah ada preset-nya, tinggal tempel API key.
      </p>
      {msg && <div className={msg.startsWith("Gagal") ? "msg-err mb3" : "msg-ok mb3"}>{msg}</div>}
      <form onSubmit={save}>
        <label className="label">Provider</label>
        <div className="row mb3" style={{ gap: 6, flexWrap: "wrap" }}>
          {["qwen", "kimi", "custom"].map((p) => (
            <button type="button" key={p} onClick={() => setProvider(p)}
              className={`btn ${active === p ? "" : "btn2"}`} style={{ fontSize: 12, padding: "6px 12px" }}>
              {presets[p]?.label || (p === "custom" ? "Custom / lainnya" : p)}
            </button>
          ))}
        </div>
        <div className="grid mb3" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <div>
            <label className="label">Base URL</label>
            <input name="base_url" className="input" style={{ fontSize: 12 }}
              placeholder={preset?.base || "https://…/v1"} defaultValue={active === cur?.provider ? cur?.base_url || "" : ""} />
          </div>
          <div>
            <label className="label">Model teks</label>
            <input name="model" className="input" style={{ fontSize: 12 }}
              placeholder={preset?.model || "nama-model"} defaultValue={active === cur?.provider ? cur?.model || "" : ""} />
          </div>
        </div>
        <label className="label">Model vision (untuk baca foto referensi)</label>
        <input name="vision_model" className="input mb1" style={{ fontSize: 12 }}
          placeholder={preset?.vision || "mis. qwen3-vl-plus"} defaultValue={active === cur?.provider ? cur?.vision_model || "" : ""} />
        <p className="tiny muted mb3">Model teks biasa tidak bisa membaca gambar — ini dipakai saat kamu upload foto di wizard karakter.</p>
        <label className="label">API key {cur?.configured && <span className="tiny muted">(kosongkan bila tidak ingin mengganti)</span>}</label>
        <div className="row">
          <input name="api_key" className="input" type="password" placeholder="sk-… / API key provider" style={{ fontSize: 12 }} />
          <button className="btn" disabled={busy}>Simpan</button>
        </div>
        <p className="tiny muted mt1">
          Kosongkan Base URL / Model untuk memakai preset {preset ? `(${preset.base} · ${preset.model} · vision ${preset.vision})` : "provider"}.
          Key disimpan di server, tidak pernah tampil di browser.
        </p>
      </form>
    </div>
  );
}

// ---------- Akun & Admin (info akun, ganti password sendiri, reset password anggota oleh owner) ----------
const randomPassword = () => {
  const chars = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#";
  return Array.from(crypto.getRandomValues(new Uint32Array(14)), (n) => chars[n % chars.length]).join("");
};

function AccountAdmin({ ws, tick }) {
  const [info, reload, infoErr] = useQuery(async () => callApp({ action: "admin_overview" }), [ws.id, tick]);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [myPw, setMyPw] = useState("");
  const [resetId, setResetId] = useState(null);
  const [resetPw, setResetPw] = useState("");

  async function changeMyPassword(e) {
    e.preventDefault();
    if (myPw.length < 8) { setMsg("Password minimal 8 karakter."); return; }
    setBusy(true); setMsg(null);
    const { error } = await supa.auth.updateUser({ password: myPw });
    setBusy(false);
    if (error) { setMsg(`Gagal ganti password: ${error.message}`); return; }
    setMyPw(""); setMsg("Password kamu berhasil diganti.");
  }

  async function resetMemberPassword(e, member) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      await callApp({ action: "admin_reset_password", user_id: member.user_id, new_password: resetPw });
      setMsg(`Password ${member.email} berhasil di-reset. Sampaikan password barunya lewat jalur aman — password tidak disimpan di mana pun selain kolom ini.`);
      setResetId(null); setResetPw("");
    } catch (e2) { setMsg(`Gagal reset: ${e2.message}`); }
    setBusy(false);
  }

  if (!info) return (
    <div className="card p6 mb4">
      <div className="bold mb1">Akun & Admin</div>
      {infoErr ? <div className="msg-err">Gagal memuat info akun: {infoErr}</div> : <div className="muted small">Memuat…</div>}
    </div>
  );

  return (
    <div className="card p6 mb4">
      <div className="row mb1" style={{ gap: 8 }}>
        <div className="bold">Akun & Admin</div>
        <Badge tone={info.is_owner ? "violet" : "zinc"}>{info.is_owner ? "Owner (admin)" : "Member"}</Badge>
      </div>
      <p className="tiny muted mb3">Login sebagai <b>{info.email}</b>.{info.is_owner ? " Sebagai owner, kamu bisa me-reset password anggota workspace di bawah." : ""}</p>
      {msg && <div className={msg.startsWith("Gagal") ? "msg-err mb3" : "msg-ok mb3"}>{msg}</div>}

      <form onSubmit={changeMyPassword} className="mb4">
        <label className="label">Ganti password saya</label>
        <div className="row" style={{ maxWidth: 480 }}>
          <input className="input" type="password" minLength={8} placeholder="Password baru (min. 8 karakter)"
            value={myPw} onChange={(e) => setMyPw(e.target.value)} required />
          <button className="btn" disabled={busy}>Ganti</button>
        </div>
      </form>

      {info.is_owner && (
        <>
          <div className="bold mb2">Anggota Workspace</div>
          <table>
            <thead><tr><th>Email</th><th>Role</th><th>Login terakhir</th><th>Reset password</th></tr></thead>
            <tbody>
              {(info.members || []).map((m) => (
                <tr key={m.user_id}>
                  <td className="bold">{m.email}</td>
                  <td><Badge tone={m.role === "owner" ? "violet" : "zinc"}>{m.role}</Badge></td>
                  <td className="tiny muted">{m.last_sign_in_at ? new Date(m.last_sign_in_at).toLocaleString("id-ID") : "belum pernah"}</td>
                  <td>
                    {resetId === m.user_id ? (
                      <form onSubmit={(e) => resetMemberPassword(e, m)} className="row" style={{ gap: 6 }}>
                        <input className="input" style={{ fontSize: 12, padding: "4px 8px", width: 170 }} minLength={8} required
                          placeholder="Password baru" value={resetPw} onChange={(e) => setResetPw(e.target.value)} />
                        <button type="button" className="btn btn2" style={{ fontSize: 11, padding: "4px 8px" }} title="Buat password acak"
                          onClick={() => setResetPw(randomPassword())}>🎲</button>
                        <button className="btn" style={{ fontSize: 11, padding: "4px 8px" }} disabled={busy}>Simpan</button>
                        <button type="button" className="btn btn2" style={{ fontSize: 11, padding: "4px 8px" }}
                          onClick={() => { setResetId(null); setResetPw(""); }}>Batal</button>
                      </form>
                    ) : (
                      <button type="button" className="tiny" style={{ background: "none", border: "none", color: "var(--brand)", fontWeight: 700, cursor: "pointer", padding: 0 }}
                        onClick={() => { setResetId(m.user_id); setResetPw(""); setMsg(null); }}>🔑 Reset…</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="tiny muted mt2">Password baru langsung aktif — user tinggal login dengan password tersebut. Untuk keamanan, minta user segera menggantinya sendiri lewat kartu ini setelah login.</p>
        </>
      )}
    </div>
  );
}

// ---------- Kontrol lewat Claude (MCP) ----------
// Dua jalur, beda mekanisme otorisasi:
//  - claude.ai: OAuth. Cukup tempel URL connector, login di halaman consent.
//  - Claude Code (terminal): token statik lewat header, karena CLI memang
//    menyediakan --header sedangkan claude.ai tidak.
function McpSettings({ ws, tick }) {
  const [st, reload, stErr] = useQuery(async () => callApp({ action: "mcp_token", mode: "status" }), [ws.id, tick]);
  const [conns, reloadConns] = useQuery(async () => callApp({ action: "mcp_connections" }), [ws.id, tick]);
  const [token, setToken] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [copied, setCopied] = useState(null);

  async function issue() {
    setBusy(true); setMsg(null);
    try {
      const r = await callApp({ action: "mcp_token" });
      setToken(r.token);
      reload();
    } catch (e) { setMsg(`Gagal: ${e.message}`); }
    setBusy(false);
  }
  async function revoke() {
    setBusy(true); setMsg(null);
    try { await callApp({ action: "mcp_token", mode: "revoke" }); setToken(null); setMsg("Token dicabut."); reload(); }
    catch (e) { setMsg(`Gagal: ${e.message}`); }
    setBusy(false);
  }
  async function disconnect(id) {
    setBusy(true); setMsg(null);
    try { await callApp({ action: "mcp_revoke_connection", id }); setMsg("Koneksi dicabut."); reloadConns(); }
    catch (e) { setMsg(`Gagal: ${e.message}`); }
    setBusy(false);
  }
  function copy(key, text) {
    navigator.clipboard?.writeText(text)
      .then(() => { setCopied(key); setTimeout(() => setCopied(null), 2000); }).catch(() => {});
  }

  // URL connector tidak rahasia, jadi tetap tampil walau status token gagal
  // dimuat (mis. anggota non-owner yang tidak boleh mengelola token).
  const connectorUrl = st?.connector_url || "https://25-ai-microinfluencer.netlify.app/mcp";
  const cmd = token
    ? `claude mcp add --transport http --scope user influencer-studio ${st?.url || ""} --header "Authorization: Bearer ${token}"`
    : "";
  const list = conns?.connections || [];

  return (
    <div className="card p6 mb4">
      <div className="row mb1" style={{ gap: 8 }}>
        <div className="bold">Kontrol lewat Claude (MCP)</div>
        <Badge tone={list.length ? "green" : "zinc"}>
          {list.length ? `${list.length} aplikasi terhubung` : "belum terhubung"}
        </Badge>
      </div>
      <p className="tiny muted mb4">
        Hubungkan workspace ini ke Claude, lalu kelola lewat percakapan: “influencer apa saja yang aktif?”,
        “buat 5 ide konten minggu depan untuk Ronny”, “tulis script untuk konten hari Jumat”, “laporan 30 hari terakhir”.
        Claude yang menulis naskahnya — tidak butuh API key penulis AI untuk jalur ini.
      </p>
      {msg && <div className={msg.startsWith("Gagal") ? "msg-err mb3" : "msg-ok mb3"}>{msg}</div>}

      {/* ---- Jalur 1: claude.ai ---- */}
      <div className="card p4 mb4" style={{ background: "var(--brand-soft)", borderColor: "var(--brand-soft)" }}>
        <div className="row mb1" style={{ justifyContent: "space-between", gap: 8 }}>
          <div className="bold small">claude.ai — pasang sebagai connector</div>
          <a href="#/mulai-claude" className="tiny" style={{ color: "var(--brand-strong)", fontWeight: 700 }}
            data-tip="Versi untuk pengguna awam: empat langkah bergambar dan kalimat pertama yang bisa disalin.">❓ Panduan 1 halaman</a>
        </div>
        <p className="tiny muted mb3">
          Di claude.ai: <span className="bold">Settings → Connectors → Add custom connector</span>, tempel URL di bawah,
          lalu klik Connect. Kamu akan diminta login pakai email &amp; password akun studio ini — tanpa token, tanpa terminal.
        </p>
        {/* Halaman persetujuan OAuth (public/oauth-authorize.html) hanya
            menerima password. Akun yang lahir lewat "Masuk dengan Google"
            tidak punya password sama sekali, dan tanpa kalimat ini orangnya
            terhenti di halaman login yang tidak bisa ia lewati. */}
        <p className="tiny muted mb3">
          Biasa masuk dengan Google? Pasang password dulu di <span className="bold">Settings → Akun → Ganti password saya</span>,
          lalu pakai email Google-mu dan password itu di halaman login connector.
        </p>
        <div className="card p3 mb2" style={{ background: "#fff" }}>
          <code className="tiny" style={{ wordBreak: "break-all" }}>{connectorUrl}</code>
        </div>
        <button type="button" className="btn" style={{ fontSize: 12 }} onClick={() => copy("url", connectorUrl)}>
          {copied === "url" ? "✓ Tersalin" : "📋 Salin URL connector"}
        </button>
        {/* Langkah sesudah Connect sering terlewat: connector yang sudah
            terpasang tetap mati di chat sampai dinyalakan, dan orang mengira
            koneksinya gagal. Dilipat supaya kartu tetap pendek bagi yang sudah
            terbiasa. */}
        <details className="mt3">
          <summary className="tiny bold" style={{ cursor: "pointer" }}>Sesudah terhubung: tes &amp; kalau tidak jalan</summary>
          <ol className="tiny muted mt2" style={{ paddingLeft: 18, lineHeight: 1.6 }}>
            <li>Connector tersimpan di akun claude.ai-mu, jadi ikut muncul di Claude Desktop dan aplikasi HP.</li>
            <li>Di chat baru, buka menu <span className="bold">+ → Connectors</span> dan pastikan connector ini menyala.</li>
            <li>Tes dengan bertanya: <i>“influencer apa saja yang aktif?”</i> — kalau Claude menyebut influencer dari workspace ini, berarti sudah tersambung.</li>
          </ol>
          <div className="tiny bold mt2 mb1">Kalau tidak jalan</div>
          <ul className="tiny muted" style={{ paddingLeft: 18, lineHeight: 1.6 }}>
            <li><span className="bold">Claude tidak memakai data studio</span> — connector belum dinyalakan di chat itu (langkah 2).</li>
            <li><span className="bold">Diminta login terus / ditolak</span> — cabut koneksinya di daftar “Aplikasi terhubung” di bawah, lalu di claude.ai klik Connect lagi.</li>
            <li><span className="bold">Datanya bukan workspace ini</span> — saat login di halaman persetujuan, pakai email akun studio yang memiliki workspace ini.</li>
            <li><span className="bold">Tidak ada tombol Add custom connector</span> — di paket Team/Enterprise, owner organisasi claude.ai yang perlu menambahkannya dulu.</li>
            <li><span className="bold">Generate ditolak</span> — cek saldo dan “Batas belanja bulanan” di Settings; aturannya sama dengan generate dari aplikasi.</li>
          </ul>
        </details>
      </div>

      {/* ---- Jalur 2: Claude Code ---- */}
      <div className="card p4 mb4" style={{ background: "var(--subtle)" }}>
        <div className="row mb1" style={{ gap: 8 }}>
          <div className="bold small">Claude Code (terminal)</div>
          <Badge tone={st?.exists ? "green" : "zinc"}>{st?.exists ? "token aktif" : "belum dibuat"}</Badge>
        </div>
        <p className="tiny muted mb3">
          CLI bisa mengirim header sendiri, jadi jalur ini pakai token statik. Tidak perlu kalau kamu sudah
          memakai connector di claude.ai.
        </p>
        {stErr && <div className="msg-err mb3 tiny">{stErr}</div>}

        {token && (
          <>
            <div className="label" style={{ margin: 0 }}>Jalankan sekali di terminal (token hanya tampil sekali)</div>
            <div className="card p3 mt2 mb2" style={{ background: "var(--subtle-2)" }}>
              <code className="tiny" style={{ wordBreak: "break-all" }}>{cmd}</code>
            </div>
            <button type="button" className="btn mb3" style={{ fontSize: 12 }} onClick={() => copy("cmd", cmd)}>
              {copied === "cmd" ? "✓ Tersalin" : "📋 Salin perintah"}
            </button>
            <div className="tiny muted mb3">
              Simpan token di tempat aman. Kalau hilang, buat token baru — token lama otomatis tergantikan.
            </div>
          </>
        )}

        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn btn2" disabled={busy} onClick={issue} style={{ fontSize: 12 }}>
            {st?.exists ? "Buat token baru" : "Buat token"}
          </button>
          {st?.exists && (
            <button type="button" className="btn btn2" disabled={busy} onClick={revoke} style={{ fontSize: 12 }}>
              Cabut token
            </button>
          )}
        </div>
      </div>

      {/* ---- Aplikasi yang terhubung lewat OAuth ---- */}
      <div className="bold small mb2">Aplikasi terhubung</div>
      {!conns ? (
        <div className="tiny muted">Memuat…</div>
      ) : !list.length ? (
        <div className="tiny muted">Belum ada aplikasi yang terhubung lewat claude.ai.</div>
      ) : (
        <table>
          <thead>
            <tr><th>Aplikasi</th><th>Akun</th><th>Sejak</th><th>Terakhir dipakai</th><th></th></tr>
          </thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.id}>
                <td className="small bold">{c.client_name}</td>
                <td className="tiny muted">{c.email}</td>
                <td className="tiny muted">{new Date(c.connected_at).toLocaleDateString("id-ID")}</td>
                <td className="tiny muted">
                  {c.last_used_at ? new Date(c.last_used_at).toLocaleDateString("id-ID") : "belum"}
                </td>
                <td style={{ textAlign: "right" }}>
                  {(conns.can_revoke_all || c.mine) && (
                    <button type="button" className="btn btn2" style={{ fontSize: 11 }}
                      disabled={busy} onClick={() => disconnect(c.id)}>Cabut</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* Kalimat lamanya cuma menyebut "baca–tulis data", padahal Claude juga
          bisa menjalankan generate (memakai saldo) dan memposting (tidak bisa
          dibatalkan). Dua hal itu yang perlu diketahui SEBELUM menghubungkan,
          jadi disebut terlihat, bukan di balik hover. */}
      <div className="msg-warn mt3 tiny">
        Akses ini baca–tulis ke data workspace (influencer, konten, task, laporan), dan Claude juga bisa
        <b> menjalankan generate</b> — memakai saldo seperti dari aplikasi — serta <b>memposting</b> ke akun sosial
        yang terhubung, yang tidak bisa dibatalkan. Claude diminta menyebut perkiraan biaya dan meminta
        persetujuanmu sebelum melakukan keduanya. Akses ini tidak bisa mengubah password, billing, atau API key.
        Cabut kapan saja dari sini.
      </div>
    </div>
  );
}

// ---------- Settings ----------
// Konfigurasi platform: API key yang membayar tagihan SEMUA pelanggan mode
// kredit. Kartunya hanya muncul untuk operator platform — bukan untuk owner
// workspace, karena sejak pendaftaran terbuka setiap pelanggan adalah owner di
// workspace-nya sendiri.
//
// Nilainya tidak pernah dikirim balik ke browser; yang ditampilkan cuma
// "terpasang", panjangnya, dan siapa yang terakhir mengubah. Jadi halaman ini
// bisa MENGGANTI key, tidak bisa MEMBACANYA — dan setiap pergantian
// meninggalkan jejak.
const PLATFORM_KEY_LABELS = {
  platform_fal_key: ["fal.ai", "Gambar, video, suara, lip sync. Ini yang paling banyak menagih."],
  platform_hf_token: ["Hugging Face", "Gambar gratis sesuai kuota akun platform."],
  platform_dashscope_key: ["DashScope (khusus)", "Kosongkan saja kalau memakai key Qwen yang sama dengan penulis AI."],
  platform_text_api_key: ["Penulis AI (Qwen/Kimi)", "Dipakai menulis naskah, dan jadi cadangan key DashScope."],
};

const rupiah = (n) => "Rp " + Math.round(Number(n) || 0).toLocaleString("id-ID");

// Harga jual: dua angka yang sengaja tidak digabung.
//
// Kurs berubah karena dunia; margin berubah karena keputusan. Kalau yang
// disimpan cuma hasil kalinya, tidak ada lagi yang bisa memberi tahu apakah
// "22.857" itu margin 30% atau 25% — dan operator yang mau menaikkan margin
// harus menghitung mundur dulu di kepala.
function PricingCard({ keys, onSave, busy }) {
  const val = (k) => keys.find((x) => x.key === k)?.value || "";
  const forex = Number(val("forex_idr_per_usd"));
  const margin = Number(val("margin_pct"));
  const priced = forex > 0 && margin >= 0 && margin < 100;
  const perUsd = priced ? forex / (1 - margin / 100) : 0;

  return (
    <div className="card p4 mb3" style={{ background: "var(--subtle)" }}>
      <div className="row mb2" style={{ justifyContent: "space-between" }}>
        <span className="bold small">Harga jual kredit</span>
        <Badge tone={priced ? "green" : "amber"}>{priced ? `${rupiah(perUsd)} / $1` : "kurs belum diisi"}</Badge>
      </div>
      <div className="grid mb2" style={{ gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <form onSubmit={(e) => onSave(e, "forex_idr_per_usd")}>
          <label className="label">Kurs pasar (Rp per 1 USD)</label>
          <div className="row">
            <input name="value" className="input" defaultValue={val("forex_idr_per_usd")} placeholder="mis. 16000" />
            <button className="btn" style={{ fontSize: 12 }} disabled={busy}>Simpan</button>
          </div>
        </form>
        <form onSubmit={(e) => onSave(e, "margin_pct")}>
          <label className="label">Margin kotor (%)</label>
          <div className="row">
            <input name="value" className="input" defaultValue={val("margin_pct")} placeholder="30" />
            <button className="btn" style={{ fontSize: 12 }} disabled={busy}>Simpan</button>
          </div>
        </form>
      </div>
      {priced ? (
        <div className="tiny muted">
          {rupiah(forex)} ÷ (1 − {margin}%) = <b>{rupiah(perUsd)}</b> per $1 kredit.
          Dari tiap {rupiah(perUsd)} yang masuk, {rupiah(perUsd - forex)} margin —
          $10 kredit dijual {rupiah(perUsd * 10)}.
        </div>
      ) : (
        <div className="tiny muted">
          Selama kurs kosong, penawaran harga ditolak — lebih baik tidak menjual daripada
          menjual dengan angka karangan. Margin kotor: dari tiap Rp 100 yang masuk, Rp {margin || 0} margin.
        </div>
      )}
    </div>
  );
}

// Harga penulis AI.
//
// KENAPA KARTUNYA ADA MESKI HARGANYA NOL
//
// Menulis hook, naskah, caption, storyboard, dan rencana konten memanggil
// provider teks — dan sejak API dipusatkan, yang membayarnya operator. Selama
// dua kolom di bawah ini 0, penulis AI gratis untuk pelanggan dan biayanya
// ditanggung operator; itu pilihan yang sah (menulis memang murah, dan gratis
// membuat orang mencoba), tapi sekarang ia jadi pilihan yang TERLIHAT, bukan
// kebocoran yang tidak ada yang tahu.
//
// Angka untuk mengisinya tidak perlu ditebak: kolom "Penulis AI" di halaman
// Tim & Kursi menunjukkan pemakaian sungguhan per orang.
function WriterPriceCard({ keys, onSave, busy }) {
  const val = (k) => keys.find((x) => x.key === k)?.value || "";
  const masuk = Number(val("text_price_per_1k_in_usd")) || 0;
  const keluar = Number(val("text_price_per_1k_out_usd")) || 0;
  const gratis = !(masuk > 0 || keluar > 0);
  // Satu naskah UGC 30 detik yang sudah diukur di app ini: kira-kira 900 token
  // masuk (instruksi + persona) dan 700 token keluar.
  const perNaskah = (900 / 1000) * masuk + (700 / 1000) * keluar;

  return (
    <div className="card p4 mb3" style={{ background: "var(--subtle)" }}>
      <div className="row mb2" style={{ justifyContent: "space-between" }}>
        <span className="bold small">Harga penulis AI</span>
        <Badge tone={gratis ? "zinc" : "green"}>{gratis ? "gratis — biaya ditanggung operator" : "ditagih ke saldo"}</Badge>
      </div>
      <div className="grid mb2" style={{ gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <form onSubmit={(e) => onSave(e, "text_price_per_1k_in_usd")}>
          <label className="label">USD per 1.000 token masuk</label>
          <div className="row">
            <input name="value" className="input" defaultValue={val("text_price_per_1k_in_usd")} placeholder="0" />
            <button className="btn" style={{ fontSize: 12 }} disabled={busy}>Simpan</button>
          </div>
        </form>
        <form onSubmit={(e) => onSave(e, "text_price_per_1k_out_usd")}>
          <label className="label">USD per 1.000 token keluar</label>
          <div className="row">
            <input name="value" className="input" defaultValue={val("text_price_per_1k_out_usd")} placeholder="0" />
            <button className="btn" style={{ fontSize: 12 }} disabled={busy}>Simpan</button>
          </div>
        </form>
      </div>
      <div className="tiny muted">
        {gratis ? (
          <>
            Penulis AI tidak menagih siapa pun sekarang, tapi pemakaiannya tetap dicatat —
            lihat kolom <b>Penulis AI</b> di Tim &amp; Kursi. Isi dua kolom ini kalau volumenya
            sudah cukup besar untuk ditagihkan.
          </>
        ) : (
          <>
            Satu naskah UGC (±900 token masuk, ±700 keluar) ≈ <b>${perNaskah.toFixed(4)}</b>.
            Ditagih ke saldo workspace dan ikut mengurangi jatah anggota yang menulisnya.
            Workspace operator tidak ikut ditagih.
          </>
        )}
      </div>
    </div>
  );
}

// Kontak bantuan / isi saldo.
//
// Nomor ini keputusan pemilik, jadi disimpan sebagai config, bukan ditulis di
// kode. Kosong = tombol "Isi saldo / Butuh bantuan" tidak tampil ke pelanggan
// (nilai netral, bukan nomor tebakan). Server yang menormalkan nomornya dan
// menolak yang tidak valid; pesannya ditampilkan apa adanya lewat `save`.
function KontakBantuanCard({ keys, onSave, busy }) {
  const val = (k) => keys.find((x) => x.key === k)?.value || "";
  return (
    <div className="card p4 mb3" style={{ background: "var(--subtle)" }}>
      <div className="row mb2" style={{ justifyContent: "space-between" }}>
        <span className="bold small">Kontak bantuan pelanggan</span>
        <Badge tone={val("support_whatsapp") ? "green" : "zinc"}>{val("support_whatsapp") ? "tombol tampil" : "tombol disembunyikan"}</Badge>
      </div>
      <div className="grid mb2" style={{ gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <form onSubmit={(e) => onSave(e, "support_whatsapp")}>
          <label className="label">Nomor WhatsApp bantuan / isi saldo</label>
          <div className="row">
            <input name="value" className="input" defaultValue={val("support_whatsapp")} placeholder="0812-3456-7890" />
            <button className="btn" style={{ fontSize: 12 }} disabled={busy}>Simpan</button>
          </div>
        </form>
        <form onSubmit={(e) => onSave(e, "support_hours")}>
          <label className="label">Jam layanan</label>
          <div className="row">
            <input name="value" className="input" defaultValue={val("support_hours")} placeholder="Senin–Jumat 09.00–17.00 WIB" maxLength={120} />
            <button className="btn" style={{ fontSize: 12 }} disabled={busy}>Simpan</button>
          </div>
        </form>
      </div>
      <div className="tiny muted">Kosong = tombol 'Isi saldo / Butuh bantuan' tidak tampil ke pelanggan.</div>
    </div>
  );
}

// Mesin promo. Yang membuatnya berguna bukan diskonnya, melainkan syarat
// audiensnya — dan syarat yang salah ketik tidak pernah berbunyi, ia cuma
// diam-diam tidak menembak siapa pun. Karena itu ada tombol pratinjau yang
// menghitung berapa workspace yang KENA sebelum promonya disimpan.
const PREDICATE_HELP = {
  balance_below_pct: ["Saldo tinggal ≤ X%", "dari total kredit yang pernah dibeli workspace itu"],
  max_logins: ["Login ≤ X sesi", "pendatang baru; sesi dihitung terpisah kalau jeda > 6 jam"],
  min_logins: ["Login ≥ X sesi", "pelanggan yang sudah terbiasa"],
  never_topped_up: ["Belum pernah beli", "isi true"],
  min_days_since_signup: ["Umur akun ≥ X hari", ""],
  max_days_since_signup: ["Umur akun ≤ X hari", ""],
  min_days_since_last_topup: ["Tidak beli ≥ X hari", "pelanggan yang menghilang"],
  min_spend_usd: ["Sudah pakai ≥ $X", ""],
};

function PromotionsCard({ tick }) {
  const [st, reload] = useQuery(async () => callApp({ action: "promotions_list" }), [tick]);
  const [open, setOpen] = useState(false);
  const [audience, setAudience] = useState({});
  const [preview, setPreview] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!st?.ok) return null;

  function setPred(k, v) {
    const next = { ...audience };
    if (v === "" || v === null) delete next[k];
    else next[k] = k === "never_topped_up" ? true : Number(v);
    setAudience(next);
    setPreview(null);
  }
  async function doPreview() {
    setBusy(true); setMsg(null);
    try { setPreview(await callApp({ action: "promotion_preview", audience })); }
    catch (e) { setMsg(e.message); }
    setBusy(false);
  }
  async function save(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true); setMsg(null);
    try {
      await callApp({
        action: "promotion_save",
        code: f.get("code"), name: f.get("name"),
        discount_pct: Number(f.get("discount_pct")),
        audience,
        ends_at: f.get("ends_at") || null,
        max_redemptions: f.get("max_redemptions") || null,
        per_workspace_limit: Number(f.get("per_workspace_limit") || 1),
      });
      setMsg("Promo tersimpan."); setOpen(false); setAudience({}); setPreview(null); reload();
    } catch (e2) { setMsg(e2.message); }
    setBusy(false);
  }
  async function toggle(p) {
    setBusy(true);
    try {
      await callApp({
        action: "promotion_save", id: p.id, code: p.code, name: p.name,
        discount_pct: Number(p.discount_pct), audience: p.audience,
        ends_at: p.ends_at, max_redemptions: p.max_redemptions,
        per_workspace_limit: p.per_workspace_limit, active: !p.active,
      });
      reload();
    } catch (e) { setMsg(e.message); }
    setBusy(false);
  }

  return (
    <div className="card p6 mb4">
      <div className="row mb1" style={{ justifyContent: "space-between" }}>
        <div className="bold">Promo</div>
        <button type="button" className="btn" style={{ fontSize: 12 }} onClick={() => setOpen(!open)}>
          {open ? "Batal" : "+ Promo baru"}
        </button>
      </div>
      <p className="tiny muted mb3">
        Diskon yang menargetkan segmen tertentu — mis. saldo tinggal 25%, atau pendatang baru
        yang belum pernah beli. Pelanggan hanya melihat promo yang memang berlaku untuknya.
      </p>
      {msg && <div className={msg === "Promo tersimpan." ? "msg-ok mb3" : "msg-err mb3"}>{msg}</div>}

      {open && (
        <form onSubmit={save} className="card p4 mb3" style={{ background: "var(--subtle)" }}>
          <div className="grid mb2" style={{ gridTemplateColumns: "1fr 2fr 1fr", gap: 8 }}>
            <div><label className="label">Kode</label><input name="code" className="input" placeholder="SALDOTIPIS" required /></div>
            <div><label className="label">Nama</label><input name="name" className="input" placeholder="Saldo menipis — isi ulang" required /></div>
            <div><label className="label">Diskon %</label><input name="discount_pct" className="input" type="number" min="1" max="90" defaultValue="20" required /></div>
          </div>
          <label className="label">Syarat audiens — kosongkan yang tidak dipakai</label>
          <div className="grid mb2" style={{ gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {(st.predicates || []).map((k) => (
              <div key={k}>
                <div className="tiny bold">{PREDICATE_HELP[k]?.[0] || k}</div>
                <input className="input" style={{ fontSize: 12 }}
                  placeholder={k === "never_topped_up" ? "true" : "angka"}
                  value={audience[k] === undefined ? "" : String(audience[k])}
                  onChange={(e) => setPred(k, e.target.value)} />
                {PREDICATE_HELP[k]?.[1] && <div className="tiny muted">{PREDICATE_HELP[k][1]}</div>}
              </div>
            ))}
          </div>
          <div className="grid mb2" style={{ gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
            <div><label className="label">Berakhir</label><input name="ends_at" className="input" type="date" /></div>
            <div><label className="label">Kuota total</label><input name="max_redemptions" className="input" type="number" min="1" placeholder="tanpa batas" /></div>
            <div><label className="label">Per workspace</label><input name="per_workspace_limit" className="input" type="number" min="1" defaultValue="1" /></div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn btn2" disabled={busy} onClick={doPreview}>Pratinjau audiens</button>
            <button className="btn" disabled={busy}>Simpan promo</button>
          </div>
          {preview && (
            <div className={preview.matched === 0 ? "msg-err tiny mt2" : "msg-ok tiny mt2"}>
              {preview.matched} dari {preview.total_workspaces} workspace kena syarat ini
              {preview.matched === 0 ? " — syaratnya terlalu ketat, promo ini tidak akan menembak siapa pun." : ""}
              {preview.sample?.length ? ` (mis. ${preview.sample.map((x) => x.name).join(", ")})` : ""}
            </div>
          )}
        </form>
      )}

      {(st.promotions || []).length === 0 ? (
        <div className="small muted">Belum ada promo.</div>
      ) : (
        <table>
          <thead><tr><th>Kode</th><th>Diskon</th><th>Syarat</th><th>Dipakai</th><th>Omzet</th><th></th></tr></thead>
          <tbody>
            {st.promotions.map((p) => (
              <tr key={p.id} style={p.active ? undefined : { opacity: 0.5 }}>
                <td className="bold">{p.code}<div className="tiny muted">{p.name}</div></td>
                <td>{Number(p.discount_pct)}%</td>
                <td className="tiny muted">
                  {Object.keys(p.audience || {}).length === 0 ? "semua orang"
                    : Object.entries(p.audience).map(([k, v]) => `${PREDICATE_HELP[k]?.[0] || k}: ${v}`).join(" · ")}
                </td>
                <td>{p.redemptions}{p.max_redemptions ? ` / ${p.max_redemptions}` : ""}</td>
                <td>{p.revenue_idr ? rupiah(p.revenue_idr) : "—"}</td>
                <td>
                  <button type="button" className="btn btn2" style={{ fontSize: 11, padding: "3px 8px" }}
                    disabled={busy} onClick={() => toggle(p)}>{p.active ? "Matikan" : "Nyalakan"}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// ---------- Asisten bantuan (operator) ----------
//
// Basis pengetahuan asisten adalah DATA milik operator (tabel help_articles),
// bukan kode. Alasannya: jawaban yang salah atau menu yang berganti nama harus
// bisa dibetulkan hari itu juga, tanpa menunggu PR dan deploy — kalau
// artikelnya hidup di repo, satu salah ketik di jawaban bertahan sampai rilis
// berikutnya dan terus diulang ke setiap pelanggan yang bertanya.
//
// Statistik 7 hari ditaruh di sini, bukan di halaman pelanggan, karena biaya
// asisten ditanggung operator (pelanggan melihat "Gratis — tidak memotong
// saldo"). Tidak ada dompet pelanggan yang menjerit kalau biayanya naik, jadi
// satu-satunya yang akan melihatnya adalah operator — dan hanya kalau angkanya
// ada di depan mata saat menyunting artikel.
const ARTIKEL_KOSONG = { slug: "", judul: "", isi: "", tags: "", aktif: true, urutan: 0 };

function AsistenBantuanAdmin({ tick }) {
  const [list, reload, listErr] = useQuery(async () => (await callApp({ action: "help_articles_list" })).articles || [], [tick]);
  const [stats, reloadStats, statsErr] = useQuery(async () => (await callApp({ action: "help_stats" })).hari7 || {}, [tick]);
  const [cari, setCari] = useState("");
  const [edit, setEdit] = useState(null); // null = editor tertutup; tanpa id = artikel baru
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [seedMsg, setSeedMsg] = useState(null);

  function buka(a) {
    setErr(null);
    setEdit(a ? { ...a, tags: (a.tags || []).join(", ") } : { ...ARTIKEL_KOSONG });
  }

  async function seed() {
    setBusy(true); setSeedMsg(null);
    try {
      const r = await callApp({ action: "help_articles_seed" });
      setSeedMsg({ ok: true, text: `${r.ditambah ?? 0} ditambah, ${r.dilewati ?? 0} dilewati (sudah pernah diedit)` });
      reload();
    } catch (e) { setSeedMsg({ ok: false, text: `Gagal mengisi artikel bawaan: ${e.message}` }); }
    setBusy(false);
  }

  async function simpan(e) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      await callApp({
        action: "help_articles_upsert",
        ...(edit.id ? { id: edit.id } : {}),
        slug: edit.slug.trim(),
        judul: edit.judul.trim(),
        isi: edit.isi,
        tags: edit.tags.split(",").map((t) => t.trim()).filter(Boolean),
        aktif: !!edit.aktif,
        urutan: Number(edit.urutan) || 0,
      });
      setEdit(null);
      reload();
    } catch (e2) { setErr(e2.message); }
    setBusy(false);
  }

  async function hapus() {
    if (!window.confirm(`Hapus artikel "${edit.judul || edit.slug}"? Asisten tidak akan bisa memakainya lagi.`)) return;
    setBusy(true); setErr(null);
    try {
      await callApp({ action: "help_articles_delete", id: edit.id });
      setEdit(null);
      reload();
    } catch (e2) { setErr(e2.message); }
    setBusy(false);
  }

  const q = cari.trim().toLowerCase();
  const tampil = (list || []).filter((a) => !q
    || (a.judul || "").toLowerCase().includes(q)
    || (a.slug || "").toLowerCase().includes(q)
    || (a.tags || []).some((t) => t.toLowerCase().includes(q)));
  const set = (k) => (e) => setEdit({ ...edit, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  return (<>
    <div className="card p6 mb4" style={{ borderColor: "var(--warn)" }}>
      <div className="row mb1" style={{ justifyContent: "space-between" }}>
        <div className="bold">Asisten bantuan</div>
        <Badge tone="amber">operator</Badge>
      </div>
      <p className="tiny muted mb3">7 hari terakhir. Biayanya ditanggung platform — tidak memotong saldo pelanggan.</p>
      {statsErr && <div className="msg-err mb3 tiny">Gagal memuat statistik: {statsErr} <button type="button" className="tiny" style={linkBtn} onClick={reloadStats}>coba lagi</button></div>}
      <div className="row mb3" style={{ gap: 24 }}>
        <div><div className="tiny muted">Pertanyaan</div><div className="bold" style={{ fontSize: 20 }}>{stats ? Number(stats.jumlah || 0) : "…"}</div></div>
        <div><div className="tiny muted">Biaya operator</div><div className="bold" style={{ fontSize: 20 }}>{stats ? (Number(stats.operator_cost_usd) ? hargaLabel(stats.operator_cost_usd) : "—") : "…"}</div></div>
      </div>
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn btn2" disabled={busy} onClick={seed}>Isi dari dokumen bawaan</button>
        <button type="button" className="btn" disabled={busy} onClick={() => buka(null)}>Artikel baru</button>
      </div>
      {seedMsg && <div className={`${seedMsg.ok ? "msg-ok" : "msg-err"} mt3`}>{seedMsg.text}</div>}
    </div>

    {edit && (
      <form className="card p6 mb4" onSubmit={simpan}>
        <div className="bold mb3">{edit.id ? "Sunting artikel" : "Artikel baru"}</div>
        {err && <div className="msg-err mb3">{err}</div>}
        <div className="grid mb3" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12 }}>
          <div><label className="label">Slug</label><input className="input" required value={edit.slug} onChange={set("slug")} placeholder="isi-saldo" /></div>
          <div><label className="label">Judul</label><input className="input" required value={edit.judul} onChange={set("judul")} /></div>
          <div><label className="label">Tags (pisahkan dengan koma)</label><input className="input" value={edit.tags} onChange={set("tags")} placeholder="saldo, pembayaran" /></div>
          <div><label className="label">Urutan</label><input className="input" type="number" value={edit.urutan} onChange={set("urutan")} /></div>
        </div>
        <label className="row small mb3" style={{ gap: 6, cursor: "pointer" }}>
          <input type="checkbox" checked={!!edit.aktif} onChange={set("aktif")} /> Aktif
        </label>
        <label className="label">Isi (markdown)</label>
        <textarea className="input mb2" rows={14} value={edit.isi} onChange={set("isi")} required
          style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 12 }} />
        <p className="tiny muted mb3">
          Asisten hanya menjawab dari artikel yang aktif. Tulis seperti menjawab pelanggan di WhatsApp: singkat, langkah demi langkah, sebut nama menu persis seperti di layar.
        </p>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn" disabled={busy}>{busy ? "Menyimpan…" : "Simpan"}</button>
          {edit.id && <button type="button" className="btn btn2" disabled={busy} onClick={hapus}>Hapus</button>}
          <button type="button" className="btn btn2" disabled={busy} onClick={() => { setEdit(null); setErr(null); }}>Batal</button>
        </div>
      </form>
    )}

    <div className="card p6 mb4">
      <div className="row mb3" style={{ justifyContent: "space-between", gap: 12 }}>
        <div className="bold">Artikel{list ? ` (${tampil.length}/${list.length})` : ""}</div>
        <input className="input" style={{ maxWidth: 260 }} placeholder="Cari judul, slug, atau tag…" value={cari} onChange={(e) => setCari(e.target.value)} />
      </div>
      {!list ? (listErr ? <div className="msg-err">Gagal memuat artikel: {listErr}</div> : <div className="muted small">Memuat…</div>)
        : list.length === 0 ? <div className="small muted">Belum ada artikel. Tekan "Isi dari dokumen bawaan" untuk memulai.</div>
        : (
        <table>
          <thead><tr><th>Judul</th><th>Slug</th><th>Tags</th><th>Status</th><th>Diubah</th></tr></thead>
          <tbody>
            {tampil.map((a) => (
              <tr key={a.id} onClick={() => buka(a)} style={{ cursor: "pointer", ...(a.aktif ? {} : { opacity: 0.55 }) }}>
                <td className="bold">{a.judul}</td>
                <td className="tiny muted">{a.slug}</td>
                <td className="tiny">{(a.tags || []).join(", ") || "—"}</td>
                <td><Badge tone={a.aktif ? "green" : "zinc"}>{a.aktif ? "aktif" : "nonaktif"}</Badge></td>
                <td className="tiny muted">{a.updated_at ? new Date(a.updated_at).toLocaleString("id-ID") : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  </>);
}

function PlatformConfig({ st, reload }) {
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!st?.is_platform_admin) return null;

  async function save(e, key) {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true); setMsg(null);
    try {
      const r = await callApp({ action: "set_platform_config", key, value: f.get("value") });
      // Tidak semua key punya label: kurs, margin, Doku, dan harga penulis AI
      // tidak ada di PLATFORM_KEY_LABELS. Tanpa jaring ini, penyimpanan yang
      // BERHASIL berakhir dengan pesan error — nilainya masuk, tapi operator
      // melihat "Cannot read properties of undefined" dan mengira gagal.
      const nama = PLATFORM_KEY_LABELS[key]?.[0] || key;
      setMsg(r.cleared ? `${nama} dihapus.` : `${nama} tersimpan.`);
      e.target.reset();
      reload();
    } catch (e2) { setMsg(e2.message); }
    setBusy(false);
  }

  return (
    <div className="card p6 mb4" style={{ borderColor: "var(--warn)" }}>
      <div className="row mb1" style={{ justifyContent: "space-between" }}>
        <div className="bold">Konfigurasi Platform</div>
        <Badge tone="amber">operator</Badge>
      </div>
      <p className="tiny muted mb3">
        Key di sini membayar job SEMUA workspace yang memakai kredit — bukan cuma workspace-mu.
        Workspace mode <b>byo_key</b> (termasuk punyamu sekarang) tidak menyentuhnya sama sekali.
        Nilainya tidak pernah ditampilkan balik: yang bisa dilakukan halaman ini mengganti, bukan membaca.
      </p>
      {msg && <div className={msg.includes("tersimpan") || msg.includes("dihapus") ? "msg-ok mb3" : "msg-err mb3"}>{msg}</div>}
      <PricingCard keys={st.keys || []} onSave={save} busy={busy} />
      <WriterPriceCard keys={st.keys || []} onSave={save} busy={busy} />
      <KontakBantuanCard keys={st.keys || []} onSave={save} busy={busy} />
      {(st.keys || []).filter((k) => k.kind !== "plain").map((k) => (
        <div key={k.key} className="card p4 mb3" style={{ background: "var(--subtle)" }}>
          <div className="row mb1" style={{ justifyContent: "space-between" }}>
            <span className="bold small">{PLATFORM_KEY_LABELS[k.key]?.[0] || k.key}</span>
            <Badge tone={k.set ? "green" : "zinc"}>{k.set ? `terpasang · ${k.length} karakter` : "kosong"}</Badge>
          </div>
          <p className="tiny muted mb2">{PLATFORM_KEY_LABELS[k.key]?.[1] || ""}</p>
          <form onSubmit={(e) => save(e, k.key)} className="row">
            <input name="value" className="input" type="password" style={{ fontSize: 12 }}
              placeholder={k.set ? "isi untuk mengganti — kosongkan lalu Simpan untuk menghapus" : "tempel key…"} />
            <button className="btn" style={{ fontSize: 12 }} disabled={busy}>Simpan</button>
          </form>
          {k.updated_at && (
            <div className="tiny muted mt1">
              Terakhir diubah {new Date(k.updated_at).toLocaleString("id-ID")}
              {k.updated_by_email ? ` oleh ${k.updated_by_email}` : " langsung lewat SQL"}
            </div>
          )}
        </div>
      ))}
      <p className="tiny muted">
        Daftar operator sengaja tidak bisa diubah dari sini — hanya lewat SQL. Kalau bisa, satu sesi
        yang dibajak cukup untuk mengunci kamu keluar dari platformmu sendiri.
      </p>
    </div>
  );
}

// Kartu saldo. Hanya muncul kalau workspace ini memang memakai kredit —
// di mode byo_key saldonya selalu nol dan menampilkannya cuma bikin user
// mengira ada tagihan yang belum dibayar, padahal yang menagih adalah
// fal/DashScope langsung ke kartunya sendiri.
// ---------- Batas belanja bulanan ----------
//
// Rem yang dipasang owner sendiri, di atas saldo. Saldo menjawab "boleh
// belanja berapa pun selama uangnya ada"; batas ini menjawab "jangan lebih
// dari segini sebulan, walau saldonya cukup" — berguna saat saldo besar
// dibagi beberapa orang, atau saat Claude lewat MCP ikut menjalankan job.
//
// Yang menegakkan adalah trigger production_jobs_spend_cap (migrasi 0053),
// bukan kartu ini: kartu ini cuma menulis angkanya. Karena itu batasnya
// berlaku juga untuk job dari Claude dan dari cron.
//
// Kosong = tanpa batas, dan itu nilai awal setiap workspace. Aplikasi ini
// tidak memilihkan angka untuk siapa pun.
function SpendCapCard({ ws, tick }) {
  const [d, reload, err] = useQuery(async () => {
    const { data: u } = await supa.auth.getUser();
    const [bud, spent, me] = await Promise.all([
      supa.from("budget_settings").select("spend_cap_usd").eq("workspace_id", ws.id).maybeSingle(),
      supa.rpc("my_month_spent_usd", { ws: ws.id }),
      supa.from("workspace_members").select("role").eq("workspace_id", ws.id).eq("user_id", u?.user?.id || "").maybeSingle(),
    ]);
    if (bud.error) throw new Error(bud.error.message);
    if (spent.error) throw new Error(spent.error.message);
    return {
      cap: bud.data?.spend_cap_usd == null ? null : Number(bud.data.spend_cap_usd),
      spent: Number(spent.data || 0),
      owner: me.data?.role === "owner",
    };
  }, [ws.id, tick]);
  const [val, setVal] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function simpan(cap) {
    setBusy(true); setMsg(null);
    const { error } = await supa.from("budget_settings")
      .upsert({ workspace_id: ws.id, spend_cap_usd: cap }, { onConflict: "workspace_id" });
    setBusy(false);
    if (error) { setMsg({ err: true, text: error.message }); return; }
    setVal("");
    setMsg({ err: false, text: cap == null ? "Batas dihapus — belanja bulanan tidak dibatasi." : `Batas disimpan: ${usd(cap)} per bulan.` });
    reload();
  }
  function submit(e) {
    e.preventDefault();
    const n = Number(String(val).replace(",", "."));
    if (!Number.isFinite(n) || n < 0) { setMsg({ err: true, text: "Isi angka dalam USD, 0 atau lebih. Contoh: 25" }); return; }
    simpan(n);
  }

  if (!d) return err ? <div className="msg-err mb4">Gagal memuat batas belanja: {err}</div> : null;
  const pct = d.cap ? Math.min(100, Math.round((d.spent / d.cap) * 100)) : 0;
  return (
    <div className="card p6 mb4">
      <div className="row mb2" style={{ justifyContent: "space-between" }}>
        <div className="bold">
          Batas belanja bulanan
          <Info tip="Rem tambahan di atas saldo: job berbayar ditolak kalau pemakaian bulan ini akan melewati angka ini, walau saldonya masih cukup. Berlaku juga untuk job yang dijalankan Claude lewat MCP." />
        </div>
        <Badge tone={d.cap == null ? "zinc" : pct >= 90 ? "amber" : "green"}>
          {d.cap == null ? "tanpa batas" : `${usd(d.spent)} dari ${usd(d.cap)}`}
        </Badge>
      </div>
      <p className="tiny muted mb3">
        Terpakai bulan ini (WIB): <b>{usd(d.spent)}</b>, termasuk job yang masih berjalan dan penulis AI.
        {d.cap != null && " Penulis AI (✨) ikut dihitung tapi tidak dihentikan oleh batas ini."}
      </p>
      {d.cap != null && (
        <div className="mb3" style={{ height: 6, borderRadius: 999, background: "var(--subtle-2)", overflow: "hidden" }}>
          <div style={{ width: `${pct}%`, height: "100%", background: pct >= 90 ? "var(--warn)" : "var(--ok)" }} />
        </div>
      )}
      {d.owner ? (
        <form onSubmit={submit} className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <input className="input" style={{ maxWidth: 160 }} inputMode="decimal" placeholder="USD per bulan"
            value={val} onChange={(e) => setVal(e.target.value)} />
          <button className="btn" disabled={busy || !String(val).trim()}>{d.cap == null ? "Pasang batas" : "Ubah batas"}</button>
          {d.cap != null && (
            <button type="button" className="btn btn2" disabled={busy} onClick={() => simpan(null)}>Hapus batas</button>
          )}
        </form>
      ) : (
        <p className="tiny muted">Hanya owner workspace yang bisa mengubah batas ini.</p>
      )}
      {msg && <div className={`${msg.err ? "msg-err" : "msg-ok"} mt3`}>{msg.text}</div>}
    </div>
  );
}

function BillingCard({ ws, tick }) {
  const [bill] = useQuery(async () => callApp({ action: "billing_status" }), [ws.id, tick]);
  // Penawaran ditampilkan di sini, bukan lewat email: belum ada infrastruktur
  // email di app ini, dan penawaran yang muncul tepat di sebelah saldo yang
  // menipis justru lebih dekat ke momen keputusannya.
  const [offers] = useQuery(async () => callApp({ action: "my_offers" }), [ws.id, tick]);
  if (!bill || bill.billing_mode !== "credit") return null;
  const low = Number(bill.balance) < 1;
  const best = offers?.offers?.[0] || null;
  return (
    <div className="card p6 mb4">
      <div className="row mb2" style={{ justifyContent: "space-between" }}>
        <div className="bold">Saldo Kredit</div>
        <Badge tone={low ? "amber" : "green"}>{priceLabel(bill.balance)}</Badge>
      </div>
      <p className="tiny muted mb3">
        Setiap generate live dipotong dari saldo ini. Kalau saldonya kurang dari perkiraan biaya job,
        job-nya ditolak sebelum dikirim ke provider — jadi tidak ada tagihan yang muncul belakangan.
        {low ? " Saldomu menipis: isi ulang sebelum menjalankan job video." : ""}
      </p>
      {best && (
        <div className="card p4 mb3" style={{ background: "var(--ok-line)" }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="bold small">🎁 {best.name}</span>
            <Badge tone="green">−{best.discount_pct}%</Badge>
          </div>
          <div className="tiny muted mt1">
            Kode <b>{best.code}</b> berlaku untuk isi ulang berikutnya
            {best.ends_at ? ` sampai ${new Date(best.ends_at).toLocaleDateString("id-ID")}` : ""}.
            {offers.offers.length > 1 ? ` (${offers.offers.length - 1} penawaran lain juga berlaku)` : ""}
          </div>
        </div>
      )}
      {bill.entries?.length > 0 && (
        <table>
          <thead><tr><th>Waktu</th><th>Jenis</th><th>Jumlah</th><th>Catatan</th></tr></thead>
          <tbody>
            {bill.entries.map((e, i) => (
              <tr key={i}>
                <td className="muted tiny">{new Date(e.created_at).toLocaleString("id-ID")}</td>
                <td className="muted">{e.kind}</td>
                <td className={Number(e.delta_usd) < 0 ? "muted" : "bold"}>
                  {Number(e.delta_usd) < 0 ? "−" : "+"}{priceLabel(Math.abs(Number(e.delta_usd)))}
                </td>
                <td className="muted tiny">{e.note || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// Link pendek terlacak.
//
// Instagram dan TikTok cuma memberi angka klik agregat di level akun — tidak
// bisa diatribusikan ke satu post. Kartu ini tempat link itu dibuat dan
// kliknya dibaca; pengalihannya sendiri di edge function `r`.
function LinksCard({ ws, tick }) {
  const [data, reload, err] = useQuery(async () => callLinks({ action: "list" }), [ws.id, tick]);
  const [target, setTarget] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [copied, setCopied] = useState(null);

  async function create(e) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const out = await callLinks({ action: "create", target_url: target.trim(), label: label.trim() || undefined });
      setTarget(""); setLabel("");
      setMsg({ ok: true, text: `Link dibuat: ${out.url}` });
      reload();
    } catch (e2) {
      setMsg({ ok: false, text: e2.message });
    }
    setBusy(false);
  }

  async function copy(url) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(url);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      // Clipboard ditolak (izin, atau bukan konteks aman). Jangan diam —
      // user perlu tahu kenapa tombolnya seperti tidak melakukan apa-apa.
      setMsg({ ok: false, text: "Browser menolak menyalin. Salin manual dari kolom link." });
    }
  }

  const links = data?.links || [];
  return (
    <div className="card p6 mb4">
      <div className="bold mb2">Link Terlacak</div>
      <p className="tiny muted mb3">
        Pakai link ini di bio dan caption, bukan URL aslinya. Instagram dan TikTok tidak pernah
        memberi tahu link mana yang diklik dari post mana — ini satu-satunya cara tahu konten mana
        yang benar-benar menghasilkan klik, bukan cuma yang ramai.
      </p>

      <form onSubmit={create} className="mb3">
        <label className="label">URL tujuan</label>
        <input className="input mb2" type="url" required placeholder="https://tokoku.id/promo"
          value={target} onChange={(e) => setTarget(e.target.value)} />
        <label className="label">Nama pengingat (opsional)</label>
        <input className="input mb2" placeholder="bio Ramadan"
          value={label} onChange={(e) => setLabel(e.target.value)} />
        <button className="btn" disabled={busy}>{busy ? "Membuat…" : "Buat link"}</button>
      </form>

      {msg && <div className={msg.ok ? "msg-ok mb3" : "msg-err mb3"}>{msg.text}</div>}
      {err && <div className="msg-err mb3">Gagal memuat link: {err}</div>}

      {links.length === 0 ? (
        <p className="tiny muted">Belum ada link. Yang pertama sebaiknya link bio — itu yang paling sering diklik.</p>
      ) : (
        <table>
          <thead>
            <tr><th>Link</th><th>Tujuan</th><th>Klik</th><th>Pengunjung</th><th>Bot</th><th>Terakhir</th></tr>
          </thead>
          <tbody>
            {links.map((l) => (
              <tr key={l.id}>
                <td>
                  <button type="button" onClick={() => copy(l.url)}
                    style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: "var(--brand)", fontWeight: 600 }}
                    title="Klik untuk menyalin">
                    /r/{l.code}
                  </button>
                  {copied === l.url && <span className="tiny muted"> tersalin</span>}
                  {l.label && <div className="tiny muted">{l.label}</div>}
                </td>
                <td className="tiny muted" style={{ maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis" }}>
                  {l.target_url}
                </td>
                <td className="bold">{l.clicks}</td>
                <td>{l.visitors}</td>
                {/* Bot ditampilkan, bukan disembunyikan: kalau angkanya jauh lebih
                    besar dari klik manusia, itu pertanda linknya banyak ditempel
                    di grup chat — informasi yang berguna, bukan sampah. */}
                <td className="muted tiny">{l.bot_clicks}</td>
                <td className="muted tiny">
                  {l.last_click_at ? new Date(l.last_click_at).toLocaleString("id-ID") : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// Settings dipecah jadi tab, bukan satu kolom kartu yang panjang.
//
// KENAPA
//
// Halaman ini sudah berisi 13 kartu yang tidak saling berhubungan: password
// akun, key provider, batas budget, koneksi sosial, pustaka prompt, katalog
// harga. Digulung jadi satu, mencari "di mana setelan X" berarti menggulir
// melewati sembilan kartu yang tidak dicari — dan tiap kartu itu menembak
// query-nya sendiri saat halaman dibuka, padahal cuma satu yang dilihat.
//
// Tab menyelesaikan dua-duanya sekaligus: yang dicari punya alamat, dan yang
// tidak dibuka tidak ikut dimuat (panel non-aktif tidak dipasang sama sekali).
const SETTINGS_TABS = [
  ["akun", "Akun"],
  // Selalu terlihat, juga di paket 1 kursi — di situlah orang mencari saat
  // ingin tahu apakah workspace-nya bisa dibagi, dan tab yang muncul-hilang
  // tergantung paket membuat pertanyaan itu tidak punya alamat.
  ["tim", "Tim & Kursi"],
  // Isinya setelan operator (penulis AI, mode live/mock) dan Budget Guard lama
  // yang hanya berlaku di byo_key. Pelanggan kredit tidak boleh memasang key
  // sendiri, jadi tab ini hanya kebingungan bagi mereka. Batas belanja milik
  // pelanggan ada di Akun.
  ["provider", "Provider & Biaya", "byo"],
  ["koneksi", "Koneksi"],
  ["pustaka", "Pustaka Prompt"],
  // Kolom harganya MENGUBAH tagihan semua pelanggan (lihat migrasi 0052), jadi
  // hanya operator. Database menolak perubahan dari yang lain; menyembunyikan
  // tabnya menghindarkan pelanggan dari kolom yang tidak bisa disimpan.
  ["katalog", "Katalog Model", "platform"],
  // Hanya muncul untuk operator platform. Tabnya disaring di render, dan
  // server tetap memeriksa sendiri di setiap aksi — tab yang disembunyikan
  // adalah kerapian, bukan pengamanan.
  ["pelanggan", "Pelanggan", "platform"],
  // Basis pengetahuan dan biaya asisten bantuan — keduanya milik operator.
  ["bantuan", "Asisten bantuan", "platform"],
  // Isinya tinggal kartu operator sejak kartu Claude (MCP) pindah ke Koneksi,
  // jadi ikut disaring — tab kosong di depan pelanggan lebih membingungkan
  // daripada tab yang tidak ada.
  ["lanjutan", "Lanjutan", "platform"],
];

const SETTINGS_HINTS = {
  akun: "Password, langganan, saldo, dan batas belanja bulanan.",
  tim: "Undang anggota, lihat pemakaian per orang, atur jatah kredit.",
  provider: "Penulis AI dan batas biaya bulanan.",
  koneksi: KONEKSI_SOSIAL_AKTIF
    ? "Instagram/TikTok, Google Calendar, Claude (MCP), dan link pendek."
    : "Claude (MCP), Google Calendar, dan link pendek.",
  pustaka: "Contoh prompt siap pakai per kategori. Gratis — tidak memanggil AI.",
  katalog: "Operator: harga model. Harga ini yang ditagih ke semua pelanggan.",
  pelanggan: "Operator platform: akses, saldo, dan webhook pembayaran pelanggan.",
  bantuan: "Operator: artikel yang dipakai asisten bantuan, dan biayanya 7 hari terakhir.",
  lanjutan: "Konfigurasi platform dan promosi (operator).",
};

// Tab mana yang terbuka disimpan di URL (#/settings?tab=koneksi), BUKAN di
// state saja. Alasannya bukan kerapian: OAuth Instagram/TikTok/Calendar
// kembali ke halaman ini dengan hasilnya di query string, dan kalau tabnya
// tidak ikut ditentukan, pesan "berhasil terhubung" muncul di panel yang
// sedang tidak dilihat siapa pun.
function tabFromQuery(query) {
  const p = new URLSearchParams(query || "");
  if (p.get("social_connected") || p.get("social_error")
    || p.get("calendar_connected") || p.get("calendar_error")) return "koneksi";
  const t = p.get("tab");
  return SETTINGS_TABS.some(([k]) => k === t) ? t : "akun";
}

// Tab operator yang dibuka lewat URL oleh yang bukan operator akan
// menghasilkan panel kosong — jadi dikembalikan ke Akun. Ini kenyamanan,
// bukan pengamanan: server menolak aksinya sendiri.
//
// Pengecualian: `lanjutan` dulu rumah kartu Claude (MCP), dan tautan lama ke
// sana masih beredar. Pelanggan yang membukanya sedang mencari kartu itu, jadi
// diantar ke tempat barunya, bukan ke Akun.
function safeTab(tab, visible) {
  if (visible.some(([k]) => k === tab)) return tab;
  return tab === "lanjutan" ? "koneksi" : "akun";
}

// "platform" = operator saja. "byo" = operator, atau workspace byo_key yang
// memang memasang key sendiri. Selama status billing belum termuat, tab
// "byo" disembunyikan: lebih baik muncul sebentar kemudian daripada muncul
// lalu hilang di depan pelanggan kredit.
function tabVisible(gate, isPlatformAdmin, billingMode) {
  if (!gate) return true;
  if (isPlatformAdmin) return true;
  if (gate === "byo") return billingMode === "byo_key";
  return false;
}

export function Settings({ ws, refresh, tick, spend, spendError, query }) {
  const [models, reload, modelsError] = useQuery(async () =>
    unwrap(await supa.from("provider_models_ranked").select("*").order("task").order("est_price_usd")), [ws.id, tick]);
  const [budget] = useQuery(async () =>
    unwrap(await supa.from("budget_settings").select("*").eq("workspace_id", ws.id).maybeSingle(), null), [ws.id, tick]);
  const [keyState, setKeyState] = useState(null);
  const [msg, setMsg] = useState(null);
  // Diambil sekali di sini, bukan di dalam tiap kartu operator: kalau tiap
  // kartu memanggil endpointnya sendiri, setiap pelanggan biasa akan memicu
  // permintaan yang pasti ditolak hanya untuk memunculkan kartu yang memang
  // tidak akan muncul.
  const [platform, reloadPlatform] = useQuery(async () => callApp({ action: "platform_config_status" }), [tick]);
  // Default byo_key selagi status masih dimuat: itu tampilan yang sudah ada
  // sekarang, jadi tidak ada kedipan kartu yang muncul lalu hilang.
  const creditMode = keyState?.billing_mode === "credit";

  // Nilai awal dibaca dari query SEKALI saat mount, sebelum kartu koneksi
  // membersihkan query-nya sendiri lewat replaceState.
  const [tab, setTab] = useState(() => tabFromQuery(query));
  const visibleTabs = SETTINGS_TABS.filter(([, , gate]) => tabVisible(gate, platform?.is_platform_admin, keyState?.billing_mode));
  const shownTab = safeTab(tab, visibleTabs);
  const goTab = useCallback((key) => {
    setTab(key);
    window.history.replaceState(null, "", `#/settings?tab=${key}`);
  }, []);

  useEffect(() => {
    callGenerate({ action: "status" }).then(setKeyState).catch(() => setKeyState({ fal_key: false, mode: "mock" }));
  }, [tick]);

  async function saveBudget(e) {
    e.preventDefault(); const f = new FormData(e.target);
    const cap = Number(f.get("cap") || 200);
    if (!Number.isFinite(cap) || cap < 0) { setMsg("Batas bulanan harus angka ≥ 0."); return; }
    const { error } = await supa.from("budget_settings").upsert({
      workspace_id: ws.id,
      monthly_cap_usd: cap,
      hard_stop: f.get("hard_stop") === "on",
    });
    if (error) { setMsg(error.message); return; }
    setMsg("Budget disimpan."); refresh();
  }
  async function saveKey(e, provider) {
    e.preventDefault(); const f = new FormData(e.target);
    try {
      const r = await callGenerate({ action: "set_key", provider, key: f.get("key") });
      const nama = provider === "hf" ? "Token Hugging Face" : "FAL key";
      // `verified: false` = providernya tidak bisa dihubungi saat disimpan,
      // BUKAN key-nya ditolak — yang ditolak tidak akan sampai ke sini.
      setMsg(r.verified === false
        ? `${nama} tersimpan, tapi BELUM terbukti benar. ${r.verify_note || "Providernya tidak menjawab dengan jelas."} Kalau generate nanti gagal dengan error kredensial, simpan ulang key-nya.`
        : `${nama} tersimpan aman di server, dan sudah diuji ke providernya.`);
      e.target.reset();
      setKeyState((s) => ({ ...s, [provider === "hf" ? "hf_token" : "fal_key"]: true }));
    } catch (e2) { setMsg(e2.message); }
  }
  async function setMode(mode) {
    try {
      await callGenerate({ action: "set_mode", mode });
      setMsg(`Mode diubah ke ${mode}.`); refresh();
      setKeyState((s) => ({ ...s, mode }));
    } catch (e2) { setMsg(e2.message); }
  }
  async function savePrice(id, val) {
    const price = Number(val);
    if (!Number.isFinite(price) || price < 0) { setMsg("Harga harus angka ≥ 0."); return; }
    const { error } = await supa.from("provider_models").update({ est_price_usd: price }).eq("id", id);
    if (error) { setMsg(error.message); return; }
    reload();
  }

  if (!models) return modelsError ? <div className="msg-err">Gagal memuat settings: {modelsError}</div> : <div className="muted">Memuat…</div>;
  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 800 }} className="mb4">Settings</h1>
      <TabStrip current={shownTab} onGo={goTab} tabs={visibleTabs} hints={SETTINGS_HINTS} />

      {shownTab === "akun" && (<>
        <AccountAdmin ws={ws} tick={tick} />
        <SubscriptionCard tick={tick} />
        <BillingCard ws={ws} tick={tick} />
        <SpendCapCard ws={ws} tick={tick} />
      </>)}

      {shownTab === "tim" && <MembersCard tick={tick} />}

      {shownTab === "pelanggan" && platform?.is_platform_admin && <CustomersAdmin tick={tick} />}

      {shownTab === "bantuan" && platform?.is_platform_admin && <AsistenBantuanAdmin tick={tick} />}

      {/* Claude (MCP) ada di sini, bukan di Lanjutan: ia koneksi ke aplikasi
          luar seperti Instagram dan Calendar, lengkap dengan daftar "aplikasi
          terhubung" dan tombol cabut. Di tab Lanjutan ia duduk di samping
          kartu operator, dan nama tab itu sendiri menyuruh pelanggan untuk
          tidak membukanya. */}
      {shownTab === "koneksi" && (<>
        <McpSettings ws={ws} tick={tick} />
        {/* Disembunyikan, bukan dihapus — lihat KONEKSI_SOSIAL_AKTIF. */}
        {KONEKSI_SOSIAL_AKTIF && <SocialConnections ws={ws} tick={tick} query={query} />}
        <CalendarConnection ws={ws} tick={tick} query={query} />
        <LinksCard ws={ws} tick={tick} />
      </>)}

      {shownTab === "pustaka" && <LibraryCard ws={ws} tick={tick} />}

      {shownTab === "lanjutan" && (<>
        <PlatformConfig st={platform} reload={reloadPlatform} />
        {platform?.is_platform_admin && <PromotionsCard tick={tick} />}
      </>)}

      {shownTab === "provider" && (<>
      <AiWriterSettings keyState={keyState} onSaved={() => callGenerate({ action: "status" }).then(setKeyState).catch(() => {})} />
      {msg && <div className="msg-ok mb3">{msg}</div>}
      <div className="grid mb4" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(340px,1fr))" }}>
        <div className="card p6">
          <div className="bold mb2">Mode Generate & Provider Gambar</div>
          <div className="small mb3">Mode saat ini: <Badge tone={keyState?.mode === "live" ? "green" : "zinc"}>{keyState?.mode || "…"}</Badge>
            <span className="tiny muted"> — mock memakai foto contoh, live memanggil provider asli.</span>
          </div>

          {/* Di mode kredit, key-nya milik platform. Menampilkan kolom key di
              sini bukan cuma mubazir — user yang mengisinya akan mengira job-nya
              dibayar dari key itu, padahal saldo yang dipotong. */}
          {creditMode ? (
            <p className="small muted mb3">
              Workspace ini memakai <b>kredit</b>: API key provider disediakan platform,
              jadi kamu tidak perlu memasang key sendiri. Yang menentukan job bisa jalan
              atau tidak adalah saldo di tab <b>Akun</b>.
            </p>
          ) : (<>
          <div className="card p4 mb3" style={{ background: "var(--subtle)" }}>
            <div className="row mb2" style={{ justifyContent: "space-between" }}>
              <span className="bold small">Hugging Face — gratis</span>
              <Badge tone={keyState?.hf_token ? "green" : "amber"}>{keyState?.hf_token ? "terpasang" : "belum"}</Badge>
            </div>
            <p className="tiny muted mb2">Gambar saja, sesuai kuota gratis akun HF. Buat token di huggingface.co/settings/tokens dengan izin <b>“Make calls to Inference Providers”</b>.</p>
            <form onSubmit={(e) => saveKey(e, "hf")} className="row">
              <input name="key" className="input" type="password" placeholder="hf_…" required style={{ fontSize: 12 }} />
              <button className="btn" style={{ fontSize: 12 }}>Simpan</button>
            </form>
          </div>

          <div className="card p4 mb3" style={{ background: "var(--subtle)" }}>
            <div className="row mb2" style={{ justifyContent: "space-between" }}>
              <span className="bold small">fal.ai — berbayar</span>
              <Badge tone={keyState?.fal_key ? "green" : "amber"}>{keyState?.fal_key ? "terpasang" : "belum"}</Badge>
            </div>
            <p className="tiny muted mb2">Gambar, video, suara, dan lip sync. Ambil key di fal.ai/dashboard/keys.</p>
            <form onSubmit={(e) => saveKey(e, "fal")} className="row">
              <input name="key" className="input" type="password" placeholder="key fal.ai…" required style={{ fontSize: 12 }} />
              <button className="btn" style={{ fontSize: 12 }}>Simpan</button>
            </form>
          </div>

          <p className="tiny muted mb2">Semua key disimpan di tabel terkunci server — tidak pernah dikirim balik ke browser.</p>
          </>)}
          {/* Mode mock hanya untuk operator platform, dan itu ditegakkan di
              database (migrasi 0042), bukan di sini. Menyembunyikan tombolnya
              adalah kerapian: pelanggan yang menekannya akan mendapat
              penolakan yang benar tapi membingungkan, karena tombolnya sendiri
              yang menjanjikan sesuatu yang tidak pernah boleh terjadi. */}
          {platform?.is_platform_admin ? (
            <div className="row">
              <button className="btn btn2" onClick={() => setMode("mock")} type="button">Mode Mock</button>
              <button className="btn" onClick={() => setMode("live")} type="button">Aktifkan Live</button>
            </div>
          ) : (
            <p className="tiny muted" style={{ marginBottom: 0 }}>
              Generate selalu memanggil provider sungguhan dan memotong saldo. Model gratis
              (Hugging Face) tidak memotong apa pun.
            </p>
          )}
        </div>
        {/* Batas bulanan itu rem sukarela atas uang user sendiri. Di mode kredit
            yang membatasi adalah saldo, dan saldo tidak boleh bisa dimatikan
            lewat checkbox — jadi kartunya memang tidak ada di sana. */}
        {!creditMode && (
        <div className="card p6">
          <div className="bold mb3">Budget Guard</div>
          <form onSubmit={saveBudget}>
            <label className="label">Batas bulanan (USD)</label>
            <input name="cap" type="number" min={0} className="input mb3" style={{ maxWidth: 160 }} defaultValue={Number(budget?.monthly_cap_usd ?? 200)} />
            <label className="row small mb3" style={{ gap: 8 }}>
              <input type="checkbox" name="hard_stop" defaultChecked={budget?.hard_stop ?? true} />
              Hard stop: tolak generate live yang melewati batas
            </label>
            <button className="btn">Simpan</button>
          </form>
          {spendError ? (
            <div className="msg-err tiny mt3">Gagal memuat biaya: {spendError}</div>
          ) : (
            <div className="tiny muted mt3">Terpakai bulan ini: <b>{usd(spend.spent)}</b> dari {usd(spend.cap)}</div>
          )}
        </div>
        )}
      </div>
      </>)}

      {shownTab === "katalog" && (
      <div className="card p6">
        <div className="bold mb1">Katalog Model</div>
        <p className="tiny muted mb3">Harga indikatif (riset Jul 2026) untuk estimasi + budget guard. Verifikasi dengan harga resmi provider, lalu perbarui di sini.</p>
        {/* Kolom "Rekaman" dan "Terbuang" datang dari view model_scorecard
            (migrasi 0049), dihitung dari job yang sudah selesai. Ditaruh persis
            di sebelah kolom harga karena di sinilah keputusan "model ini masih
            layak dipakai?" diambil, dan harga panggilan sendirian tidak pernah
            cukup untuk menjawabnya: Kling v3 Pro $0,168/detik terlihat wajar
            sampai terbaca bahwa 7 dari 8 job-nya tidak menghasilkan apa-apa.
            Kolom "Terbuang" adalah estimasi job GAGAL — sebagian besar tidak
            pernah ditagih fal (job yang ditolak 422 tidak pernah dirender),
            jadi bacalah sebagai "uang yang nyaris keluar", bukan tagihan. */}
        <table>
          <thead><tr><th>Model</th><th>Task</th><th>Provider</th><th>Tier</th><th>Harga (USD/unit)</th><th>Rekaman</th><th data-tip="Jumlah estimasi job yang gagal. Tidak ditagih ke pelanggan — pemakaian baru dicatat saat job berhasil.">Estimasi gagal</th></tr></thead>
          <tbody>
            {models.map((m) => (
              <tr key={m.id}>
                <td className="bold">{m.label}</td>
                <td className="muted">{m.task}</td>
                <td className="muted">{m.provider}</td>
                <td><Badge tone={m.quality_tier === "premium" ? "violet" : m.quality_tier === "budget" ? "zinc" : "blue"}>{m.quality_tier}</Badge></td>
                <td>
                  <span className="row" style={{ gap: 6 }}>
                    <input type="number" step="0.001" min={0} defaultValue={m.est_price_usd} className="input" style={{ width: 90, padding: "4px 8px", fontSize: 12 }}
                      onBlur={(e) => Number(e.target.value) !== Number(m.est_price_usd) && savePrice(m.id, e.target.value)} />
                    <span className="tiny muted">{m.unit}</span>
                  </span>
                </td>
                <td className="tiny">
                  {!Number(m.attempts) ? <span className="muted">belum dipakai</span>
                    : <span style={!Number(m.succeeded) ? { color: "var(--danger, #b91c1c)", fontWeight: 600 } : undefined}>
                        {Number(m.succeeded)}/{Number(m.attempts)} jadi
                      </span>}
                </td>
                <td className="tiny muted">{Number(m.failed_estimate_usd ?? m.wasted_usd) > 0 ? usd(Number(m.failed_estimate_usd ?? m.wasted_usd)) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
    </div>
  );
}

// Foto profil dengan cadangan huruf awal. avatar_url bisa menunjuk berkas yang
// sudah terhapus (Kirana & Lanny, terhapus sebelum perlindungan media_refs
// #73): tanpa onError yang tampil gambar pecah, bukan huruf awal.
export function AvatarIsi({ url, nama }) {
  const [rusak, setRusak] = useState(false);
  if (!url || rusak) return <>{String(nama || "?")[0]}</>;
  return <img src={url} alt="" onError={() => setRusak(true)} />;
}
