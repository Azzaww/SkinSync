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
  formatDayShortList,
  formatTodayId,
  getActiveDays,
  routine,
  today,
  type Product,
  type Profile,
} from "@/lib/rutin";

type ChecklistRow = {
  day: string;
  done: string[];
};

const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Sen - Min
const SPF_TIMER_KEY = "skinsync_spf_end";
const SPF_DURATION_MS = 2 * 60 * 60 * 1000; // 2 jam

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 14.2A8 8 0 1 1 9.8 4a6.4 6.4 0 0 0 10.2 10.2z" />
      <path d="M17.5 5l.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5.5-1.4z" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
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

function formatCountdown(ms: number) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
}

export default function Jadwal() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile>();
  const [userId, setUserId] = useState("");
  const [done, setDone] = useState<string[]>([]);
  const [history, setHistory] = useState<ChecklistRow[]>([]);
  const [msg, setMsg] = useState("");
  const [saved, setSaved] = useState(false);
  const [dateLabel, setDateLabel] = useState("");
  const [todayIdx, setTodayIdx] = useState<number>(1);
  const [todayKey, setTodayKey] = useState("");

  // Client-only 2-hour sunscreen reapply timer
  const [spfEndAt, setSpfEndAt] = useState<number | null>(null);
  const [spfRemaining, setSpfRemaining] = useState(0);

  useEffect(() => {
    document.title = "Jadwal Hari Ini — SkinSync";
    setDateLabel(formatTodayId());
    setTodayIdx(new Date().getDay());
    setTodayKey(today());
    setSaved(window.location.search.includes("tersimpan"));

    try {
      const stored = window.localStorage.getItem(SPF_TIMER_KEY);
      if (stored) {
        const ts = Number(stored);
        if (Number.isFinite(ts) && ts > 0) {
          setSpfEndAt(ts);
          setSpfRemaining(Math.max(0, ts - Date.now()));
        }
      }
    } catch {
      // Ignore storage access errors
    }

    let active = true;
    async function load() {
      const db = supabase();
      const {
        data: { user },
      } = await db.auth.getUser();
      if (!active) return;
      if (!user) return router.push("/login");

      const todayStr = today();
      const [p, h] = await Promise.all([
        db.from("profiles").select("skin, products").eq("user_id", user.id).maybeSingle(),
        db
          .from("checklists")
          .select("day, done")
          .eq("user_id", user.id)
          .order("day", { ascending: false })
          .limit(30),
      ]);

      if (!active) return;
      if (p.error || h.error) {
        return setMsg("Data gagal dimuat. Periksa koneksi lalu muat ulang halaman.");
      }
      if (!p.data) return router.push("/kuis");

      const normalizedProfile: Profile = {
        skin: p.data.skin as Profile["skin"],
        products: Array.isArray(p.data.products)
          ? p.data.products.filter((item): item is Product => item in PRODUCTS)
          : [],
      };
      const rows: ChecklistRow[] = Array.isArray(h.data)
        ? h.data.map((row) => ({
            day: String(row.day),
            done: Array.isArray(row.done) ? row.done : [],
          }))
        : [];
      const todayRow = rows.find((row) => row.day === todayStr);

      setUserId(user.id);
      setProfile(normalizedProfile);
      setHistory(rows);
      setDone(todayRow?.done ?? []);
    }

    load();
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!spfEndAt) return;
    const tick = () => setSpfRemaining(Math.max(0, spfEndAt - Date.now()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [spfEndAt]);

  function startSpfTimer() {
    const end = Date.now() + SPF_DURATION_MS;
    setSpfEndAt(end);
    setSpfRemaining(SPF_DURATION_MS);
    try {
      window.localStorage.setItem(SPF_TIMER_KEY, String(end));
    } catch {
      // Ignore storage access errors
    }
  }

  function stopSpfTimer() {
    setSpfEndAt(null);
    setSpfRemaining(0);
    try {
      window.localStorage.removeItem(SPF_TIMER_KEY);
    } catch {
      // Ignore storage access errors
    }
  }

  async function toggle(key: string) {
    const prev = done;
    const next = done.includes(key)
      ? done.filter((k) => k !== key)
      : [...done, key];
    const currentDay = todayKey || today();

    setDone(next);
    setHistory((prevRows) => {
      const exists = prevRows.some((row) => row.day === currentDay);
      if (exists) {
        return prevRows.map((row) =>
          row.day === currentDay ? { ...row, done: next } : row
        );
      }
      return [{ day: currentDay, done: next }, ...prevRows];
    });
    setMsg("");

    const { error } = await supabase()
      .from("checklists")
      .upsert({ user_id: userId, day: currentDay, done: next });

    if (error) {
      setDone(prev);
      setHistory((prevRows) =>
        prevRows.map((row) =>
          row.day === currentDay ? { ...row, done: prev } : row
        )
      );
      setMsg("Centang belum tersimpan. Coba ketuk kembali.");
    }
  }

  if (!profile) {
    if (msg) {
      return (
        <div className="stack">
          <div className="alert" role="alert">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v4.5M12 16h.01" />
            </svg>
            <span className="alert-body">{msg}</span>
          </div>
          <div className="actions">
            <button className="btn" onClick={() => location.reload()}>
              Muat ulang halaman
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="stack" role="status" aria-label="Memuat jadwal skincare">
        <div className="skeleton skeleton-hero" />
        <div className="routine-grid">
          <div className="skeleton skeleton-card" />
          <div className="skeleton skeleton-card" />
        </div>
      </div>
    );
  }

  const r = routine(profile, todayIdx);
  const amKeys = r.am.map((p) => `am:${p}`);
  const pmKeys = r.pm.map((p) => `pm:${p}`);
  const keys = [...amKeys, ...pmKeys];
  const total = keys.length;
  const amDone = amKeys.filter((k) => done.includes(k)).length;
  const pmDone = pmKeys.filter((k) => done.includes(k)).length;
  const count = amDone + pmDone;
  const percent = total > 0 ? Math.round((count / total) * 100) : 0;
  const amPct = amKeys.length > 0 ? Math.round((amDone / amKeys.length) * 100) : 0;
  const pmPct = pmKeys.length > 0 ? Math.round((pmDone / pmKeys.length) * 100) : 0;
  const allDone = total > 0 && count === total;

  const ringRadius = 23;
  const circumference = 2 * Math.PI * ringRadius;
  const dashOffset = circumference - (percent / 100) * circumference;

  const statusText = allDone
    ? "Luar biasa, semua langkah hari ini tuntas!"
    : count === 0
    ? "Siap memulai rutinitas kulit sehatmu."
    : percent >= 50
    ? "Lebih dari setengah jalan, pertahankan!"
    : "Awal yang bagus, lanjutkan langkah berikutnya.";

  // Analytics for 7-day chart & streak
  const doneByDay = new Map<string, number>();
  for (const row of history) {
    doneByDay.set(row.day, row.done.length);
  }
  const activeKey = todayKey || today();
  doneByDay.set(activeKey, count);

  const last7Days = Array.from({ length: 7 }, (_, idx) => {
    const offset = 6 - idx;
    const { key, dayIdx } = getDateKeyOffset(offset);
    const doneCount = doneByDay.get(key) ?? 0;
    const dr = routine(profile, dayIdx);
    const expected = dr.am.length + dr.pm.length;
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

  const avg7 = Math.round(
    last7Days.reduce((acc, item) => acc + item.pct, 0) / last7Days.length
  );

  let streak = 0;
  const startOffset = (doneByDay.get(activeKey) ?? 0) > 0 ? 0 : 1;
  for (let i = startOffset; i < 60; i++) {
    const { key } = getDateKeyOffset(i);
    if ((doneByDay.get(key) ?? 0) > 0) streak++;
    else break;
  }

  const activeDays = getActiveDays(profile);
  const showWeeklyActives =
    activeDays.retinolDays.length > 0 || activeDays.exfoDays.length > 0;
  const hasSunscreen = profile.products.includes("sunscreen");
  const spfDone = spfEndAt !== null && spfRemaining === 0;

  // Personalized daily tip
  const hasRetinolTonight = r.pm.includes("retinol");
  const hasExfoTonight = r.pm.includes("exfo");
  const dailyTip = hasRetinolTonight
    ? "Malam ini jadwal Retinol: aplikasikan pada kulit kering sebesar biji kacang polong, lalu kunci dengan pelembap."
    : hasExfoTonight
    ? "Malam ini jadwal Eksfoliasi AHA/BHA: hindari area sudut mata & bibir, dan jangan tambahkan retinol malam ini."
    : profile.skin === "sensitif"
    ? "Malam istirahat untuk kulit Sensitif: fokus pada pembersih lembut & hidrasi agar skin barrier tetap tenang."
    : "Malam hidrasi: waktu terbaik untuk memulihkan kelembapan alami kulit tanpa bahan aktif kuat.";

  return (
    <div className="stack-lg">
      {/* Hero Summary Card */}
      <section className="hero-card" aria-label="Ringkasan progres hari ini">
        <div className="hero-top">
          <div className="hero-meta-row">
            {dateLabel && (
              <span className="date-chip">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
                  <path d="M8 3v4M16 3v4M3.5 10h17" />
                </svg>
                {dateLabel}
              </span>
            )}
            <Link href="/kuis" className="skin-chip" title="Ubah profil kulit">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
              </svg>
              Kulit {SKINS[profile.skin] ?? profile.skin}
            </Link>
          </div>
          <div className="hero-title-wrap">
            <h1>Jadwal hari ini</h1>
            <p className="subtitle">{statusText}</p>
          </div>
        </div>

        <div className="progress-panel">
          <div className="ring-wrap" aria-hidden="true">
            <svg className="ring-svg" viewBox="0 0 58 58">
              <circle className="ring-track" cx="29" cy="29" r={ringRadius} />
              <circle
                className={allDone ? "ring-fill complete" : "ring-fill"}
                cx="29"
                cy="29"
                r={ringRadius}
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <span className="ring-label">{percent}%</span>
          </div>

          <div className="progress-copy">
            <div className="progress-copy-top">
              <strong>
                {count} dari {total} langkah selesai
              </strong>
              <span className="progress-status">
                {allDone ? "Selesai" : `${total - count} tersisa`}
              </span>
            </div>
            <div
              className="progress-bar"
              role="progressbar"
              aria-label="Progres rutinitas hari ini"
              aria-valuemin={0}
              aria-valuemax={total || 1}
              aria-valuenow={count}
            >
              <div
                className={allDone ? "progress-bar-fill complete" : "progress-bar-fill"}
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Alerts */}
      {saved && (
        <div className="alert ok" role="status">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M8.5 12.5l2.3 2.3 4.7-4.8" />
          </svg>
          <span className="alert-body">
            Profil kulit tersimpan. Jadwal SkinSync milikmu sudah diperbarui.
          </span>
          <button
            type="button"
            className="alert-close"
            onClick={() => setSaved(false)}
            aria-label="Tutup pemberitahuan"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      )}

      {allDone && (
        <div className="alert ok" role="status">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
          </svg>
          <span className="alert-body">
            Semua langkah hari ini selesai! Sampai jumpa di rutinitas besok.
          </span>
        </div>
      )}

      {msg && (
        <div className="alert" role="alert">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v4.5M12 16h.01" />
          </svg>
          <span className="alert-body">{msg}</span>
        </div>
      )}

      {/* Morning & Night Routine Cards */}
      <div className="routine-grid">
        {(["am", "pm"] as const).map((period) => {
          const isNight = period === "pm";
          const steps = r[period];
          const doneCount = steps.filter((p) =>
            done.includes(`${period}:${p}`)
          ).length;

          return (
            <article
              key={period}
              className={isNight ? "routine-card night" : "routine-card"}
            >
              <div className="routine-head">
                <div className="routine-title-group">
                  <span className={`period-icon ${period}`}>
                    {isNight ? <MoonIcon /> : <SunIcon />}
                  </span>
                  <div>
                    <h2>{isNight ? "Rutinitas Malam" : "Rutinitas Pagi"}</h2>
                    <p>
                      {isNight
                        ? "Regenerasi & hidrasi sebelum tidur"
                        : "Proteksi & kesegaran sepanjang hari"}
                    </p>
                  </div>
                </div>
                <span className="routine-count">
                  {doneCount}/{steps.length}
                </span>
              </div>

              {steps.length === 0 ? (
                <div className="empty-state">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
                  </svg>
                  <p>
                    Belum ada langkah untuk {isNight ? "malam" : "pagi"} ini. Tambahkan produk di menu Profil kulit.
                  </p>
                </div>
              ) : (
                <ol className="step-list">
                  {steps.map((p, index) => {
                    const key = `${period}:${p}`;
                    const checked = done.includes(key);
                    const meta = PRODUCT_META[p];
                    const num = String(index + 1).padStart(2, "0");

                    return (
                      <li key={p}>
                        <label className="step-item">
                          <input
                            className="choice-input"
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggle(key)}
                          />
                          <span className="step-check" aria-hidden="true">
                            <CheckIcon />
                          </span>
                          <span className="step-content">
                            <span className="step-top">
                              <span className="step-num">{num}</span>
                              <span className="step-name">{PRODUCTS[p]}</span>
                              {(p === "retinol" || p === "exfo") && (
                                <span className={`mini-tag ${p}`}>
                                  {p === "retinol" ? "Retinol" : "AHA/BHA"}
                                </span>
                              )}
                            </span>
                            <span className="step-hint">
                              {isNight ? meta.pmHint : meta.amHint}
                            </span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ol>
              )}
            </article>
          );
        })}
      </div>

      {/* Dashboard Analytics & Charts */}
      <section className="dashboard-grid" aria-label="Grafik dan analitik konsistensi">
        <article className="card">
          <div className="section-head">
            <h2>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 19h16M7 15v-4M12 15V7M17 15v-6" />
              </svg>
              Grafik konsistensi 7 hari
            </h2>
            <span className="count-pill">Rata-rata {avg7}%</span>
          </div>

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
                    style={{
                      height: `${item.doneCount > 0 ? Math.max(12, item.pct) : 0}%`,
                    }}
                  />
                </div>
                <span className={item.isToday ? "activity-label today" : "activity-label"}>
                  {item.label}
                </span>
              </div>
            ))}
          </div>
        </article>

        <article className="card">
          <div className="section-head">
            <h2>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" />
              </svg>
              Ringkasan progres
            </h2>
            <span className="mini-tag gentle">{streak} hari streak</span>
          </div>

          <div className="split-bars">
            <div className="split-bar-row">
              <div className="split-bar-head">
                <span>Pagi</span>
                <strong>
                  {amDone}/{amKeys.length} ({amPct}%)
                </strong>
              </div>
              <div className="progress-bar">
                <div
                  className={amPct === 100 && amKeys.length > 0 ? "progress-bar-fill complete" : "progress-bar-fill am"}
                  style={{ width: `${amPct}%` }}
                />
              </div>
            </div>

            <div className="split-bar-row">
              <div className="split-bar-head">
                <span>Malam</span>
                <strong>
                  {pmDone}/{pmKeys.length} ({pmPct}%)
                </strong>
              </div>
              <div className="progress-bar">
                <div
                  className={pmPct === 100 && pmKeys.length > 0 ? "progress-bar-fill complete" : "progress-bar-fill pm"}
                  style={{ width: `${pmPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="mini-stats-row">
            <div className="mini-stat">
              <span>Streak aktif</span>
              <strong>{streak} hari</strong>
            </div>
            <div className="mini-stat">
              <span>Produk rutin</span>
              <strong>{profile.products.length} item</strong>
            </div>
          </div>
        </article>
      </section>

      {/* Extra Helpful Features: Daily Tip + Sunscreen Reapply Timer */}
      <section
        className={hasSunscreen ? "extras-grid" : "stack"}
        aria-label="Tips dan pengingat harian"
      >
        <article className="tip-card">
          <span className="tip-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
            </svg>
          </span>
          <div className="tip-copy">
            <strong>Tips malam ini</strong>
            <p>{dailyTip}</p>
          </div>
        </article>

        {hasSunscreen && (
          <article className={spfDone ? "spf-card due" : "spf-card"}>
            <div className="spf-left">
              <span className="spf-icon" aria-hidden="true">
                <SunIcon />
              </span>
              <div className="spf-copy">
                <strong>Pengingat Reapply Sunscreen</strong>
                <span>
                  {spfEndAt === null
                    ? "Setel timer 2 jam setelah memakai SPF pagi."
                    : spfDone
                    ? "Waktunya reapply sunscreen sekarang!"
                    : `Reapply dalam ${formatCountdown(spfRemaining)}`}
                </span>
              </div>
            </div>
            <div className="spf-actions">
              {spfEndAt === null ? (
                <button type="button" className="btn sm" onClick={startSpfTimer}>
                  Mulai 2 jam
                </button>
              ) : (
                <>
                  <button type="button" className="btn sm" onClick={startSpfTimer}>
                    Ulang
                  </button>
                  <button
                    type="button"
                    className="btn secondary sm"
                    onClick={stopSpfTimer}
                  >
                    Stop
                  </button>
                </>
              )}
            </div>
          </article>
        )}
      </section>

      {/* Weekly Active Ingredient Rotation */}
      {showWeeklyActives && (
        <section className="week-card" aria-label="Rotasi bahan aktif mingguan">
          <div className="week-head">
            <h2>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
                <path d="M8 3v4M16 3v4M3.5 10h17" />
              </svg>
              Rotasi malam mingguan
            </h2>
            <p>Bahan aktif dipisah otomatis agar kulit tetap tenang.</p>
          </div>

          <div className="week-grid">
            {WEEK_ORDER.map((dayNum) => {
              const dayRoutine = routine(profile, dayNum);
              const hasRetinol = dayRoutine.pm.includes("retinol");
              const hasExfo = dayRoutine.pm.includes("exfo");
              const isToday = dayNum === todayIdx;
              const tag = hasRetinol ? "Retinol" : hasExfo ? "AHA/BHA" : "Istirahat";

              return (
                <div
                  key={dayNum}
                  className={isToday ? "day-pill today" : "day-pill"}
                  aria-current={isToday ? "date" : undefined}
                  title={`${DAY_LABELS[dayNum]}: ${tag}`}
                >
                  <span className="day-name">{DAY_LABELS[dayNum]}</span>
                  <span className="day-dots" aria-hidden="true">
                    {hasRetinol ? (
                      <span className="dot retinol" />
                    ) : hasExfo ? (
                      <span className="dot exfo" />
                    ) : (
                      <span className="dot rest" />
                    )}
                  </span>
                  <span className="day-tag">{tag}</span>
                </div>
              );
            })}
          </div>

          <div className="week-legend">
            {activeDays.retinolDays.length > 0 && (
              <span className="legend-item">
                <span className="dot retinol" aria-hidden="true" />
                Retinol {activeDays.retinolDays.length}×/mgg ({formatDayShortList(activeDays.retinolDays)})
              </span>
            )}
            {activeDays.exfoDays.length > 0 && (
              <span className="legend-item">
                <span className="dot exfo" aria-hidden="true" />
                Eksfoliasi AHA/BHA {activeDays.exfoDays.length}×/mgg ({formatDayShortList(activeDays.exfoDays)})
              </span>
            )}
            <span className="legend-item">
              <span className="dot rest" aria-hidden="true" />
              Malam Hidrasi / Istirahat
            </span>
          </div>
        </section>
      )}
    </div>
  );
}
