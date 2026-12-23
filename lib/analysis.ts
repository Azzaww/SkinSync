import type { Skin } from "@/lib/rutin";

export type SensitivityLevel = "rendah" | "sedang" | "tinggi";
export type SunscreenType = "chemical" | "mineral" | "hybrid";
export type ProductCategory = "facial_wash" | "moisturizer" | "sunscreen";

export type AnalysisAnswers = {
  oiliness: "sangat_kering" | "sedikit_kering" | "seimbang" | "berminyak";
  tzone: "merata_kering" | "merata_nyaman" | "tzone_berminyak" | "seluruh_berminyak";
  tightness: "selalu" | "kadang" | "tidak";
  sensitivity: "jarang" | "kadang" | "sering";
  concerns: string[];
  sunPref: "ringan_matte" | "lembap_glow" | "tanpa_perih" | "fleksibel";
  notes?: string;
};

export type CatalogProduct = {
  id: string;
  brand: string;
  name: string;
  category: ProductCategory;
  texture: string;
  sunscreen_type: SunscreenType | null;
  suitable_skin_types: string[];
  key_ingredients: string[];
  benefits: string[];
  caution_notes: string;
  is_fragrance_free: boolean;
  source_url: string | null;
};

export type SunscreenComparisonItem = {
  type: SunscreenType;
  label: string;
  summary: string;
  bestFor: string;
  isRecommended: boolean;
};

export type FormulaRecommendation = {
  category: ProductCategory;
  title: string;
  texture: string;
  recommendedType?: SunscreenType;
  keyIngredients: string[];
  reason: string;
  caution: string;
};

export type MatchedProduct = {
  id: string;
  brand: string;
  name: string;
  category: ProductCategory;
  texture: string;
  keyIngredients: string[];
  benefits: string[];
  reason: string;
  caution: string;
  sourceUrl: string | null;
};

export type SkinAnalysisResult = {
  skinProfile: {
    skinType: Exclude<Skin, "sensitif"> | "sensitif";
    skinLabel: string;
    sensitivityLevel: SensitivityLevel;
    characteristics: string[];
    explanation: string;
  };
  recommendations: {
    facialWash: FormulaRecommendation;
    moisturizer: FormulaRecommendation;
    sunscreen: FormulaRecommendation;
  };
  sunscreenComparison: SunscreenComparisonItem[];
  products: MatchedProduct[];
  dailyTips: {
    dos: string[];
    donts: string[];
    amRoutine: string[];
    pmRoutine: string[];
  };
  disclaimer: string;
};

export type AnalysisRecord = {
  id: string;
  predicted_skin: Skin;
  sensitivity_level: SensitivityLevel;
  answers: AnalysisAnswers;
  analysis_summary: SkinAnalysisResult;
  model_used: string;
  created_at: string;
};

