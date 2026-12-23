import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  ALLOWED_VALUES,
  DISCLAIMER_TEXT,
  buildGuidedAnalysis,
  buildSunscreenComparison,
  inferSkinAndSensitivity,
  matchCatalogProducts,
  type AnalysisAnswers,
  type CatalogProduct,
  type SensitivityLevel,
  type SkinAnalysisResult,
  type SunscreenType,
} from "@/lib/analysis";
import { SKINS, type Skin } from "@/lib/rutin";

function createDb(request: NextRequest) {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: () => {},
      },
    }
  );
}

function validateAnswers(raw: unknown): AnalysisAnswers | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;

  if (typeof o.oiliness !== "string" || !ALLOWED_VALUES.oiliness.has(o.oiliness as never)) {
    return null;
  }
  if (typeof o.tzone !== "string" || !ALLOWED_VALUES.tzone.has(o.tzone as never)) {
    return null;
  }
  if (typeof o.tightness !== "string" || !ALLOWED_VALUES.tightness.has(o.tightness as never)) {
    return null;
  }
  if (typeof o.sensitivity !== "string" || !ALLOWED_VALUES.sensitivity.has(o.sensitivity as never)) {
    return null;
  }
  if (typeof o.sunPref !== "string" || !ALLOWED_VALUES.sunPref.has(o.sunPref as never)) {
    return null;
  }

  const concerns = Array.isArray(o.concerns)
    ? o.concerns
        .filter((c): c is string => typeof c === "string" && ALLOWED_VALUES.concerns.has(c as never))
        .slice(0, 3)
    : [];

  const notes =
    typeof o.notes === "string" ? o.notes.trim().slice(0, 300) : "";

  return {
    oiliness: o.oiliness as AnalysisAnswers["oiliness"],
    tzone: o.tzone as AnalysisAnswers["tzone"],
    tightness: o.tightness as AnalysisAnswers["tightness"],
    sensitivity: o.sensitivity as AnalysisAnswers["sensitivity"],
    concerns,
    sunPref: o.sunPref as AnalysisAnswers["sunPref"],
    notes,
  };
}

