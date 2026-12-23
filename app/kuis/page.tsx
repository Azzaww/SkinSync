"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import {
  PRODUCTS,
  PRODUCT_META,
  SKINS,
  SKIN_META,
  formatDayList,
  getActiveDays,
  type Product,
  type Skin,
} from "@/lib/rutin";

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

export default function Kuis() {
  const router = useRouter();
  const [skin, setSkin] = useState<Skin | "">("");
  const [products, setProducts] = useState<Product[]>([]);
  const [hasProfile, setHasProfile] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    document.title = "Profil Kulit — SkinSync";
    let active = true;

    async function loadExisting() {
      const db = supabase();
      const {
        data: { user },
      } = await db.auth.getUser();
      if (!active) return;
      if (!user) {
        router.push("/login");
        return;
      }

      const { data, error } = await db
        .from("profiles")
        .select("skin, products")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!active) return;
      if (error) {
        setMsg("Profil sebelumnya gagal dimuat. Kamu tetap bisa mengisi ulang di bawah.");
      } else if (data) {
        setHasProfile(true);
        if (data.skin in SKINS) setSkin(data.skin as Skin);
        if (Array.isArray(data.products)) {
          setProducts(data.products.filter((p): p is Product => p in PRODUCTS));
        }
      }
      setLoading(false);
    }

    loadExisting();
    return () => {
      active = false;
    };
  }, [router]);

  function toggleProduct(p: Product) {
    setProducts((prev) =>
      prev.includes(p) ? prev.filter((item) => item !== p) : [...prev, p]
    );
    if (msg) setMsg("");
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!skin) {
      setMsg("Pilih jenis kulitmu terlebih dahulu.");
      return;
    }
    if (!products.length) {
      setMsg("Pilih minimal satu produk yang kamu miliki.");
      return;
    }

    setBusy(true);
    setMsg("");
    const db = supabase();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) {
      setBusy(false);
      router.push("/login");
      return;
    }

    const { error } = await db
      .from("profiles")
      .upsert({ user_id: user.id, skin, products });

    if (error) {
      setBusy(false);
      setMsg("Profil belum tersimpan. Periksa koneksi dan coba lagi.");
      return;
    }

    router.push("/jadwal?tersimpan=1");
  }

  if (loading) {
    return (
      <div className="stack" role="status" aria-label="Memuat profil kulit">
        <div className="skeleton skeleton-hero" />
        <div className="skeleton skeleton-card" />
      </div>
    );
  }

  const hasRetinol = products.includes("retinol");
  const hasExfo = products.includes("exfo");
  const activePlan = skin ? getActiveDays({ skin, products }) : null;

  return (
    <form onSubmit={save} className="quiz-form" noValidate>
      <div className="page-head">
        <span className="eyebrow">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
          </svg>
          {hasProfile ? "Perbarui Profil" : "Langkah Awal"}
        </span>
        <h1>Kenali kulitmu</h1>
        <p>
          Pilih jenis kulit dan produk yang sudah ada di meja riasmu. SkinSync akan menyusun urutan pagi dan malam yang paling sesuai.
        </p>
      </div>

      <div className="quiz-progress-bar" aria-label="Status pengisian profil">
        <span className={skin ? "quiz-step-pill done" : "quiz-step-pill"}>
          <span className="quiz-step-dot" aria-hidden="true">{skin ? "✓" : "1"}</span>
          Jenis kulit
        </span>
        <span className="quiz-step-line" aria-hidden="true" />
        <span className={products.length > 0 ? "quiz-step-pill done" : "quiz-step-pill"}>
          <span className="quiz-step-dot" aria-hidden="true">{products.length > 0 ? "✓" : "2"}</span>
          Produk ({products.length})
        </span>
      </div>

      {msg && (
        <div className="alert" role="alert">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v4.5M12 16h.01" />
          </svg>
          <span className="alert-body">{msg}</span>
        </div>
      )}

      <fieldset className="quiz-section">
        <legend className="quiz-legend">
          <span className="quiz-legend-body">
            <span className="step-badge">Langkah 01</span>
            <h2>Apa jenis kulitmu?</h2>
          </span>
          {skin && <span className="count-pill">{SKINS[skin]}</span>}
        </legend>

        <div className="choice-grid">
          {(Object.entries(SKINS) as [Skin, string][]).map(([value, label]) => {
            const meta = SKIN_META[value];
            return (
              <label key={value} className="choice-card">
                <input
                  className="choice-input"
                  type="radio"
                  name="skin"
                  value={value}
                  checked={skin === value}
                  onChange={() => {
                    setSkin(value);
                    if (msg) setMsg("");
                  }}
                  required
                />
                <span className="choice-control" aria-hidden="true">
                  <span className="choice-control-dot" />
                </span>
                <span className="choice-content">
                  <span className="choice-title-row">
                    <span className="choice-title">{label}</span>
                    {meta.note && <span className="mini-tag gentle">{meta.note}</span>}
                  </span>
                  <span className="choice-desc">{meta.desc}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="quiz-section">
        <legend className="quiz-legend">
          <span className="quiz-legend-body">
            <span className="step-badge">Langkah 02</span>
            <h2>Produk apa yang kamu punya?</h2>
          </span>
          <span className="count-pill">{products.length} dipilih</span>
        </legend>

        <div className="choice-grid products">
          {(Object.entries(PRODUCTS) as [Product, string][]).map(([value, label]) => {
            const meta = PRODUCT_META[value];
            return (
              <label key={value} className="choice-card">
                <input
                  className="choice-input"
                  type="checkbox"
                  name="products"
                  value={value}
                  checked={products.includes(value)}
                  onChange={() => toggleProduct(value)}
                />
                <span className="choice-control square" aria-hidden="true">
                  <CheckIcon />
                </span>
                <span className="choice-content">
                  <span className="choice-title-row">
                    <span className="choice-title">{label}</span>
                    {meta.tag && (
                      <span className={`mini-tag ${meta.tagKind ?? ""}`}>
                        {meta.tag}
                      </span>
                    )}
                  </span>
                  <span className="choice-desc">{meta.desc}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="quiz-tip">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3l7 3.5v5.5c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6.5L12 3z" />
          <path d="M9.5 12l1.8 1.8 3.7-3.8" />
        </svg>
        <p>
          <strong>Catatan SkinSync: </strong>
          {activePlan && (hasRetinol || hasExfo)
            ? `Berdasarkan pilihanmu: ${
                hasExfo
                  ? `Eksfoliasi AHA/BHA dijadwalkan ${activePlan.exfoDays.length}×/minggu (${formatDayList(activePlan.exfoDays)})`
                  : ""
              }${hasExfo && hasRetinol ? " dan " : ""}${
                hasRetinol
                  ? `Retinol ${activePlan.retinolDays.length}×/minggu (${formatDayList(activePlan.retinolDays)})`
                  : ""
              }. Bahan aktif tidak pernah jatuh di malam yang sama dan diselingi malam istirahat.`
            : "Eksfoliasi AHA/BHA otomatis dijadwalkan hanya 1–2× seminggu (tidak setiap hari) dan dipisah dari malam retinol agar skin barrier tetap nyaman."}
        </p>
      </div>

      <div className="quiz-save-bar">
        <div className="quiz-save-summary">
          <span>
            Kulit: <strong>{skin ? SKINS[skin] : "Belum dipilih"}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong>{products.length}</strong> produk dipilih
          </span>
        </div>
        <div className="actions">
          {hasProfile && (
            <Link className="btn secondary" href="/jadwal">
              Kembali
            </Link>
          )}
          <button className="btn" type="submit" disabled={busy}>
            {busy && <span className="spinner" aria-hidden="true" />}
            {busy
              ? "Menyimpan..."
              : hasProfile
              ? "Simpan perubahan"
              : "Buat jadwalku"}
          </button>
        </div>
      </div>
    </form>
  );
}