export const ANALYSIS_OPTIONS = {
  oiliness: [
    { value: "sangat_kering", label: "Kering / kusam", desc: "Jarang mengilap, kadang bersisik" },
    { value: "sedikit_kering", label: "Agak kering", desc: "Hampir tidak berminyak" },
    { value: "seimbang", label: "Seimbang", desc: "Lembap dan terasa nyaman" },
    { value: "berminyak", label: "Cepat mengilap", desc: "Minyak terasa jelas di siang hari" },
  ],
  tzone: [
    { value: "merata_kering", label: "Seluruh wajah kering", desc: "Dahi, hidung, dan pipi terasa sama" },
    { value: "merata_nyaman", label: "Merata & normal", desc: "Tidak ada area yang menonjol" },
    { value: "tzone_berminyak", label: "T-zone saja berminyak", desc: "Dahi & hidung mengilap, pipi normal/kering" },
    { value: "seluruh_berminyak", label: "Hampir seluruh wajah", desc: "Pipi dan T-zone sama-sama berminyak" },
  ],
  tightness: [
    { value: "selalu", label: "Sering ketarik", desc: "Terasa kering atau kencang usai bilas" },
    { value: "kadang", label: "Kadang-kadang", desc: "Hanya di area tertentu saja" },
    { value: "tidak", label: "Tidak terasa ketarik", desc: "Tetap terasa lembut dan nyaman" },
  ],
  sensitivity: [
    { value: "jarang", label: "Jarang bereaksi", desc: "Umumnya aman mencoba produk baru" },
    { value: "kadang", label: "Sesekali sensitif", desc: "Kadang memerah saat cuaca/produk keras" },
    { value: "sering", label: "Mudah merah / perih", desc: "Sering cekit-cekit, gatal, atau iritasi" },
  ],
  concerns: [
    { value: "kusam", label: "Wajah kusam" },
    { value: "jerawat", label: "Jerawat & komedo" },
    { value: "dehidrasi", label: "Kurang lembap" },
    { value: "kemerahan", label: "Mudah kemerahan" },
    { value: "noda_gelap", label: "Bekas jerawat / flek" },
    { value: "pori_besar", label: "Tampilan pori" },
  ],
  sunPref: [
    { value: "ringan_matte", label: "Ringan & matte", desc: "Cepat menyerap, tidak lengket" },
    { value: "lembap_glow", label: "Lembap & dewy", desc: "Menambah kelembapan kulit" },
    { value: "tanpa_perih", label: "Super lembut", desc: "Minim risiko perih di mata & kulit" },
    { value: "fleksibel", label: "Apa saja yang cocok", desc: "Ikuti rekomendasi paling pas" },
  ],
} as const;

export const ALLOWED_VALUES = {
  oiliness: new Set(ANALYSIS_OPTIONS.oiliness.map((o) => o.value)),
  tzone: new Set(ANALYSIS_OPTIONS.tzone.map((o) => o.value)),
  tightness: new Set(ANALYSIS_OPTIONS.tightness.map((o) => o.value)),
  sensitivity: new Set(ANALYSIS_OPTIONS.sensitivity.map((o) => o.value)),
  concerns: new Set(ANALYSIS_OPTIONS.concerns.map((o) => o.value)),
  sunPref: new Set(ANALYSIS_OPTIONS.sunPref.map((o) => o.value)),
};

export const SENSITIVITY_LABELS: Record<SensitivityLevel, string> = {
  rendah: "Rendah",
  sedang: "Sedang",
  tinggi: "Tinggi",
};

export const DISCLAIMER_TEXT =
  "Hasil ini bersifat edukatif berdasarkan jawabanmu dan bukan diagnosis medis. Bila keluhan berat atau menetap, konsultasikan dengan dokter kulit.";

export function inferSkinAndSensitivity(answers: AnalysisAnswers): {
  skinType: Skin;
  sensitivityLevel: SensitivityLevel;
} {
  const sensitivityLevel: SensitivityLevel =
    answers.sensitivity === "sering"
      ? "tinggi"
      : answers.sensitivity === "kadang"
      ? "sedang"
      : "rendah";

  let skinType: Skin = "normal";

  if (answers.tzone === "tzone_berminyak") {
    skinType = "kombinasi";
  } else if (
    answers.tzone === "seluruh_berminyak" ||
    answers.oiliness === "berminyak"
  ) {
    skinType = "berminyak";
  } else if (
    answers.tzone === "merata_kering" ||
    answers.oiliness === "sangat_kering" ||
    (answers.oiliness === "sedikit_kering" && answers.tightness === "selalu")
  ) {
    skinType = "kering";
  } else {
    skinType = "normal";
  }

  return { skinType, sensitivityLevel };
}