function buildAnalysisPrompt(answers: AnalysisAnswers, catalog: CatalogProduct[]) {
  const catalogContext =
    catalog.length > 0
      ? `Daftar produk terverifikasi (pilih HANYA dari daftar ini jika relevan, gunakan id persis):\n${JSON.stringify(
          catalog.map((p) => ({
            id: p.id,
            brand: p.brand,
            name: p.name,
            category: p.category,
            texture: p.texture,
            sunscreen_type: p.sunscreen_type,
            suitable_skin_types: p.suitable_skin_types,
            key_ingredients: p.key_ingredients,
            is_fragrance_free: p.is_fragrance_free,
          }))
        )}`
      : "Belum ada data katalog produk terverifikasi. JANGAN mengarang nama brand atau nama produk. Kosongkan daftar productIds ([]).";

  return [
    "Kamu adalah sistem analisis kulit edukatif untuk aplikasi SkinSync.",
    "Analisis jawaban pengguna berikut dan balas HANYA dalam format JSON valid (tanpa markdown fence).",
    "Aturan wajib:",
    "- Bahasa Indonesia yang singkat, ramah, mudah dipahami orang awam.",
    "- Jangan membuat klaim menyembuhkan penyakit kulit atau diagnosis medis.",
    "- Pisahkan jenis kulit utama ('normal'|'kering'|'berminyak'|'kombinasi') dan tingkat sensitivitas ('rendah'|'sedang'|'tinggi').",
    "- Rekomendasi sunscreen wajib memilih salah satu: 'chemical', 'mineral', atau 'hybrid'.",
    "- JANGAN mengarang nama produk atau brand fiktif.",
    catalogContext,
    "Struktur JSON yang harus dikembalikan:",
    JSON.stringify({
      skinProfile: {
        skinType: "normal|kering|berminyak|kombinasi",
        sensitivityLevel: "rendah|sedang|tinggi",
        characteristics: ["maks 3 poin singkat"],
        explanation: "1-2 kalimat singkat alasan hasil analisis",
      },
      recommendations: {
        facialWash: {
          title: "nama jenis/formula",
          texture: "tekstur singkat",
          keyIngredients: ["maks 3 kandungan"],
          reason: "1 kalimat alasan",
          caution: "1 kalimat catatan singkat",
        },
        moisturizer: {
          title: "nama jenis/formula",
          texture: "tekstur singkat",
          keyIngredients: ["maks 4 kandungan"],
          reason: "1 kalimat alasan",
          caution: "1 kalimat catatan singkat",
        },
        sunscreen: {
          title: "nama jenis/formula",
          texture: "tekstur singkat",
          recommendedType: "chemical|mineral|hybrid",
          keyIngredients: ["maks 3 kandungan"],
          reason: "1 kalimat alasan",
          caution: "1 kalimat catatan singkat",
        },
      },
      dailyTips: {
        dos: ["maks 3 poin singkat"],
        donts: ["maks 3 poin singkat"],
        amRoutine: ["maks 4 langkah singkat"],
        pmRoutine: ["maks 4 langkah singkat"],
      },
    }),
    `Data jawaban pengguna: ${JSON.stringify(answers)}`,
  ].join("\n\n");
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    const parsed = JSON.parse(cleaned);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function toStringArray(v: unknown, max: number, fallback: string[]): string[] {
  if (!Array.isArray(v)) return fallback;
  const cleaned = v
    .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    .map((item) => item.trim().slice(0, 140))
    .slice(0, max);
  return cleaned.length > 0 ? cleaned : fallback;
}

function sanitizeLlmOutput(
  parsed: Record<string, unknown>,
  answers: AnalysisAnswers,
  catalog: CatalogProduct[]
): SkinAnalysisResult {
  const fallback = buildGuidedAnalysis(answers, catalog);
  const sp = (parsed.skinProfile ?? {}) as Record<string, unknown>;
  const recs = (parsed.recommendations ?? {}) as Record<string, unknown>;
  const tips = (parsed.dailyTips ?? {}) as Record<string, unknown>;

  const validSkins = new Set(["normal", "kering", "berminyak", "kombinasi"]);
  const validSens = new Set<SensitivityLevel>(["rendah", "sedang", "tinggi"]);
  const validSun = new Set<SunscreenType>(["chemical", "mineral", "hybrid"]);

  const inferred = inferSkinAndSensitivity(answers);
  const rawSkin = typeof sp.skinType === "string" ? sp.skinType.toLowerCase() : "";
  const skinType: Skin = validSkins.has(rawSkin) ? (rawSkin as Skin) : inferred.skinType;
  const rawSens = typeof sp.sensitivityLevel === "string" ? sp.sensitivityLevel.toLowerCase() : "";
  const sensitivityLevel: SensitivityLevel = validSens.has(rawSens as SensitivityLevel)
    ? (rawSens as SensitivityLevel)
    : inferred.sensitivityLevel;

  const fw = (recs.facialWash ?? {}) as Record<string, unknown>;
  const mo = (recs.moisturizer ?? {}) as Record<string, unknown>;
  const ss = (recs.sunscreen ?? {}) as Record<string, unknown>;
  const rawSunType = typeof ss.recommendedType === "string" ? ss.recommendedType.toLowerCase() : "";
  const recommendedSunType: SunscreenType = validSun.has(rawSunType as SunscreenType)
    ? (rawSunType as SunscreenType)
    : fallback.recommendations.sunscreen.recommendedType ?? "hybrid";

  const str = (val: unknown, fb: string, max = 220) =>
    typeof val === "string" && val.trim() ? val.trim().slice(0, max) : fb;

  return {
    skinProfile: {
      skinType,
      skinLabel: SKINS[skinType] ?? fallback.skinProfile.skinLabel,
      sensitivityLevel,
      characteristics: toStringArray(sp.characteristics, 3, fallback.skinProfile.characteristics),
      explanation: str(sp.explanation, fallback.skinProfile.explanation, 320),
    },
    recommendations: {
      facialWash: {
        category: "facial_wash",
        title: str(fw.title, fallback.recommendations.facialWash.title, 100),
        texture: str(fw.texture, fallback.recommendations.facialWash.texture, 100),
        keyIngredients: toStringArray(fw.keyIngredients, 4, fallback.recommendations.facialWash.keyIngredients),
        reason: str(fw.reason, fallback.recommendations.facialWash.reason),
        caution: str(fw.caution, fallback.recommendations.facialWash.caution),
      },
      moisturizer: {
        category: "moisturizer",
        title: str(mo.title, fallback.recommendations.moisturizer.title, 100),
        texture: str(mo.texture, fallback.recommendations.moisturizer.texture, 100),
        keyIngredients: toStringArray(mo.keyIngredients, 4, fallback.recommendations.moisturizer.keyIngredients),
        reason: str(mo.reason, fallback.recommendations.moisturizer.reason),
        caution: str(mo.caution, fallback.recommendations.moisturizer.caution),
      },
      sunscreen: {
        category: "sunscreen",
        title: str(ss.title, fallback.recommendations.sunscreen.title, 100),
        texture: str(ss.texture, fallback.recommendations.sunscreen.texture, 100),
        recommendedType: recommendedSunType,
        keyIngredients: toStringArray(ss.keyIngredients, 4, fallback.recommendations.sunscreen.keyIngredients),
        reason: str(ss.reason, fallback.recommendations.sunscreen.reason),
        caution: str(ss.caution, fallback.recommendations.sunscreen.caution),
      },
    },
    sunscreenComparison: buildSunscreenComparison(recommendedSunType),
    products: matchCatalogProducts(catalog, skinType, sensitivityLevel, recommendedSunType),
    dailyTips: {
      dos: toStringArray(tips.dos, 3, fallback.dailyTips.dos),
      donts: toStringArray(tips.donts, 3, fallback.dailyTips.donts),
      amRoutine: toStringArray(tips.amRoutine, 4, fallback.dailyTips.amRoutine),
      pmRoutine: toStringArray(tips.pmRoutine, 4, fallback.dailyTips.pmRoutine),
    },
    disclaimer: DISCLAIMER_TEXT,
  };
}

async function callGeminiJson(prompt: string): Promise<{ text: string; model: string } | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  const model = "gemini-2.0-flash";
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 900,
          responseMimeType: "application/json",
        },
      }),
    }
  );
  if (!res.ok) return null;
  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  return typeof text === "string" && text.trim() ? { text, model } : null;
}

