"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  DAY_LABELS,
  PRODUCTS,
  PRODUCT_META,
  SKINS,
  SKIN_META,
  routine,
  today,
  type Product,
  type Profile,
} from "@/lib/rutin";

type ChecklistRow = {
  day: string;
  done: string[];
};

function formatDateId(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function getDateKeyOffset(daysAgo: number) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return {
    key: d.toLocaleDateString("en-CA"),
    dayIdx: d.getDay(),
  };
}

function computeStreak(doneByDay: Map<string, number>) {
  let streak = 0;
  const startOffset = (doneByDay.get(today()) ?? 0) > 0 ? 0 : 1;
  for (let i = startOffset; i < 365; i++) {
    const { key } = getDateKeyOffset(i);
    if ((doneByDay.get(key) ?? 0) > 0) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

export default function ProfilPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [email, setEmail] = useState("");
  const [createdAt, setCreatedAt] = useState("");
  const [updatedAt, setUpdatedAt] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [history, setHistory] = useState<ChecklistRow[]>([]);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    document.title = "Profil Saya — SkinSync";
    let active = true;

    async function load() {
      const db = supabase();
      const {
        data: { user },
      } = await db.auth.getUser();
      if (!active) return;
      if (!user) {
        router.push("/login");
        return;
      }

      setEmail(user.email ?? "");
      setCreatedAt(user.created_at ?? "");

      const [p, c] = await Promise.all([
        db
          .from("profiles")
          .select("skin, products, updated_at")
          .eq("user_id", user.id)
          .maybeSingle(),
        db
          .from("checklists")
          .select("day, done")
          .eq("user_id", user.id)
          .order("day", { ascending: false })
          .limit(60),
      ]);

      if (!active) return;
      if (p.error || c.error) {
        setMsg("Sebagian data profil gagal dimuat. Muat ulang halaman.");
      }

      if (p.data && p.data.skin in SKINS) {
        setProfile({
          skin: p.data.skin as Profile["skin"],
          products: Array.isArray(p.data.products)
            ? p.data.products.filter((item): item is Product => item in PRODUCTS)
            : [],
        });
        setUpdatedAt(p.data.updated_at ?? "");
      }

      if (Array.isArray(c.data)) {
        setHistory(
          c.data.map((row) => ({
            day: String(row.day),
            done: Array.isArray(row.done) ? row.done : [],
          }))
        );
      }

      setLoading(false);
    }

    load();
    return () => {
      active = false;
    };
  }, [router]);

  async function logout() {
    setLoggingOut(true);
    await supabase().auth.signOut();
    router.push("/login");
  }

  if (loading) {
    return (
      <div className="stack" role="status" aria-label="Memuat profil saya">
        <div className="skeleton skeleton-hero" />
        <div className="stats-grid">
          <div className="skeleton" style={{ height: 104 }} />
          <div className="skeleton" style={{ height: 104 }} />
          <div className="skeleton" style={{ height: 104 }} />
          <div className="skeleton" style={{ height: 104 }} />
        </div>
        <div className="profile-grid">
          <div className="skeleton skeleton-card" />
          <div className="skeleton skeleton-card" />
        </div>
      </div>
    );
  }

  const displayName = email ? email.split("@")[0] : "Pengguna SkinSync";
  const initial = (displayName[0] ?? "S").toUpperCase();

  const doneByDay = new Map<string, number>();
  let totalStepsDone = 0;
  let activeDays = 0;
  for (const row of history) {
    const count = row.done.length;
    doneByDay.set(row.day, count);
    totalStepsDone += count;
    if (count > 0) activeDays++;
  }
  const streak = computeStreak(doneByDay);

  const last7Days = Array.from({ length: 7 }, (_, idx) => {
    const offset = 6 - idx;
    const { key, dayIdx } = getDateKeyOffset(offset);
    const doneCount = doneByDay.get(key) ?? 0;
    const expected = profile
      ? (() => {
          const r = routine(profile, dayIdx);
          return r.am.length + r.pm.length;
        })()
      : 0;
    const pct = expected > 0 ? Math.min(100, Math.round((doneCount / expected) * 100)) : 0;
    return {
      key,
      label: DAY_LABELS[dayIdx],
      doneCount,
      expected,
      pct,
      isToday: offset === 0,
    };
  });

  return (
    <div className="stack-lg">
      {/* Banner Identitas Akun */}
      <section className="profile-banner" aria-label="Informasi profil">
        <div className="profile-identity">
          <span className="avatar-circle lg" aria-hidden="true">
            {initial}
          </span>
          <div className="profile-identity-text">
            <h1>{displayName}</h1>
            <p className="profile-email-line">{email}</p>
            <div className="profile-chips">
              {profile ? (
                <span className="skin-chip">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
                  </svg>
                  Kulit {SKINS[profile.skin]}
                </span>
              ) : (
                <span className="mini-tag">Profil kulit belum diatur</span>
              )}
              {createdAt && (
                <span className="date-chip">Sejak {formatDateId(createdAt)}</span>
              )}
            </div>
          </div>
        </div>

        <div className="actions">
          <Link href="/kuis" className="btn secondary sm">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
            </svg>
            Ubah profil kulit
          </Link>
        </div>
      </section>

      {msg && (
        <div className="alert" role="alert">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v4.5M12 16h.01" />
          </svg>
          <span className="alert-body">{msg}</span>
        </div>
      )}

      {/* Ringkasan Statistik */}
      <section className="stats-grid" aria-label="Statistik konsistensi skincare">
        <article className="stat-card">
          <span className="stat-label">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" />
            </svg>
            Streak aktif
          </span>
          <strong className="stat-value">{streak}</strong>
          <span className="stat-sub">hari berturut-turut</span>
        </article>

        <article className="stat-card">
          <span className="stat-label">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
              <path d="M8 3v4M16 3v4M3.5 10h17" />
            </svg>
            Hari tercatat
          </span>
          <strong className="stat-value">{activeDays}</strong>
          <span className="stat-sub">dari 60 hari terakhir</span>
        </article>

        <article className="stat-card">
          <span className="stat-label">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            Langkah selesai
          </span>
          <strong className="stat-value">{totalStepsDone}</strong>
          <span className="stat-sub">total centang tersimpan</span>
        </article>

        <article className="stat-card">
          <span className="stat-label">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
            </svg>
            Produk dimiliki
          </span>
          <strong className="stat-value">{profile?.products.length ?? 0}</strong>
          <span className="stat-sub">tersinkron di jadwal</span>
        </article>
      </section>

      <div className="profile-grid">
        {/* Profil Kulit & Rak Produk */}
        <section className="card" aria-label="Profil kulit dan rak produk">
          <div className="section-head">
            <h2>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
              </svg>
              Profil kulit & produk
            </h2>
            <Link href="/kuis" style={{ fontSize: "0.84rem", fontWeight: 600 }}>
              Edit
            </Link>
          </div>

          {profile ? (
            <>
              <div className="skin-summary-box">
                <div className="skin-summary-top">
                  <strong>Jenis kulit: {SKINS[profile.skin]}</strong>
                  {SKIN_META[profile.skin].note && (
                    <span className="mini-tag gentle">
                      {SKIN_META[profile.skin].note}
                    </span>
                  )}
                </div>
                <p>{SKIN_META[profile.skin].desc}</p>
              </div>

              {profile.products.length > 0 ? (
                <div className="shelf-list">
                  {profile.products.map((p) => {
                    const meta = PRODUCT_META[p];
                    return (
                      <div key={p} className="shelf-item">
                        <span>{PRODUCTS[p]}</span>
                        {meta.tag && (
                          <span className={`mini-tag ${meta.tagKind ?? ""}`}>
                            {p === "retinol"
                              ? "Retinol"
                              : p === "exfo"
                              ? "AHA/BHA"
                              : meta.tag}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="empty-state">
                  <p>Belum ada produk yang dipilih.</p>
                </div>
              )}
            </>
          ) : (
            <div className="empty-state">
              <p>Lengkapi profil kulitmu terlebih dahulu agar SkinSync dapat menyusun jadwal.</p>
              <Link href="/kuis" className="btn sm">
                Atur profil kulit
              </Link>
            </div>
          )}
        </section>

        {/* Aktivitas 7 Hari Terakhir */}
        <section className="card" aria-label="Aktivitas 7 hari terakhir">
          <div className="section-head">
            <h2>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 19h16M7 15v-4M12 15V7M17 15v-6" />
              </svg>
              7 hari terakhir
            </h2>
            <Link href="/jadwal" style={{ fontSize: "0.84rem", fontWeight: 600 }}>
              Ke jadwal
            </Link>
          </div>

          <p className="subtitle" style={{ fontSize: "0.84rem", marginBottom: 14 }}>
            Persentase langkah rutinitas harian yang berhasil kamu centang.
          </p>

          <div className="activity-chart">
            {last7Days.map((item) => (
              <div
                key={item.key}
                className="activity-col"
                title={`${item.label} (${item.key}): ${item.doneCount}/${item.expected} langkah`}
              >
                <span className="activity-val">{item.pct}%</span>
                <div className="activity-bar-track">
                  <div
                    className={
                      item.pct === 100 && item.expected > 0
                        ? "activity-bar-fill full"
                        : "activity-bar-fill"
                    }
                    style={{ height: `${item.doneCount > 0 ? Math.max(12, item.pct) : 0}%` }}
                  />
                </div>
                <span className={item.isToday ? "activity-label today" : "activity-label"}>
                  {item.label}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Keamanan & Pengaturan Akun */}
      <section className="card" aria-label="Informasi dan keamanan akun">
        <div className="section-head">
          <h2>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3l7 3.5v5.5c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6.5L12 3z" />
              <path d="M9.5 12l1.8 1.8 3.7-3.8" />
            </svg>
            Akun & keamanan
          </h2>
        </div>

        <div className="account-row">
          <span className="account-row-label">Email terdaftar</span>
          <span className="account-row-value">{email || "-"}</span>
        </div>
        <div className="account-row">
          <span className="account-row-label">Terakhir memperbarui profil kulit</span>
          <span className="account-row-value">
            {updatedAt ? formatDateId(updatedAt) : "Belum ada pembaruan"}
          </span>
        </div>
        <div className="account-row">
          <span className="account-row-label">Perlindungan data</span>
          <span className="mini-tag gentle">Enkripsi & Row Level Security aktif</span>
        </div>

        <div className="actions" style={{ marginTop: 18 }}>
          <Link href="/jadwal" className="btn secondary">
            Kembali ke jadwal
          </Link>
          <button
            type="button"
            className="btn danger-ghost"
            onClick={logout}
            disabled={loggingOut}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="M16 17l5-5-5-5M21 12H9" />
            </svg>
            {loggingOut ? "Keluar..." : "Keluar dari akun"}
          </button>
        </div>
      </section>
    </div>
  );
}