export function buildSunscreenComparison(
  recommended: SunscreenType
): SunscreenComparisonItem[] {
  const items: SunscreenComparisonItem[] = [
    {
      type: "chemical",
      label: "Chemical",
      summary: "Menyerap sinar UV. Tekstur ringan dan minim white cast.",
      bestFor: "Kulit berminyak, kombinasi, & normal",
      isRecommended: recommended === "chemical",
    },
    {
      type: "mineral",
      label: "Mineral (Physical)",
      summary: "Memantulkan UV (Zinc Oxide/Titanium Dioxide). Lebih lembut.",
      bestFor: "Kulit sensitif & mudah kemerahan",
      isRecommended: recommended === "mineral",
    },
    {
      type: "hybrid",
      label: "Hybrid",
      summary: "Gabungan keduanya: perlindungan nyaman dengan white cast minimal.",
      bestFor: "Kulit kombinasi, normal, atau sensitif ringan",
      isRecommended: recommended === "hybrid",
    },
  ];
  return items;
}

export function matchCatalogProducts(
  catalog: CatalogProduct[],
  skinType: Skin,
  sensitivityLevel: SensitivityLevel,
  recommendedSunscreen: SunscreenType
): MatchedProduct[] {
  const targets =
    sensitivityLevel === "tinggi" ? [skinType, "sensitif"] : [skinType];
  const categories: ProductCategory[] = ["facial_wash", "moisturizer", "sunscreen"];
  const results: MatchedProduct[] = [];

  for (const cat of categories) {
    const candidates = catalog.filter((item) => {
      if (item.category !== cat) return false;
      const skinOk = item.suitable_skin_types.some((t) => targets.includes(t as Skin));
      if (!skinOk) return false;
      if (sensitivityLevel === "tinggi" && !item.is_fragrance_free) return false;
      return true;
    });

    candidates.sort((a, b) => {
      if (cat === "sunscreen") {
        const aMatch = a.sunscreen_type === recommendedSunscreen ? 1 : 0;
        const bMatch = b.sunscreen_type === recommendedSunscreen ? 1 : 0;
        if (bMatch !== aMatch) return bMatch - aMatch;
      }
      return Number(b.is_fragrance_free) - Number(a.is_fragrance_free);
    });

    for (const p of candidates.slice(0, 2)) {
      results.push({
        id: p.id,
        brand: p.brand,
        name: p.name,
        category: p.category,
        texture: p.texture,
        keyIngredients: p.key_ingredients,
        benefits: p.benefits,
        reason: `Cocok untuk kulit ${skinType}${
          sensitivityLevel === "tinggi" && p.is_fragrance_free
            ? " dengan formula bebas pewangi"
            : ""
        }.`,
        caution: p.caution_notes || "Lakukan patch test sebelum pemakaian rutin.",
        sourceUrl: p.source_url,
      });
    }
  }

  return results;
}