async function callOpenAIJson(prompt: string): Promise<{ text: string; model: string } | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  const model = "gpt-4o-mini";
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      max_tokens: 900,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "Balas hanya JSON valid dalam Bahasa Indonesia." },
        { role: "user", content: prompt },
      ],
    }),
  });
  if (!res.ok) return null;
  const json = await res.json();
  const text = json?.choices?.[0]?.message?.content;
  return typeof text === "string" && text.trim() ? { text, model } : null;
}

export async function GET(request: NextRequest) {
  const db = createDb(request);
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }

  const { data, error } = await db
    .from("skin_analyses")
    .select("id, predicted_skin, sensitivity_level, answers, analysis_summary, model_used, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    return NextResponse.json(
      { history: [], warning: "Riwayat belum tersedia. Pastikan schema.sql terbaru sudah dijalankan di Supabase." },
      { status: 200 }
    );
  }

  return NextResponse.json({ history: data ?? [] });
}

export async function POST(request: NextRequest) {
  const db = createDb(request);
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk melakukan analisis kulit." },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Format data tidak valid." }, { status: 400 });
  }

  const answers = validateAnswers(body);
  if (!answers) {
    return NextResponse.json(
      { error: "Lengkapi seluruh pertanyaan analisis sebelum melanjutkan." },
      { status: 400 }
    );
  }

  // Load verified products only (if table exists and has verified rows)
  let catalog: CatalogProduct[] = [];
  const { data: catalogRows } = await db
    .from("product_catalog")
    .select("id, brand, name, category, texture, sunscreen_type, suitable_skin_types, key_ingredients, benefits, caution_notes, is_fragrance_free, source_url")
    .eq("is_verified", true);
  if (Array.isArray(catalogRows)) {
    catalog = catalogRows as CatalogProduct[];
  }

  const prompt = buildAnalysisPrompt(answers, catalog);
  let result: SkinAnalysisResult | null = null;
  let modelUsed = "guided";
  let mode: "ai" | "guided" = "guided";
  let aiNotice = "";

  try {
    const llm = (await callGeminiJson(prompt)) ?? (await callOpenAIJson(prompt));
    if (llm) {
      const parsed = extractJsonObject(llm.text);
      if (parsed) {
        result = sanitizeLlmOutput(parsed, answers, catalog);
        modelUsed = llm.model;
        mode = "ai";
      } else {
        aiNotice = "Respons AI tidak terstruktur, dialihkan ke analisis terpandu SkinSync.";
      }
    }
  } catch {
    aiNotice = "Koneksi AI sedang bermasalah, hasil disusun dengan analisis terpandu SkinSync.";
  }

  if (!result) {
    result = buildGuidedAnalysis(answers, catalog);
    modelUsed = "guided";
    mode = "guided";
  }

  // Save history into skin_analyses (best effort if migration hasn't run yet)
  let savedId: string | null = null;
  let saveWarning = "";
  const { data: inserted, error: insertError } = await db
    .from("skin_analyses")
    .insert({
      user_id: user.id,
      predicted_skin: result.skinProfile.skinType,
      sensitivity_level: result.skinProfile.sensitivityLevel,
      answers,
      analysis_summary: result,
      model_used: modelUsed,
    })
    .select("id, created_at")
    .single();

  if (insertError) {
    saveWarning = "Hasil berhasil dibuat, namun riwayat belum tersimpan. Pastikan schema.sql terbaru sudah dijalankan.";
  } else if (inserted?.id) {
    savedId = inserted.id;
    if (result.products.length > 0) {
      await db.from("analysis_product_recommendations").insert(
        result.products.map((p) => ({
          analysis_id: inserted.id,
          product_id: p.id,
          category: p.category,
          reason: p.reason,
          caution_note: p.caution,
        }))
      );
    }
  }

  return NextResponse.json({
    id: savedId,
    created_at: inserted?.created_at ?? new Date().toISOString(),
    model_used: modelUsed,
    mode,
    result,
    aiNotice: aiNotice || undefined,
    saveWarning: saveWarning || undefined,
  });
}
