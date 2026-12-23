export const SKINS = {
  normal: "Normal",
  kering: "Kering",
  berminyak: "Berminyak",
  kombinasi: "Kombinasi",
  sensitif: "Sensitif",
};

export const PRODUCTS = {
  cleanser: "Pembersih wajah",
  toner: "Toner hidrasi",
  vitc: "Serum vitamin C",
  moist: "Pelembap",
  sunscreen: "Sunscreen",
  exfo: "Eksfoliasi AHA/BHA",
  retinol: "Retinol",
};

export type Skin = keyof typeof SKINS;
export type Product = keyof typeof PRODUCTS;
export type Profile = { skin: Skin; products: Product[] };

export const SKIN_META: Record<Skin, { desc: string; note?: string }> = {
  normal: { desc: "Seimbang, tidak terlalu kering maupun berminyak." },
  kering: {
    desc: "Sering terasa ketarik, kusam, atau mudah bersisik.",
    note: "Jadwal lembut",
  },
  berminyak: { desc: "Cepat mengilap, terutama di seluruh area wajah." },
  kombinasi: { desc: "T-zone cenderung berminyak, area pipi normal atau kering." },
  sensitif: {
    desc: "Mudah memerah atau perih saat mencoba bahan aktif baru.",
    note: "Jadwal lembut",
  },
};

export const PRODUCT_META: Record<
  Product,
  { desc: string; amHint: string; pmHint: string; tag?: string; tagKind?: "am" | "retinol" | "exfo" }
> = {
  cleanser: {
    desc: "Langkah dasar untuk mengangkat kotoran & minyak.",
    amHint: "Pijat lembut 30–60 detik, lalu bilas dengan air hangat.",
    pmHint: "Bersihkan sisa sunscreen & polusi secara menyeluruh.",
  },
  toner: {
    desc: "Mengembalikan kelembapan & menyiapkan kulit.",
    amHint: "Tepuk ringan pada kulit setengah lembap.",
    pmHint: "Gunakan sebelum serum atau pelembap.",
  },
  vitc: {
    desc: "Antioksidan pencerah untuk rutinitas pagi.",
    amHint: "Teteskan 2–3 tetes merata sebelum pelembap.",
    pmHint: "Direkomendasikan khusus untuk pagi hari.",
    tag: "Pagi",
    tagKind: "am",
  },
  moist: {
    desc: "Mengunci hidrasi dan menjaga skin barrier.",
    amHint: "Oleskan tipis merata sebelum sunscreen.",
    pmHint: "Tutup rutinitas malam untuk mengunci hidrasi.",
  },
  sunscreen: {
    desc: "Perlindungan utama dari paparan sinar UV.",
    amHint: "Pakai dua jari, ulangi tiap 2–3 jam di luar ruangan.",
    pmHint: "Digunakan khusus pada pagi hari.",
    tag: "Pagi",
    tagKind: "am",
  },
  exfo: {
    desc: "Dijadwalkan otomatis 1–2× seminggu di malam hari.",
    amHint: "Dijadwalkan khusus malam hari agar lebih aman.",
    pmHint: "Cukup 1–2× seminggu. Hindari retinol malam ini & lanjutkan pelembap.",
    tag: "1–2×/mgg",
    tagKind: "exfo",
  },
  retinol: {
    desc: "Mendukung regenerasi kulit & kehalusan tekstur.",
    amHint: "Dijadwalkan khusus malam hari.",
    pmHint: "Oles tipis pada kulit kering, tanpa eksfoliasi.",
    tag: "Aktif · Malam",
    tagKind: "retinol",
  },
};

export const DAY_LABELS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"] as const;
export const DAY_NAMES_FULL = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
] as const;

export const today = () => new Date().toLocaleDateString("en-CA");

/**
 * Menentukan hari aktif mingguan (0 = Minggu .. 6 = Sabtu) untuk Retinol & Eksfoliasi AHA/BHA.
 * Aturan aman:
 * - Eksfoliasi SELALU dijadwalkan 1–2× seminggu (tidak pernah setiap hari).
 * - Retinol dan eksfoliasi TIDAK pernah jatuh di malam yang sama.
 * - Kulit sensitif & kering mendapat jadwal lebih lembut (eksfoliasi 1×/minggu).
 * - Ketika retinol & eksfoliasi sama-sama dipakai, malam aktif diselingi malam istirahat.
 */
export function getActiveDays({ skin, products }: Profile): {
  retinolDays: number[];
  exfoDays: number[];
} {
  const hasRetinol = products.includes("retinol");
  const hasExfo = products.includes("exfo");
  const isGentle = skin === "sensitif" || skin === "kering";
  const isOily = skin === "berminyak";

  let retinolDays: number[] = [];
  let exfoDays: number[] = [];

  if (hasRetinol && hasExfo) {
    if (isOily) {
      // Berminyak: eksfoliasi 2×/mgg & retinol 2×/mgg (tidak pernah malam yang sama)
      exfoDays = [2, 6]; // Selasa, Sabtu
      retinolDays = [0, 4]; // Minggu, Kamis
    } else {
      // Sensitif, kering, normal, kombinasi: 1×/mgg eksfoliasi & 2×/mgg retinol
      // dengan minimal 1 malam istirahat penuh di antara setiap malam aktif.
      exfoDays = [3]; // Rabu
      retinolDays = [1, 5]; // Senin, Jumat
    }
  } else if (hasExfo) {
    // Hanya eksfoliasi: selalu 1–2×/mgg (tidak pernah setiap hari)
    exfoDays = isGentle ? [3] : [2, 5]; // Lembut: Rabu | Lainnya: Selasa & Jumat
  } else if (hasRetinol) {
    // Hanya retinol
    retinolDays = isGentle ? [1, 5] : [1, 3, 5]; // Lembut: Sen, Jum | Lainnya: Sen, Rab, Jum
  }

  return { retinolDays, exfoDays };
}

export function formatDayList(days: number[]) {
  return days.map((d) => DAY_NAMES_FULL[d]).join(", ");
}

export function formatDayShortList(days: number[]) {
  return days.map((d) => DAY_LABELS[d]).join(", ");
}

export function routine(profile: Profile, day = new Date().getDay()) {
  const has = (p: Product) => profile.products.includes(p);
  const { retinolDays, exfoDays } = getActiveDays(profile);

  const am = (["cleanser", "toner", "vitc", "moist", "sunscreen"] as Product[]).filter(has);
  const pm = (["cleanser", "toner"] as Product[]).filter(has);

  if (retinolDays.includes(day)) pm.push("retinol");
  if (exfoDays.includes(day)) pm.push("exfo");
  if (has("moist")) pm.push("moist");

  return { am, pm };
}

export function formatTodayId() {
  return new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
