"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [msgKind, setMsgKind] = useState<"err" | "ok">("err");
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const isLogin = mode === "login";

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    const f = new FormData(e.currentTarget);
    const cred = {
      email: String(f.get("email")).trim(),
      password: String(f.get("password")),
    };
    const { data, error } = isLogin
      ? await supabase().auth.signInWithPassword(cred)
      : await supabase().auth.signUp(cred);
    setBusy(false);

    if (error) {
      setMsgKind("err");
      setMsg("Gagal: " + error.message);
      return;
    }
    if (!data.session) {
      setMsgKind("ok");
      setMsg("Cek emailmu untuk konfirmasi, lalu masuk kembali ke SkinSync.");
      return;
    }
    router.push("/jadwal");
  }

  return (
    <section className="auth" aria-label={isLogin ? "Masuk ke SkinSync" : "Daftar akun SkinSync"}>
      <div className="auth-intro">
        <span className="eyebrow">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
          </svg>
          Personal Skincare Planner
        </span>
        <h1>
          Kulitmu, <span>selaras</span> setiap hari.
        </h1>
        <p className="subtitle">
          SkinSync menyusun urutan skincare pagi dan malam dari produk yang sudah kamu miliki—lebih teratur, lembut, dan mudah diikuti.
        </p>

        <div className="auth-preview" aria-hidden="true">
          <div className="preview-card">
            <div className="preview-card-left">
              <span className="preview-dot-icon am">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
                </svg>
              </span>
              <div>
                <strong>Rutinitas Pagi</strong>
                <span>Pembersih · Vitamin C · Sunscreen</span>
              </div>
            </div>
            <span className="preview-badge">Proteksi</span>
          </div>

          <div className="preview-card dark">
            <div className="preview-card-left">
              <span className="preview-dot-icon pm">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 14.2A8 8 0 1 1 9.8 4a6.4 6.4 0 0 0 10.2 10.2z" />
                </svg>
              </span>
              <div>
                <strong>Rutinitas Malam</strong>
                <span>Rotasi aman retinol & eksfoliasi</span>
              </div>
            </div>
            <span className="preview-badge">Terjadwal</span>
          </div>
        </div>

        <div className="auth-features" aria-label="Keunggulan SkinSync">
          <div className="auth-feature">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            <span>Disesuaikan dengan jenis kulit dan produk milikmu</span>
          </div>
          <div className="auth-feature">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            <span>Retinol dan AHA/BHA tidak pernah dijadwalkan bersamaan</span>
          </div>
          <div className="auth-feature">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            <span>Checklist harian & streak konsistensi tersimpan aman</span>
          </div>
        </div>
      </div>

      <form onSubmit={submit} className="card auth-card stack">
        <div className="auth-card-head">
          <h2>{isLogin ? "Masuk ke akunmu" : "Buat akun baru"}</h2>
          <p>
            {isLogin
              ? "Lanjutkan rutinitas harianmu di SkinSync."
              : "Mulai susun jadwal skincare personalmu dalam hitungan detik."}
          </p>
        </div>

        {msg && (
          <div
            className={msgKind === "ok" ? "alert ok" : "alert"}
            role={msgKind === "ok" ? "status" : "alert"}
          >
            {msgKind === "ok" ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M8.5 12.5l2.3 2.3 4.7-4.8" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v4.5M12 16h.01" />
              </svg>
            )}
            <span className="alert-body">{msg}</span>
          </div>
        )}

        <label className="field">
          <span>Email</span>
          <span className="input-wrap">
            <svg className="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="5" width="18" height="14" rx="3" />
              <path d="M3.5 7l8.5 6 8.5-6" />
            </svg>
            <input
              name="email"
              type="email"
              autoComplete="email"
              placeholder="kamu@email.com"
              required
            />
          </span>
        </label>

        <label className="field">
          <span className="field-head">
            <span>Kata sandi</span>
            <span className="field-hint">Min. 8 karakter</span>
          </span>
          <span className="input-wrap has-toggle">
            <svg className="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="4.5" y="10.5" width="15" height="10" rx="3" />
              <path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7" />
            </svg>
            <input
              name="password"
              type={showPw ? "text" : "password"}
              minLength={8}
              autoComplete={isLogin ? "current-password" : "new-password"}
              placeholder="Masukkan kata sandi"
              required
            />
            <button
              type="button"
              className="pw-toggle"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              aria-pressed={showPw}
            >
              {showPw ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 3l18 18" />
                  <path d="M10.6 10.6a2.5 2.5 0 0 0 2.8 2.8" />
                  <path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6 0 9.5 7 9.5 7a16.5 16.5 0 0 1-3.1 4.1M6.3 6.3C3.9 8.1 2.5 12 2.5 12s3.5 7 9.5 7c1.6 0 3-.4 4.2-1" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" />
                  <circle cx="12" cy="12" r="2.8" />
                </svg>
              )}
            </button>
          </span>
        </label>

        <button className="btn full" disabled={busy}>
          {busy && <span className="spinner" aria-hidden="true" />}
          {busy ? "Memproses..." : isLogin ? "Masuk" : "Daftar sekarang"}
        </button>

        <p className="auth-switch">
          {isLogin ? "Belum punya akun? " : "Sudah punya akun? "}
          <Link href={isLogin ? "/register" : "/login"}>
            {isLogin ? "Daftar gratis" : "Masuk di sini"}
          </Link>
        </p>

        <p className="auth-trust">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3l7 3.5v5.5c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6.5L12 3z" />
          </svg>
          Data tersimpan aman & hanya bisa diakses oleh akunmu.
        </p>
      </form>
    </section>
  );
}
