"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  ANALYSIS_OPTIONS,
  SENSITIVITY_LABELS,
  type AnalysisAnswers,
  type AnalysisRecord,
  type SkinAnalysisResult,
} from "@/lib/analysis";
import { SKINS, type Skin } from "@/lib/rutin";

type ViewTab = "test" | "result" | "history";

const INITIAL_ANSWERS: Partial<AnalysisAnswers> = {
  concerns: [],
  notes: "",
};

const CAT_LABELS = {
  facial_wash: "Facial Wash",
  moisturizer: "Moisturizer",
  sunscreen: "Sunscreen",
} as const;

function formatDateTimeId(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function SparkleIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

export default function AnalisisPage() {
  const router = useRouter();
  const [tab, setTab] = useState<ViewTab>("test");
  const [step, setStep] = useState(1);
  const [answers, setAnswers] = useState<Partial<AnalysisAnswers>>(INITIAL_ANSWERS);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [applying, setApplying] = useState(false);
  const [appliedMsg, setAppliedMsg] = useState("");

  const [currentResult, setCurrentResult] = useState<SkinAnalysisResult | null>(null);
  const [currentMode, setCurrentMode] = useState<"ai" | "guided">("guided");
  const [currentDate, setCurrentDate] = useState("");

  const [history, setHistory] = useState<AnalysisRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyWarning, setHistoryWarning] = useState("");

  useEffect(() => {
    document.title = "Analisis Kulit AI — SkinSync";
    let active = true;

    async function loadHistory() {
      const db = supabase();
      const {
        data: { user },
      } = await db.auth.getUser();
      if (!active) return;
      if (!user) {
        router.push("/login");
        return;
      }

      try {
        const res = await fetch("/api/analyze");
        const data = await res.json();
        if (!active) return;
        if (Array.isArray(data.history)) {
          setHistory(data.history as AnalysisRecord[]);
        }
        if (data.warning) setHistoryWarning(data.warning);
      } catch {
        if (active) setHistoryWarning("Riwayat gagal dimuat.");
      } finally {
        if (active) setHistoryLoading(false);
      }
    }

    loadHistory();
    return () => {
      active = false;
    };
  }, [router]);

  function toggleConcern(val: string) {
    setAnswers((prev) => {
      const list = prev.concerns ?? [];
      if (list.includes(val)) {
        return { ...prev, concerns: list.filter((item) => item !== val) };
      }
      if (list.length >= 3) return prev;
      return { ...prev, concerns: [...list, val] };
    });
  }

  function canProceedStep() {
    if (step === 1) return Boolean(answers.oiliness && answers.tzone);
    if (step === 2) return Boolean(answers.tightness && answers.sensitivity);
    if (step === 3) return Boolean(answers.sunPref);
    return true;
  }

  async function runAnalysis() {
    if (!answers.oiliness || !answers.tzone || !answers.tightness || !answers.sensitivity || !answers.sunPref) {
      setError("Lengkapi seluruh pilihan terlebih dahulu.");
      return;
    }

    setAnalyzing(true);
    setError("");
    setNotice("");
    setAppliedMsg("");

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          oiliness: answers.oiliness,
          tzone: answers.tzone,
          tightness: answers.tightness,
          sensitivity: answers.sensitivity,
          concerns: answers.concerns ?? [],
          sunPref: answers.sunPref,
          notes: answers.notes ?? "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Analisis gagal diproses.");
      }

      const result = data.result as SkinAnalysisResult;
      const mode: "ai" | "guided" = data.mode === "ai" ? "ai" : "guided";
      const createdAt: string = data.created_at ?? new Date().toISOString();

      setCurrentResult(result);
      setCurrentMode(mode);
      setCurrentDate(createdAt);
      setNotice([data.aiNotice, data.saveWarning].filter(Boolean).join(" "));
      setTab("result");

      if (data.id) {
        setHistory((prev) => [
          {
            id: data.id,
            predicted_skin: result.skinProfile.skinType as Skin,
            sensitivity_level: result.skinProfile.sensitivityLevel,
            answers: answers as AnalysisAnswers,
            analysis_summary: result,
            model_used: data.model_used ?? mode,
            created_at: createdAt,
          },
          ...prev,
        ]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan. Coba lagi.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function applySkinToProfile(skinType: Skin) {
    setApplying(true);
    setAppliedMsg("");
    setError("");

    const db = supabase();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) {
      setApplying(false);
      router.push("/login");
      return;
    }

    const { data: existing } = await db
      .from("profiles")
      .select("products")
      .eq("user_id", user.id)
      .maybeSingle();

    const existingProducts =
      existing && Array.isArray(existing.products) && existing.products.length > 0
        ? existing.products
        : ["cleanser", "moist", "sunscreen"];

    const { error: saveErr } = await db.from("profiles").upsert({
      user_id: user.id,
      skin: skinType,
      products: existingProducts,
    });

    setApplying(false);
    if (saveErr) {
      setError("Gagal memperbarui profil kulit. Coba lagi.");
      return;
    }
    setAppliedMsg(`Profil kulit diperbarui menjadi ${SKINS[skinType]}. Jadwal harianmu otomatis menyesuaikan.`);
  }

  function openHistoryRecord(record: AnalysisRecord) {
    setCurrentResult(record.analysis_summary);
    setCurrentMode(record.model_used === "guided" ? "guided" : "ai");
    setCurrentDate(record.created_at);
    setNotice("");
    setAppliedMsg("");
    setTab("result");
  }

  function restartTest() {
    setAnswers(INITIAL_ANSWERS);
    setStep(1);
    setError("");
    setNotice("");
    setAppliedMsg("");
    setTab("test");
  }

  return (
    <div className="stack-lg">
      {/* Page Header & Clean Switcher */}
      <div className="page-head-row">
        <div className="page-head">
          <span className="eyebrow">
            <SparkleIcon />
            AI Skin Analysis
          </span>
          <h1>Analisis kulit</h1>
          <p>Jawab 4 langkah singkat untuk rekomendasi facial wash, moisturizer, dan sunscreen yang pas.</p>
        </div>

        <div className="segment-tabs" role="tablist" aria-label="Menu analisis">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "test"}
            className={tab === "test" ? "segment-tab active" : "segment-tab"}
            onClick={() => setTab("test")}
          >
            Tes Baru
          </button>
          {currentResult && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === "result"}
              className={tab === "result" ? "segment-tab active" : "segment-tab"}
              onClick={() => setTab("result")}
            >
              Hasil
            </button>
          )}
          <button
            type="button"
            role="tab"
            aria-selected={tab === "history"}
            className={tab === "history" ? "segment-tab active" : "segment-tab"}
            onClick={() => setTab("history")}
          >
            Riwayat{history.length > 0 ? ` (${history.length})` : ""}
          </button>
        </div>
      </div>

      {error && (
        <div className="alert" role="alert">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v4.5M12 16h.01" />
          </svg>
          <span className="alert-body">{error}</span>
        </div>
      )}

      {/* ---------------- TAB 1: QUIZ STEPPER ---------------- */}
      {tab === "test" && (
        <section className="card analysis-card" aria-label="Tes analisis kulit">
          {analyzing ? (
            <div className="analysis-loading" role="status" aria-live="polite">
              <div className="pulse-orb" aria-hidden="true">
                <SparkleIcon />
              </div>
              <h2>Menganalisis kondisi kulitmu...</h2>
              <p className="subtitle">Menyusun profil kulit serta rekomendasi formula yang paling sesuai.</p>
            </div>
          ) : (
            <div className="stack">
              <div className="stepper-head">
                <span className="step-badge">Langkah {step} dari 4</span>
                <div className="stepper-dots" aria-hidden="true">
                  {[1, 2, 3, 4].map((n) => (
                    <span
                      key={n}
                      className={n === step ? "step-bar active" : n < step ? "step-bar done" : "step-bar"}
                    />
                  ))}
                </div>
              </div>

              {step === 1 && (
                <div className="stack">
                  <div className="q-block">
                    <h2>Bagaimana rasa kulit 2–3 jam setelah cuci muka?</h2>
                    <div className="choice-grid">
                      {ANALYSIS_OPTIONS.oiliness.map((o) => (
                        <label key={o.value} className="choice-card">
                          <input
                            className="choice-input"
                            type="radio"
                            name="oiliness"
                            checked={answers.oiliness === o.value}
                            onChange={() => setAnswers((p) => ({ ...p, oiliness: o.value }))}
                          />
                          <span className="choice-control" aria-hidden="true">
                            <span className="choice-control-dot" />
                          </span>
                          <span className="choice-content">
                            <span className="choice-title">{o.label}</span>
                            <span className="choice-desc">{o.desc}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="q-block">
                    <h2>Bagaimana kondisi area T-zone dibanding pipi?</h2>
                    <div className="choice-grid">
                      {ANALYSIS_OPTIONS.tzone.map((o) => (
                        <label key={o.value} className="choice-card">
                          <input
                            className="choice-input"
                            type="radio"
                            name="tzone"
                            checked={answers.tzone === o.value}
                            onChange={() => setAnswers((p) => ({ ...p, tzone: o.value }))}
                          />
                          <span className="choice-control" aria-hidden="true">
                            <span className="choice-control-dot" />
                          </span>
                          <span className="choice-content">
                            <span className="choice-title">{o.label}</span>
                            <span className="choice-desc">{o.desc}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="stack">
                  <div className="q-block">
                    <h2>Apakah kulit terasa ketarik setelah mencuci wajah?</h2>
                    <div className="choice-grid products">
                      {ANALYSIS_OPTIONS.tightness.map((o) => (
                        <label key={o.value} className="choice-card">
                          <input
                            className="choice-input"
                            type="radio"
                            name="tightness"
                            checked={answers.tightness === o.value}
                            onChange={() => setAnswers((p) => ({ ...p, tightness: o.value }))}
                          />
                          <span className="choice-control" aria-hidden="true">
                            <span className="choice-control-dot" />
                          </span>
                          <span className="choice-content">
                            <span className="choice-title">{o.label}</span>
                            <span className="choice-desc">{o.desc}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="q-block">
                    <h2>Seberapa mudah kulitmu bereaksi terhadap produk baru?</h2>
                    <div className="choice-grid products">
                      {ANALYSIS_OPTIONS.sensitivity.map((o) => (
                        <label key={o.value} className="choice-card">
                          <input
                            className="choice-input"
                            type="radio"
                            name="sensitivity"
                            checked={answers.sensitivity === o.value}
                            onChange={() => setAnswers((p) => ({ ...p, sensitivity: o.value }))}
                          />
                          <span className="choice-control" aria-hidden="true">
                            <span className="choice-control-dot" />
                          </span>
                          <span className="choice-content">
                            <span className="choice-title">{o.label}</span>
                            <span className="choice-desc">{o.desc}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="stack">
                  <div className="q-block">
                    <div className="q-head">
                      <h2>Fokus utama kulitmu (opsional)</h2>
                      <span className="count-pill">{(answers.concerns ?? []).length}/3</span>
                    </div>
                    <div className="pill-choice-grid">
                      {ANALYSIS_OPTIONS.concerns.map((o) => {
                        const selected = (answers.concerns ?? []).includes(o.value);
                        return (
                          <button
                            key={o.value}
                            type="button"
                            className={selected ? "pill-choice active" : "pill-choice"}
                            onClick={() => toggleConcern(o.value)}
                          >
                            {selected && <CheckIcon />}
                            {o.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="q-block">
                    <h2>Preferensi sunscreen pilihanmu?</h2>
                    <div className="choice-grid">
                      {ANALYSIS_OPTIONS.sunPref.map((o) => (
                        <label key={o.value} className="choice-card">
                          <input
                            className="choice-input"
                            type="radio"
                            name="sunPref"
                            checked={answers.sunPref === o.value}
                            onChange={() => setAnswers((p) => ({ ...p, sunPref: o.value }))}
                          />
                          <span className="choice-control" aria-hidden="true">
                            <span className="choice-control-dot" />
                          </span>
                          <span className="choice-content">
                            <span className="choice-title">{o.label}</span>
                            <span className="choice-desc">{o.desc}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="stack">
                  <div className="q-block">
                    <h2>Catatan tambahan (opsional)</h2>
                    <p className="subtitle">Misalnya bahan yang pernah membuat iritasi atau kondisi cuaca tempat tinggalmu.</p>
                    <textarea
                      className="analysis-textarea"
                      rows={3}
                      maxLength={300}
                      placeholder="Contoh: kulit mudah perih kalau pakai pewangi..."
                      value={answers.notes ?? ""}
                      onChange={(e) => setAnswers((p) => ({ ...p, notes: e.target.value }))}
                    />
                  </div>

                  <div className="summary-strip">
                    <span>Siap dianalisis</span>
                    <strong>Semua jawaban utama sudah lengkap</strong>
                  </div>
                </div>
              )}

              <div className="stepper-actions">
                {step > 1 ? (
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => setStep((s) => s - 1)}
                  >
                    Kembali
                  </button>
                ) : (
                  <span />
                )}

                {step < 4 ? (
                  <button
                    type="button"
                    className="btn"
                    disabled={!canProceedStep()}
                    onClick={() => setStep((s) => s + 1)}
                  >
                    Lanjut
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn"
                    onClick={runAnalysis}
                  >
                    <SparkleIcon />
                    Analisis sekarang
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ---------------- TAB 2: STRUCTURED RESULT ---------------- */}
      {tab === "result" && currentResult && (
        <div className="stack-lg">
          {notice && (
            <div className="alert info" role="status">
              <span className="alert-body">{notice}</span>
            </div>
          )}

          {appliedMsg && (
            <div className="alert ok" role="status">
              <CheckIcon />
              <span className="alert-body">{appliedMsg}</span>
            </div>
          )}

          {/* A. SKIN PROFILE */}
          <section className="result-hero" aria-label="Skin Profile">
            <div className="result-hero-main">
              <div className="hero-meta-row">
                <span className="eyebrow">
                  <SparkleIcon />
                  {currentMode === "ai" ? "Analisis AI" : "Analisis Terpandu"}
                </span>
                <span className="date-chip">
                  Sensitivitas: <strong>{SENSITIVITY_LABELS[currentResult.skinProfile.sensitivityLevel]}</strong>
                </span>
                {currentDate && (
                  <span className="date-chip">{formatDateTimeId(currentDate)}</span>
                )}
              </div>

              <h2>Kulit {currentResult.skinProfile.skinLabel}</h2>
              <p className="subtitle">{currentResult.skinProfile.explanation}</p>

              <ul className="trait-list">
                {currentResult.skinProfile.characteristics.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>

            <div className="result-hero-actions">
              <button
                type="button"
                className="btn"
                disabled={applying}
                onClick={() => applySkinToProfile(currentResult.skinProfile.skinType as Skin)}
              >
                {applying ? "Menyimpan..." : "Terapkan ke Jadwal"}
              </button>
              <button type="button" className="btn secondary" onClick={restartTest}>
                Ulangi tes
              </button>
            </div>
          </section>

          {/* B. SKINCARE RECOMMENDATION */}
          <section className="stack" aria-label="Skincare Recommendation">
            <div className="result-section-head">
              <h2>Rekomendasi skincare utama</h2>
              <p>Tiga langkah dasar yang paling sesuai dengan jenis dan toleransi kulitmu.</p>
            </div>

            <div className="rec-grid">
              {(
                [
                  currentResult.recommendations.facialWash,
                  currentResult.recommendations.moisturizer,
                  currentResult.recommendations.sunscreen,
                ] as const
              ).map((rec) => (
                <article key={rec.category} className="rec-card">
                  <div className="rec-card-top">
                    <span className="step-badge">{CAT_LABELS[rec.category]}</span>
                    {rec.recommendedType && (
                      <span className="mini-tag am">
                        {rec.recommendedType === "mineral"
                          ? "Mineral"
                          : rec.recommendedType === "chemical"
                          ? "Chemical"
                          : "Hybrid"}
                      </span>
                    )}
                  </div>
                  <h3>{rec.title}</h3>
                  <p className="rec-texture">{rec.texture}</p>
                  <p className="rec-reason">{rec.reason}</p>

                  <div className="tag-row">
                    {rec.keyIngredients.map((ing) => (
                      <span key={ing} className="mini-tag">
                        {ing}
                      </span>
                    ))}
                  </div>

                  <p className="rec-caution">{rec.caution}</p>
                </article>
              ))}
            </div>

            {/* Sunscreen Comparison */}
            <div className="card">
              <div className="section-head">
                <h2>Perbandingan jenis sunscreen</h2>
              </div>
              <div className="sun-compare-grid">
                {currentResult.sunscreenComparison.map((item) => (
                  <div
                    key={item.type}
                    className={item.isRecommended ? "sun-compare-item active" : "sun-compare-item"}
                  >
                    <div className="sun-compare-top">
                      <strong>{item.label}</strong>
                      {item.isRecommended && <span className="mini-tag gentle">Paling pas</span>}
                    </div>
                    <p>{item.summary}</p>
                    <span className="sun-best">{item.bestFor}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* C. PRODUCT RECOMMENDATION */}
          <section className="stack" aria-label="Product Recommendation">
            <div className="result-section-head">
              <h2>Rekomendasi produk</h2>
              <p>Hanya menampilkan produk terverifikasi agar kandungan tetap akurat.</p>
            </div>

            {currentResult.products.length > 0 ? (
              <div className="rec-grid">
                {currentResult.products.map((p) => (
                  <article key={p.id} className="rec-card">
                    <span className="step-badge">{CAT_LABELS[p.category]}</span>
                    <h3>
                      {p.brand} — {p.name}
                    </h3>
                    <p className="rec-texture">{p.texture}</p>
                    <p className="rec-reason">{p.reason}</p>
                    <div className="tag-row">
                      {p.keyIngredients.map((ing) => (
                        <span key={ing} className="mini-tag">
                          {ing}
                        </span>
                      ))}
                    </div>
                    <p className="rec-caution">{p.caution}</p>
                  </article>
                ))}
              </div>
            ) : (
              <div className="card empty-catalog">
                <h3>Katalog produk terverifikasi belum diisi</h3>
                <p className="subtitle">
                  SkinSync tidak mengarang nama brand atau produk. Gunakan panduan tekstur & kandungan pada bagian B di atas saat memilih produk di pasaran.
                </p>
              </div>
            )}
          </section>

          {/* D. DAILY SKINCARE TIPS */}
          <section className="profile-grid" aria-label="Daily Skincare Tips">
            <article className="card">
              <div className="section-head">
                <h2>Tips & hal yang dihindari</h2>
              </div>
              <div className="tips-group">
                <div>
                  <strong className="tips-label ok">Lakukan</strong>
                  <ul className="clean-list">
                    {currentResult.dailyTips.dos.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <strong className="tips-label avoid">Hindari</strong>
                  <ul className="clean-list">
                    {currentResult.dailyTips.donts.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </article>

            <article className="card">
              <div className="section-head">
                <h2>Urutan pagi & malam</h2>
                <Link href="/jadwal" style={{ fontSize: "0.84rem", fontWeight: 600 }}>
                  Buka jadwal
                </Link>
              </div>
              <div className="tips-group">
                <div>
                  <strong className="tips-label">Pagi</strong>
                  <ol className="num-list">
                    {currentResult.dailyTips.amRoutine.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ol>
                </div>
                <div>
                  <strong className="tips-label">Malam</strong>
                  <ol className="num-list">
                    {currentResult.dailyTips.pmRoutine.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ol>
                </div>
              </div>
            </article>
          </section>

          <p className="disclaimer-note">{currentResult.disclaimer}</p>
        </div>
      )}

      {/* ---------------- TAB 3: HISTORY ---------------- */}
      {tab === "history" && (
        <section className="card" aria-label="Riwayat analisis kulit">
          <div className="section-head">
            <h2>Riwayat analisis tersimpan</h2>
            <button type="button" className="btn secondary sm" onClick={restartTest}>
              Tes baru
            </button>
          </div>

          {historyWarning && (
            <div className="alert info" role="status" style={{ marginBottom: 14 }}>
              <span className="alert-body">{historyWarning}</span>
            </div>
          )}

          {historyLoading ? (
            <div className="stack">
              <div className="skeleton" style={{ height: 74 }} />
              <div className="skeleton" style={{ height: 74 }} />
            </div>
          ) : history.length === 0 ? (
            <div className="empty-state">
              <SparkleIcon />
              <p>Belum ada riwayat analisis. Mulai tes pertamamu untuk menyimpan hasil.</p>
              <button type="button" className="btn sm" onClick={() => setTab("test")}>
                Mulai tes kulit
              </button>
            </div>
          ) : (
            <div className="history-list">
              {history.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="history-item"
                  onClick={() => openHistoryRecord(item)}
                >
                  <div className="history-item-main">
                    <strong>Kulit {SKINS[item.predicted_skin] ?? item.predicted_skin}</strong>
                    <span>
                      Sensitivitas {SENSITIVITY_LABELS[item.sensitivity_level] ?? item.sensitivity_level} ·{" "}
                      {formatDateTimeId(item.created_at)}
                    </span>
                  </div>
                  <span className="mini-tag">
                    {item.model_used === "guided" ? "Terpandu" : "AI"}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