export function buildGuidedAnalysis(
  answers: AnalysisAnswers,
  catalog: CatalogProduct[] = []
): SkinAnalysisResult {
  const { skinType, sensitivityLevel } = inferSkinAndSensitivity(answers);
  const isHighSens = sensitivityLevel === "tinggi";
  const skinLabelMap: Record<Skin, string> = {
    normal: "Normal",
    kering: "Kering",
    berminyak: "Berminyak",
    kombinasi: "Kombinasi",
    sensitif: "Sensitif",
  };

  // Pick sunscreen type based on tolerance & preference
  let sunType: SunscreenType = "hybrid";
  if (isHighSens || answers.sunPref === "tanpa_perih") {
    sunType = "mineral";
  } else if (skinType === "berminyak" || answers.sunPref === "ringan_matte") {
    sunType = "chemical";
  } else if (skinType === "kombinasi" || skinType === "normal") {
    sunType = "hybrid";
  } else if (skinType === "kering") {
    sunType = answers.sunPref === "ringan_matte" ? "hybrid" : "chemical";
  }

  const characteristics: string[] = [];
  if (skinType === "berminyak") {
    characteristics.push("Produksi minyak tinggi di sebagian besar wajah");
  } else if (skinType === "kombinasi") {
    characteristics.push("T-zone lebih berminyak dibanding area pipi");
  } else if (skinType === "kering") {
    characteristics.push("Kulit cenderung kekurangan kelembapan alami");
  } else {
    characteristics.push("Kadar minyak dan kelembapan cukup seimbang");
  }

  if (answers.tightness === "selalu") {
    characteristics.push("Sering terasa ketarik setelah mencuci wajah");
  }
  if (sensitivityLevel === "tinggi") {
    characteristics.push("Sensitivitas tinggi: mudah merah atau perih");
  } else if (sensitivityLevel === "sedang") {
    characteristics.push("Sensitivitas sedang: perlu selektif pada pewangi/aktif kuat");
  } else {
    characteristics.push("Toleransi kulit relatif baik");
  }

  const explanationMap: Record<Skin, string> = {
    normal:
      "Kulitmu terasa seimbang dan tidak terlalu berminyak maupun kering. Fokus utamanya adalah menjaga hidrasi dan perlindungan UV.",
    kering:
      "Jawabanmu menunjukkan kulit mudah terasa kering atau ketarik setelah cuci muka. Prioritaskan formula yang lembut dan melembapkan.",
    berminyak:
      "Minyak tampak cepat muncul hampir di seluruh wajah. Pilih tekstur ringan agar nyaman dipakai tanpa terasa berat atau lengket.",
    kombinasi:
      "Area T-zone lebih cepat berminyak sementara pipi terasa lebih normal atau kering. Formula ringan yang seimbang adalah pilihan terbaik.",
    sensitif:
      "Kulitmu membutuhkan formula sederhana yang menenangkan dan minim bahan pemicu iritasi.",
  };

  const facialWashBySkin: Record<Skin, FormulaRecommendation> = {
    normal: {
      category: "facial_wash",
      title: "Gentle Gel Cleanser",
      texture: "Gel lembut, pH seimbang",
      keyIngredients: ["Glycerin", "Allantoin", "Amino Acid Surfactant"],
      reason: "Membersihkan kotoran tanpa membuat kulit terasa ketarik.",
      caution: "Cukup cuci muka 2× sehari dengan air suhu ruang.",
    },
    kering: {
      category: "facial_wash",
      title: "Hydrating Cream / Milk Cleanser",
      texture: "Krim lembut atau busa minimal",
      keyIngredients: ["Ceramide", "Glycerin", "Panthenol"],
      reason: "Menjaga kelembapan alami agar kulit tidak semakin kering usai bilas.",
      caution: "Hindari sabun wajah berbusa tinggi atau mengandung SLS keras.",
    },
    berminyak: {
      category: "facial_wash",
      title: "Lightweight Gel / Foam Cleanser",
      texture: "Gel ringan, non-comedogenic",
      keyIngredients: ["Niacinamide", "Salicylic Acid lembut", "Glycerin"],
      reason: "Membantu mengangkat minyak berlebih tanpa mengeringkan barrier.",
      caution: "Hindari mencuci wajah lebih dari 2× sehari agar tidak memicu minyak berlebih.",
    },
    kombinasi: {
      category: "facial_wash",
      title: "Balanced Gentle Gel Cleanser",
      texture: "Gel bening, pH seimbang",
      keyIngredients: ["Glycerin", "Panthenol", "Niacinamide"],
      reason: "Membersihkan T-zone yang berminyak sekaligus tetap lembut di area pipi.",
      caution: "Hindari scrub fisik yang kasar.",
    },
    sensitif: {
      category: "facial_wash",
      title: "Ultra-Gentle Fragrance-Free Cleanser",
      texture: "Gel lembut / lotion tanpa pewangi",
      keyIngredients: ["Panthenol", "Centella Asiatica", "Allantoin"],
      reason: "Minim risiko perih dan kemerahan saat membersihkan wajah.",
      caution: "Utamakan formula bebas pewangi dan alkohol denat.",
    },
  };

  const moistBySkin: Record<Skin, FormulaRecommendation> = {
    normal: {
      category: "moisturizer",
      title: "Balanced Lotion / Gel-Cream",
      texture: "Lotion ringan atau gel-cream",
      keyIngredients: ["Hyaluronic Acid", "Ceramide", "Squalane"],
      reason: "Menjaga kelembapan harian tanpa terasa berat.",
      caution: "Tetap pakai pagi dan malam agar barrier stabil.",
    },
    kering: {
      category: "moisturizer",
      title: "Rich Barrier Cream",
      texture: "Krim lembap yang kaya",
      keyIngredients: ["Ceramide", "Shea Butter", "Hyaluronic Acid", "Panthenol"],
      reason: "Mengunci kelembapan lebih lama untuk mengurangi rasa kering & ketarik.",
      caution: "Aplikasikan pada kulit yang masih sedikit lembap.",
    },
    berminyak: {
      category: "moisturizer",
      title: "Water-Based Gel Moisturizer",
      texture: "Gel / water-based cepat meresap",
      keyIngredients: ["Hyaluronic Acid", "Niacinamide", "Centella Asiatica"],
      reason: "Menghidrasi kulit berminyak tanpa terasa lengket atau menyumbat pori.",
      caution: "Jangan melewatkan pelembap meski kulit berminyak.",
    },
    kombinasi: {
      category: "moisturizer",
      title: "Lightweight Gel-Cream",
      texture: "Gel-cream atau lotion ringan",
      keyIngredients: ["Ceramide", "Niacinamide", "Hyaluronic Acid"],
      reason: "Cukup ringan untuk T-zone namun tetap melembapkan area pipi.",
      caution: "Bisa oles sedikit lebih tipis di area T-zone.",
    },
    sensitif: {
      category: "moisturizer",
      title: "Soothing Fragrance-Free Cream",
      texture: "Krim sederhana tanpa pewangi",
      keyIngredients: ["Ceramide", "Panthenol", "Madecassoside"],
      reason: "Formula ringkas untuk membantu menenangkan kulit sensitif.",
      caution: "Hindari pewangi, essential oil pekat, dan bahan aktif ganda.",
    },
  };

  const sunBySkin: Record<Skin, FormulaRecommendation> = {
    normal: {
      category: "sunscreen",
      title: `SPF 30–50 PA+++ (${sunType === "chemical" ? "Chemical" : sunType === "mineral" ? "Mineral" : "Hybrid"})`,
      texture: "Lotion ringan atau serum gel",
      recommendedType: sunType,
      keyIngredients: ["UV Filter Broad-Spectrum", "Glycerin", "Vitamin E"],
      reason: "Nyaman dipakai harian dengan perlindungan UV seimbang.",
      caution: "Gunakan 2 jari penuh dan reapply tiap 2–3 jam di luar ruangan.",
    },
    kering: {
      category: "sunscreen",
      title: `Hydrating SPF 30–50 PA+++ (${sunType === "chemical" ? "Chemical" : sunType === "mineral" ? "Mineral" : "Hybrid"})`,
      texture: "Krim lembut yang melembapkan",
      recommendedType: sunType,
      keyIngredients: ["Ceramide", "Hyaluronic Acid", "Glycerin"],
      reason: "Membantu melindungi dari UV sekaligus menjaga kelembapan kulit kering.",
      caution: "Aplikasikan setelah moisturizer meresap agar tidak pilling.",
    },
    berminyak: {
      category: "sunscreen",
      title: `Oil-Control SPF 30–50 PA+++ (${sunType === "chemical" ? "Chemical" : sunType === "mineral" ? "Mineral" : "Hybrid"})`,
      texture: "Gel / watery, hasil akhir ringan-matte",
      recommendedType: sunType,
      keyIngredients: ["Niacinamide", "Silica ringan", "Broad-Spectrum UV Filter"],
      reason: "Cepat meresap dan terasa ringan untuk kulit yang mudah mengilap.",
      caution: "Bersihkan dengan facial wash lembut di malam hari.",
    },
    kombinasi: {
      category: "sunscreen",
      title: `Balanced SPF 30–50 PA+++ (${sunType === "chemical" ? "Chemical" : sunType === "mineral" ? "Mineral" : "Hybrid"})`,
      texture: "Gel-lotion ringan, nyaman di semua area",
      recommendedType: sunType,
      keyIngredients: ["Broad-Spectrum UV Filter", "Hyaluronic Acid", "Niacinamide"],
      reason: "Tidak membuat T-zone terasa berat dan tidak mengeringkan pipi.",
      caution: "Reapply tiap 2–3 jam saat banyak aktivitas di luar.",
    },
    sensitif: {
      category: "sunscreen",
      title: "Gentle Mineral SPF 30–50 PA+++",
      texture: "Lotion lembut tanpa pewangi",
      recommendedType: "mineral",
      keyIngredients: ["Zinc Oxide", "Titanium Dioxide", "Centella Asiatica"],
      reason: "Filter mineral umumnya lebih ramah bagi kulit yang mudah perih.",
      caution: "Pilih label fragrance-free dan lakukan patch test terlebih dahulu.",
    },
  };

  const fw = { ...facialWashBySkin[skinType] };
  const mo = { ...moistBySkin[skinType] };
  const ss = { ...sunBySkin[skinType] };

  if (isHighSens && skinType !== "sensitif") {
    fw.caution = "Karena sensitivitas tinggi, pilih varian bebas pewangi & SLS keras.";
    mo.caution = "Prioritaskan formula sederhana, bebas pewangi, & minim bahan iritan.";
    ss.recommendedType = "mineral";
    ss.title = "Gentle Mineral SPF 30–50 PA+++";
    ss.reason = "Karena kulitmu mudah bereaksi, mineral sunscreen umumnya lebih lembut dan minim rasa perih.";
    ss.caution = "Pilih label fragrance-free & lakukan patch test di rahang dulu.";
  }

  const dos = [
    "Gunakan 3 langkah dasar secara konsisten: facial wash, moisturizer, sunscreen.",
    "Pakai sunscreen 2 jari setiap pagi meski cuaca mendung.",
    isHighSens
      ? "Lakukan patch test 24–48 jam sebelum mencoba produk baru."
      : "Beri jeda 1–2 menit antar langkah agar produk meresap baik.",
  ];

  const donts = [
    "Jangan mencuci muka terlalu sering atau dengan air terlalu panas.",
    "Jangan menggabungkan eksfoliasi AHA/BHA dan retinol di malam yang sama.",
    isHighSens
      ? "Hindari produk dengan pewangi kuat atau alkohol tinggi."
      : "Jangan melewatkan moisturizer meski kulit sedang berminyak.",
  ];

  return {
    skinProfile: {
      skinType,
      skinLabel: skinLabelMap[skinType],
      sensitivityLevel,
      characteristics,
      explanation: explanationMap[skinType],
    },
    recommendations: {
      facialWash: fw,
      moisturizer: mo,
      sunscreen: ss,
    },
    sunscreenComparison: buildSunscreenComparison(ss.recommendedType ?? sunType),
    products: matchCatalogProducts(
      catalog,
      skinType,
      sensitivityLevel,
      ss.recommendedType ?? sunType
    ),
    dailyTips: {
      dos,
      donts,
      amRoutine: [
        "Facial wash lembut",
        "Moisturizer sesuai tekstur kulit",
        "Sunscreen SPF 30–50 PA+++ (2 jari)",
      ],
      pmRoutine: [
        "Facial wash (bersihkan sisa sunscreen)",
        "Bahan aktif opsional (terjadwal 1–2×/mgg bila perlu)",
        "Moisturizer untuk mengunci hidrasi",
      ],
    },
    disclaimer: DISCLAIMER_TEXT,
  };
}
