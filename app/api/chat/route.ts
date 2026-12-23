import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  PRODUCTS,
  SKINS,
  formatDayList,
  getActiveDays,
  routine,
  type Product,
  type Profile,
  type Skin,
} from "@/lib/rutin";
import { type CatalogProduct } from "@/lib/analysis";

type ChatMessage = { role: "user" | "assistant"; text: string };

const DISCLAIMER =
  "Catatan: panduan ini bersifat umum untuk edukasi perawatan kulit, bukan pengganti konsultasi dokter kulit.";

function buildSystemPrompt(profile: Profile | null, day = new Date().getDay()) {
  if (!profile) {
    return [
      "Kamu adalah SkinSync AI, asisten skincare berbahasa Indonesia yang ramah, ringkas, dan elegan.",
      "Pengguna belum melengkapi profil kulit. Arahkan dengan ramah ke menu Profil kulit (/kuis) jika mereka meminta jadwal personal.",
      "Hindari diagnosis medis. Selalu beri saran aman & praktis dalam 2–4 paragraf singkat atau bullet list.",
    ].join(" ");
  }

  const r = routine(profile, day);
  const owned = profile.products.map((p) => PRODUCTS[p]).join(", ") || "belum ada";
  const amList = r.am.map((p) => PRODUCTS[p]).join(" → ") || "belum ada";
  const pmList = r.pm.map((p) => PRODUCTS[p]).join(" → ") || "belum ada";

  return [
    "Kamu adalah SkinSync AI, asisten skincare berbahasa Indonesia yang ramah, modern, ringkas, dan mudah dipahami.",
    `Profil pengguna saat ini: jenis kulit ${SKINS[profile.skin]}.`,
    `Produk yang dimiliki: ${owned}.`,
    `Urutan pagi hari ini: ${amList}.`,
    `Urutan malam hari ini: ${pmList}.`,
    "Aturan penting: retinol dan eksfoliasi AHA/BHA tidak pernah dipakai di malam yang sama. Untuk kulit sensitif, kurangi frekuensi bahan aktif.",
    "Jawab secara personal sesuai profil pengguna, gunakan format ringkas (bullet singkat bila membantu), jangan memberi diagnosis medis.",
  ].join(" ");
}

function detectTopic(text: string): string | null {
  const q = text.toLowerCase();
  const hasRetinol = /\b(retinol|retinoid|tretinoin|adapalene)\b/.test(q);
  const hasExfo = /\b(exfo|eksfo|eksfoliasi|aha|bha|pha|peeling|glycolic|salicylic|lactic)\b/.test(q);

  if ((hasRetinol && hasExfo) || (/\b(campur|gabung|bareng|bersamaan|tumpuk)\b/.test(q) && /\b(aktif|retinol|exfo|eksfo|aha|bha)\b/.test(q))) {
    return "mix_retinol_exfo";
  }
  if (/\b(hamil|menyusui|bumil|busui|kehamilan)\b/.test(q)) return "pregnancy";
  if (/\b(brand|merk|merek|rekomendasi|rekomen|nama produk|produk apa|produk skincare|produk yg|produk yang|beli apa)\b/.test(q)) {
    return "product_rec";
  }
  if (hasExfo) return "exfo";
  if (hasRetinol) return "retinol";
  if (/\b(sunscreen|sunblock|spf|uv|sinar matahari|reapply)\b/.test(q)) return "sunscreen";
  if (/\b(vit\s*c|vitamin\s*c|vitc|ascorbic)\b/.test(q)) return "vitc";
  if (/\b(pelembap|pelembab|moisturizer|moist|skin\s*barrier|barrier)\b/.test(q)) return "moist";
  if (/\b(cleanser|pembersih|cuci muka|facial wash|sabun muka|sabun wajah)\b/.test(q)) return "cleanser";
  if (/\b(toner)\b/.test(q)) return "toner";
  if (/\b(purging|breakout|iritasi|kemerahan|merah|perih|panas|terbakar|mengelupas|gatal|jerawat|bruntusan)\b/.test(q)) {
    return "irritation_acne";
  }
  if (/\b(kering|ketarik|dehidrasi|kusam|flek|hiperpigmentasi|bekas jerawat|berminyak|kilap|komedo|pori|sensitif)\b/.test(q)) {
    return "skin_concern";
  }
  if (/\b(urutan|jadwal|rutinitas|malam ini|pagi ini|step|tahap|layering)\b/.test(q)) return "routine";
  return null;
}

function smartFallbackReply(
  question: string,
  profile: Profile | null,
  history: ChatMessage[] = [],
  catalog: CatalogProduct[] = []
): string {
  const q = question.toLowerCase().trim();
  const skinLabel = profile ? SKINS[profile.skin] : "belum diatur";
  const has = (p: Product) => (profile ? profile.products.includes(p) : false);
  const plan = profile ? getActiveDays(profile) : null;
  const r = profile ? routine(profile) : { am: [], pm: [] };
  const formatSteps = (arr: Product[]) =>
    arr.length ? arr.map((p, i) => `${i + 1}. ${PRODUCTS[p]}`).join("\n") : "Belum ada langkah.";

  // Detect intent of the user's current question
  const isImpact = /\b(dampak|efek|efek samping|akibat|bahaya|risiko|resiko|konsekuensi|masalah|kenapa tidak|kenapa ga|kenapa gak|kenapa jangan|over)\b/.test(q);
  const isDailyOrTooOften = /\b(tiap hari|setiap hari|terlalu sering|keseringan|berlebihan|tiap malam|setiap malam|terus menerus|terus-menerus)\b/.test(q);
  const isSkip = /\b(tidak pakai|ga pakai|gak pakai|tanpa|skip|lupa|jarang|tidak pake|ga pake|gak pake)\b/.test(q);
  const isBenefit = /\b(manfaat|fungsi|kegunaan|guna|kelebihan|khasiat|buat apa|untuk apa)\b/.test(q);
  const isFrequency = /\b(berapa kali|frekuensi|kapan|hari apa|jadwal|seminggu)\b/.test(q);
  const isSolution = /\b(mengatasi|solusi|gimana kalau|terlanjur|memperbaiki|menenangkan|cara atasi|sembuh|harus gimana|apa yang harus)\b/.test(q);
  const isCompare = /\b(beda|perbedaan|vs|versus|bedanya)\b/.test(q);
  const isMix = /\b(campur|gabung|bareng|bersamaan|tumpuk|boleh.*dengan)\b/.test(q);

  // Greeting / thanks
  if (/^(halo|hai|hi|hello|pagi|siang|sore|malam|assalam)/.test(q) && q.split(/\s+/).length <= 4) {
    return profile
      ? `Halo! Ada yang ingin ditanyakan tentang rutinitas kulit **${skinLabel}** kamu? Misalnya dampak bahan aktif, efek samping, urutan pakai, atau jadwal malam ini.`
      : "Halo! Aku SkinSync AI. Tanya apa saja seputar manfaat, dampak, efek samping, atau urutan pemakaian skincare ya!";
  }
  if (/^(terima kasih|makasih|thanks|makasi|oke|ok|sip|siap)\b/.test(q) && q.split(/\s+/).length <= 5) {
    return "Sama-sama! Kalau ada pertanyaan lanjutan soal dampak, efek samping, atau cara pakai produkmu, tanyakan saja ya.";
  }

  // Detect topic from current question, or fall back to recent history for follow-ups
  let topic = detectTopic(q);
  if (!topic && (isImpact || isDailyOrTooOften || isSkip || isBenefit || isFrequency || isSolution || isCompare || /\b(itu|nya|tersebut|gimana|apa lagi)\b/.test(q))) {
    for (let i = history.length - 1; i >= 0; i--) {
      const prevTopic = detectTopic(history[i].text);
      if (prevTopic) {
        topic = prevTopic;
        break;
      }
    }
  }

  // --- Topic-specific, intent-accurate answers ---

  if (topic === "mix_retinol_exfo") {
    if (isImpact || isMix || isDailyOrTooOften) {
      return `**Dampak mencampur Retinol & Eksfoliasi AHA/BHA di malam yang sama:**\n• **Iritasi & kemerahan** — keduanya mempercepat pergantian sel kulit sehingga efeknya berlipat ganda.\n• **Kulit kering, perih, & mengelupas** (tanda *over-exfoliation*).\n• **Skin barrier melemah** — kulit jadi mudah terasa panas saat memakai produk biasa atau terpapar matahari.\n• **Risiko breakout & hiperpigmentasi** akibat peradangan.\n\n**Cara aman:** Pisahkan ke malam berbeda dengan minimal jeda istirahat.${
        plan && (plan.retinolDays.length || plan.exfoDays.length)
          ? `\n• Jadwal SkinSync kamu (${skinLabel}):${plan.retinolDays.length ? ` Retinol (${formatDayList(plan.retinolDays)})` : ""}${plan.exfoDays.length ? ` · AHA/BHA (${formatDayList(plan.exfoDays)})` : ""}.`
          : ""
      }\n\n${DISCLAIMER}`;
    }
    if (isSolution) {
      return `**Jika sudah terlanjur memakai retinol & AHA/BHA bersamaan:**\n1. Hentikan kedua bahan aktif selama **5–7 hari**.\n2. Kembali ke rutinitas dasar: pembersih lembut, pelembap penenang, dan sunscreen di pagi hari.\n3. Hindari air panas & scrub fisik.\n4. Setelah kulit benar-benar tenang, mulai lagi satu per satu di malam yang terpisah.\n\n${DISCLAIMER}`;
    }
  }

  if (topic === "exfo") {
    if (isImpact || isDailyOrTooOften) {
      return `**Dampak eksfoliasi terlalu sering (misalnya setiap hari):**\n• **Skin barrier rusak** — lapisan pelindung kulit menipis karena sel kulit mati & baru ikut terkikis.\n• **Kemerahan, rasa perih/panas, & gatal** bahkan saat memakai air atau pelembap.\n• **Kulit mengelupas & terasa kering/ketarik**, atau justru makin berminyak karena dehidrasi (*rebound oil*).\n• **Jerawat meradang / breakout** dan **lebih sensitif terhadap sinar matahari** (mudah kusam/flek).\n\nKarena itu eksfoliasi AHA/BHA idealnya cukup **1–2× seminggu** saja.${
        has("exfo") && plan?.exfoDays.length
          ? `\n• Di jadwal SkinSync kamu (${skinLabel}): **${plan.exfoDays.length}×/minggu (${formatDayList(plan.exfoDays)})**.`
          : ""
      }\n\n${DISCLAIMER}`;
    }
    if (isSkip) {
      return "**Dampak jarang atau tidak melakukan eksfoliasi:**\n• Sebenarnya aman jika kulitmu sensitif atau belum butuh bahan aktif.\n• Namun pada beberapa orang, penumpukan sel kulit mati dapat membuat wajah tampak **lebih kusam**, tekstur terasa kasar, atau komedo lebih mudah muncul.\n• Cukup mulai pelan **1× seminggu** saat kulit sudah terbiasa dengan rutinitas dasar.";
    }
    if (isBenefit) {
      return "**Manfaat eksfoliasi AHA/BHA:**\n• **AHA** (permukaan kulit): membantu mengangkat sel kulit mati, mencerahkan tampilan kusam, dan menghaluskan tekstur.\n• **BHA** (ke dalam pori): membantu membersihkan minyak berlebih, komedo, dan pori tersumbat.\n• Hasilnya lebih optimal bila dipakai cukup **1–2× seminggu** di malam hari.";
    }
    if (isSolution) {
      return `**Cara mengatasi dampak over-exfoliation:**\n1. Hentikan eksfoliasi AHA/BHA dan retinol sementara **1–2 minggu**.\n2. Fokus ke pembersih lembut, pelembap (ceramide/panthenol), dan wajib sunscreen pagi hari.\n3. Kompres dingin bila terasa perih/panas.\n4. Saat mulai lagi, batasi **1× seminggu** dulu.\n\n${DISCLAIMER}`;
    }
    if (isFrequency) {
      return `**Frekuensi eksfoliasi AHA/BHA yang disarankan:**\n• Umumnya cukup **1–2× seminggu** di malam hari (tidak setiap hari).\n• Kulit **sensitif & kering**: cukup **1× seminggu**.\n• Kulit **normal/kombinasi/berminyak**: **1–2× seminggu**, dipisah dari malam retinol.${
        has("exfo") && plan?.exfoDays.length
          ? `\n• Jadwal kamu saat ini: **${plan.exfoDays.length}×/minggu (${formatDayList(plan.exfoDays)})**.`
          : ""
      }`;
    }
    return `**Panduan singkat Eksfoliasi AHA/BHA:**\n• Cukup **1–2× seminggu** pada malam hari.\n• Jangan digabung dengan retinol di malam yang sama.\n• Selalu ikuti pelembap dan gunakan sunscreen keesokan paginya.${
      has("exfo") && plan?.exfoDays.length
        ? `\n• Jadwal SkinSync kamu: **${formatDayList(plan.exfoDays)}**.`
        : ""
    }\n\n${DISCLAIMER}`;
  }

  if (topic === "retinol") {
    if (isImpact || isDailyOrTooOften) {
      return `**Dampak / efek samping penggunaan Retinol (terutama jika terlalu sering atau dosis tinggi):**\n• **Kering, mengelupas, & terasa ketarik** pada 2–6 minggu awal (adaptasi kulit).\n• **Kemerahan & rasa perih** bila dipakai di atas kulit basah atau dicampur eksfoliasi.\n• **Purging sementara** — jerawat kecil di area yang memang biasa berjerawat.\n• **Fotosensitivitas meningkat** — kulit lebih mudah terbakar matahari jika tidak pakai sunscreen.\n• **Tidak dianjurkan** untuk ibu hamil atau menyusui.\n\n**Cara meminimalkan dampak:** Gunakan sebesar biji kacang polong pada kulit kering, selingi malam istirahat, dan lapisi pelembap (*sandwich method*).${
        has("retinol") && plan?.retinolDays.length
          ? `\n• Jadwal SkinSync kamu: **${plan.retinolDays.length}×/minggu (${formatDayList(plan.retinolDays)})**.`
          : ""
      }\n\n${DISCLAIMER}`;
    }
    if (isBenefit) {
      return "**Manfaat Retinol untuk kulit:**\n• Mendukung regenerasi sel kulit sehingga tekstur terasa lebih halus.\n• Membantu menyamarkan garis halus, noda bekas jerawat, dan tampilan pori.\n• Membantu mengontrol komedo bila dipakai rutin dan bertahap di malam hari.";
    }
    if (isFrequency) {
      return `**Frekuensi aman Retinol:**\n• Pemula / kulit sensitif / kering: **1–2× seminggu**.\n• Kulit yang sudah terbiasa: **2–3× seminggu** di malam hari.\n• Jangan dipakai di malam yang sama dengan AHA/BHA.${
        has("retinol") && plan?.retinolDays.length
          ? `\n• Jadwal kamu saat ini: **${plan.retinolDays.length}×/minggu (${formatDayList(plan.retinolDays)})**.`
          : ""
      }`;
    }
    return `**Panduan memakai Retinol:**\n• Pakai hanya di malam hari pada kulit kering, cukup sebesar biji kacang polong.\n• Hindari sudut mata & bibir, lalu tutup dengan pelembap.\n• Wajib memakai sunscreen keesokan paginya.${
      has("retinol") && plan?.retinolDays.length
        ? `\n• Jadwal SkinSync kamu: **${formatDayList(plan.retinolDays)}**.`
        : ""
    }\n\n${DISCLAIMER}`;
  }

  if (topic === "sunscreen") {
    if (isSkip || isImpact) {
      return "**Dampak tidak memakai (atau melewatkan) sunscreen:**\n• **Penuaan dini lebih cepat** — garis halus & kulit kendur akibat paparan sinar UVA.\n• **Flek hitam, kusam, & bekas jerawat makin gelap** (hiperpigmentasi).\n• **Kulit mudah kemerahan atau terbakar matahari**, terutama bila memakai retinol atau AHA/BHA.\n• **Hasil skincare lain tidak maksimal**, karena kulit terus mengalami stres UV setiap hari.\n\n**Solusi:** Pakai sekitar dua jari penuh setiap pagi dan reapply tiap 2–3 jam (kamu bisa pakai **Timer Reapply Sunscreen 2 jam** di halaman Jadwal!).";
    }
    if (isBenefit) {
      return "**Manfaat utama Sunscreen:**\n• Melindungi kulit dari sinar UVA (penuaan dini & flek) dan UVB (kulit terbakar).\n• Menjaga efektivitas bahan aktif seperti Vitamin C, Retinol, dan AHA/BHA.\n• Membantu warna kulit tetap lebih merata dalam jangka panjang.";
    }
    return "**Panduan pemakaian Sunscreen:**\n• Gunakan sekitar **2 jari penuh** untuk wajah & leher, 15 menit sebelum beraktivitas di luar.\n• Reapply setiap **2–3 jam** saat di luar ruangan atau berkeringat.\n• Gunakan fitur **Pengingat Reapply Sunscreen** di halaman Jadwal agar tidak lupa!";
  }

  if (topic === "vitc") {
    if (isImpact || isDailyOrTooOften) {
      return "**Dampak / efek samping Serum Vitamin C:**\n• Pada sebagian kulit sensitif atau konsentrasi tinggi, bisa menimbulkan **rasa cekit-cekit, kemerahan, atau kering ringan**.\n• Bila serum sudah teroksidasi (berubah cokelat tua/oranye pekat), efektivitasnya turun dan berpotensi mengiritasi kulit.\n• Hindari menumpuk langsung dengan eksfoliasi asam kuat pada waktu yang sama.\n\n**Tips aman:** Mulai 2–3 tetes di pagi hari, simpan di tempat sejuk, dan selalu lanjutkan sunscreen.";
    }
    if (isBenefit) {
      return "**Manfaat Serum Vitamin C:**\n• Antioksidan yang membantu menangkal radikal bebas dari sinar UV & polusi.\n• Membantu mencerahkan kulit kusam dan menyamarkan noda hitam/bekas jerawat.\n• Mendukung kekenyalan kulit bila dipadukan dengan sunscreen di pagi hari.";
    }
    return `Serum Vitamin C paling optimal dipakai **pagi hari** sebelum pelembap dan sunscreen (2–3 tetes merata). Simpan di tempat sejuk agar tidak cepat teroksidasi.${
      has("sunscreen") ? " Kombinasi dengan Sunscreen yang sudah kamu miliki sudah sangat tepat!" : " Tambahkan Sunscreen agar perlindungannya maksimal."
    }`;
  }

  if (topic === "moist") {
    if (isSkip || isImpact) {
      return "**Dampak tidak memakai pelembap:**\n• **Skin barrier melemah** sehingga air mudah menguap (dehidrasi).\n• Kulit terasa **ketarik, kusam, atau bersisik**.\n• Pada kulit berminyak, dehidrasi justru memicu **produksi minyak berlebih** (*rebound oil*).\n• Risiko iritasi meningkat bila kamu juga menggunakan retinol atau eksfoliasi AHA/BHA.";
    }
    if (isBenefit) {
      return "**Manfaat Pelembap:**\n• Mengunci hidrasi dan menjaga kekuatan skin barrier.\n• Membantu meredakan kulit kering/ketarik setelah mencuci wajah atau memakai bahan aktif.\n• Membuat tekstur kulit terasa lebih lembut & nyaman sepanjang hari.";
    }
    return "Gunakan pelembap pagi (sebelum sunscreen) dan malam (sebagai langkah penutup untuk mengunci hidrasi). Pilih tekstur gel ringan untuk kulit berminyak atau krim lebih kaya untuk kulit kering.";
  }

  if (topic === "cleanser") {
    if (isDailyOrTooOften || isImpact) {
      return "**Dampak mencuci wajah terlalu sering atau pakai sabun yang terlalu keras:**\n• Minyak alami pelindung kulit terkikis sehingga wajah terasa **kering, ketarik, dan perih**.\n• Skin barrier terganggu, membuat kulit lebih mudah iritasi atau memproduksi minyak berlebih.\n• Cukup cuci wajah **2× sehari** (pagi & malam) dengan pembersih lembut selama 30–60 detik.";
    }
    if (isSkip) {
      return "**Dampak jarang membersihkan wajah (terutama malam hari):**\n• Sisa sunscreen, minyak, dan polusi menyumbat pori sehingga memicu **komedo, kusam, dan jerawat**.\n• Produk skincare setelahnya jadi tidak menyerap optimal.";
    }
    return "Gunakan pembersih wajah lembut **2× sehari** (pagi & malam). Pijat ringan 30–60 detik lalu bilas dengan air suhu ruang atau hangat kuku.";
  }

  if (topic === "toner") {
    if (isBenefit) {
      return "**Manfaat Toner hidrasi:**\n• Mengembalikan kelembapan segera setelah mencuci muka.\n• Membantu menenangkan kulit & mempersiapkan wajah agar serum/pelembap lebih mudah meresap.";
    }
    if (isSkip || isImpact) {
      return "Melewatkan toner hidrasi umumnya **tidak berbahaya** — langkah wajib tetap pembersih, pelembap, dan sunscreen. Namun jika kulit terasa cepat ketarik atau sedang memakai bahan aktif, toner hidrasi membantu menjaga kelembapan tambahan.";
    }
    return "Aplikasikan toner hidrasi dengan menepuk lembut pada kulit setengah lembap segera setelah mencuci wajah.";
  }

  if (topic === "irritation_acne") {
    if (isCompare && q.includes("purging")) {
      return "**Perbedaan Purging vs Breakout/Iritasi:**\n• **Purging**: muncul setelah mulai bahan aktif (retinol/AHA/BHA), berlokasi di area yang memang biasa berjerawat, dan membaik dalam **4–6 minggu**.\n• **Breakout / iritasi**: muncul di area baru yang biasanya bersih, sering disertai perih, gatal, panas, atau kemerahan merata.\n\nJika keluhan terasa menyakitkan atau tak kunjung membaik, hentikan produk pemicu dan konsultasikan ke dokter kulit.\n\n" + DISCLAIMER;
    }
    return `**Saat kulit terasa iritasi, merah, perih, atau berjerawat:**\n• **Dampak jika dipaksa lanjut bahan aktif:** peradangan bisa makin berat dan skin barrier makin rusak.\n• **Langkah pertolongan pertama:**\n  1. Hentikan dulu retinol & eksfoliasi AHA/BHA selama **5–7 hari**.\n  2. Fokus ke rutinitas dasar: pembersih lembut + pelembap + sunscreen pagi hari.\n  3. Hindari menggaruk atau memencet jerawat.\n• Bila keluhan berat/berkepanjangan, segera konsultasi dengan dokter kulit.\n\n${DISCLAIMER}`;
  }

  if (topic === "pregnancy") {
    return `**Keamanan skincare untuk ibu hamil & menyusui:**\n• Sebaiknya **hindari retinol/retinoid** karena berisiko tidak aman selama kehamilan.\n• Konsultasikan terlebih dahulu pemakaian eksfoliasi asam (AHA/BHA) dengan dokter kandungan atau dokter kulit.\n• Umumnya aman difokuskan pada langkah dasar: pembersih lembut, toner hidrasi, pelembap, dan sunscreen.\n\n${DISCLAIMER}`;
  }

  if (topic === "routine") {
    if (!profile) {
      return "Urutan dasar skincare yang umum:\n\n☀️ Pagi: Pembersih → Toner hidrasi → Serum vitamin C → Pelembap → Sunscreen.\n🌙 Malam: Pembersih → Toner hidrasi → Bahan aktif (retinol ATAU AHA/BHA di malam berbeda) → Pelembap.\n\nLengkapi menu **Profil kulit** agar jadwal otomatis sesuai produkmu.";
    }
    return `Berdasarkan profil kulit **${skinLabel}** dan produkmu hari ini:\n\n☀️ **Pagi:**\n${formatSteps(r.am)}\n\n🌙 **Malam:**\n${formatSteps(r.pm)}\n\nTips: beri jeda 1–2 menit sebelum memakai bahan aktif atau sunscreen agar menyerap nyaman.`;
  }

  if (topic === "skin_concern") {
    if (q.includes("kering") || q.includes("ketarik") || q.includes("dehidrasi")) {
      return `**Tips kulit kering / ketarik:**\n• Hindari sabun muka yang terlalu kesat & air terlalu panas.\n• Kunci kelembapan segera dengan toner hidrasi + pelembap.\n• Batasi eksfoliasi maksimal **1× seminggu** agar tidak makin kering.\n${profile ? `• Profil kamu tercatat **${skinLabel}**, jadi fokus utama adalah menjaga hidrasi barrier.` : ""}`;
    }
    if (q.includes("berminyak") || q.includes("kilap") || q.includes("komedo") || q.includes("pori")) {
      return `**Tips kulit berminyak, pori, & komedo:**\n• Tetap pakai pelembap ringan agar kulit tidak memproduksi minyak ekstra karena dehidrasi.\n• Eksfoliasi AHA/BHA **1–2× seminggu** membantu membersihkan pori tersumbat.\n• Hindari cuci muka berlebihan (cukup 2× sehari).`;
    }
    if (q.includes("kusam") || q.includes("flek") || q.includes("hiperpigmentasi") || q.includes("bekas")) {
      return "**Tips kulit kusam & noda gelap:**\n• Kombinasi **Sunscreen** setiap pagi + **Serum Vitamin C** membantu mencegah noda makin gelap.\n• Eksfoliasi AHA/BHA terukur **1–2× seminggu** membantu mengangkat sel kulit mati.\n• Konsistensi jauh lebih efektif daripada menumpuk banyak bahan aktif sekaligus.";
    }
    return `**Tips untuk kulit sensitif:**\n• Lakukan *patch test* 24–48 jam di belakang telinga sebelum memakai produk baru.\n• Gunakan bahan aktif secara bertahap dan beri malam istirahat penuh (SkinSync otomatis membatasi eksfoliasi 1×/minggu untuk kulit sensitif).\n• Utamakan pembersih lembut, pelembap, dan sunscreen.`;
  }

  if (topic === "product_rec") {
    const targetSkin: Skin = profile?.skin ?? "normal";
    const matched = catalog.filter((item) =>
      item.suitable_skin_types.includes(targetSkin)
    );

    if (matched.length > 0) {
      const grouped = matched
        .slice(0, 6)
        .map(
          (p) =>
            `• **${p.brand} — ${p.name}** (${p.texture}): ${p.key_ingredients.slice(0, 3).join(", ")}`
        )
        .join("\n");
      return `Berikut rekomendasi produk terverifikasi untuk kulit **${SKINS[targetSkin]}**:\n\n${grouped}\n\nUntuk perbandingan sunscreen dan penjelasan lebih lengkap, kamu juga bisa membuka menu **Analisis**.`;
    }

    const formulaBySkin: Record<Skin, string> = {
      normal:
        "• **Facial Wash**: Gentle gel cleanser (Glycerin, Allantoin)\n• **Moisturizer**: Lotion / gel-cream ringan (Ceramide, Hyaluronic Acid)\n• **Sunscreen**: SPF 30–50 PA+++ Hybrid/Chemical bertekstur ringan",
      kering:
        "• **Facial Wash**: Hydrating cream/milk cleanser tanpa SLS keras (Ceramide, Glycerin)\n• **Moisturizer**: Rich barrier cream (Ceramide, Panthenol, Shea Butter)\n• **Sunscreen**: Hydrating SPF 30–50 PA+++ yang melembapkan",
      berminyak:
        "• **Facial Wash**: Lightweight gel/foam cleanser (Niacinamide, BHA lembut)\n• **Moisturizer**: Water-based gel cepat meresap (Hyaluronic Acid, Niacinamide)\n• **Sunscreen**: SPF 30–50 PA+++ gel/watery dengan hasil akhir ringan-matte",
      kombinasi:
        "• **Facial Wash**: Balanced gentle gel cleanser (Glycerin, Panthenol)\n• **Moisturizer**: Gel-cream ringan (Ceramide, Niacinamide, Hyaluronic Acid)\n• **Sunscreen**: SPF 30–50 PA+++ Hybrid/Gel-lotion yang nyaman di T-zone maupun pipi",
      sensitif:
        "• **Facial Wash**: Ultra-gentle fragrance-free cleanser (Panthenol, Centella Asiatica)\n• **Moisturizer**: Krim sederhana bebas pewangi (Ceramide, Madecassoside)\n• **Sunscreen**: Mineral SPF 30–50 PA+++ (Zinc Oxide / Titanium Dioxide)",
    };

    return `Saat ini SkinSync hanya menampilkan nama brand yang sudah terverifikasi di katalog agar tidak mengarang produk.\n\nUntuk kulit **${SKINS[targetSkin]}**, ini panduan formula & kandungan yang paling cocok dicari:\n\n${formulaBySkin[targetSkin]}\n\nBuka menu **Analisis** untuk melihat hasil lengkap dan perbandingan jenis sunscreen (Chemical, Mineral, Hybrid).`;
  }

  // Fallback when topic truly isn't recognized — keep user-friendly & free of dev jargon
  return `Aku belum menangkap topik pastinya dari pertanyaan tersebut. Coba sebutkan produk atau keluhannya, misalnya:\n• Rekomendasi produk untuk kulit ${skinLabel}\n• Dampak eksfoliasi setiap hari\n• Dampak tidak pakai sunscreen\n• Efek samping retinol\n• Urutan skincareku hari ini`;
}

async function callGemini(systemPrompt: string, history: ChatMessage[], message: string) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const contents = [
    ...history.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.text }],
    })),
    { role: "user", parts: [{ text: message }] },
  ];

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { temperature: 0.6, maxOutputTokens: 500 },
      }),
    }
  );
  if (!res.ok) return null;
  const json = await res.json();
  const reply = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  return typeof reply === "string" && reply.trim() ? reply.trim() : null;
}

async function callOpenAI(systemPrompt: string, history: ChatMessage[], message: string) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.6,
      max_tokens: 480,
      messages: [
        { role: "system", content: systemPrompt },
        ...history.map((m) => ({ role: m.role, content: m.text })),
        { role: "user", content: message },
      ],
    }),
  });
  if (!res.ok) return null;
  const json = await res.json();
  const reply = json?.choices?.[0]?.message?.content;
  return typeof reply === "string" && reply.trim() ? reply.trim() : null;
}

export async function POST(request: NextRequest) {
  const db = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: () => {},
      },
    }
  );

  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk menggunakan SkinSync AI." },
      { status: 401 }
    );
  }

  let body: { message?: unknown; history?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Format permintaan tidak valid." }, { status: 400 });
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message || message.length > 800) {
    return NextResponse.json(
      { error: "Pertanyaan harus berisi 1 sampai 800 karakter." },
      { status: 400 }
    );
  }

  const history: ChatMessage[] = Array.isArray(body.history)
    ? body.history
        .slice(-6)
        .filter(
          (m): m is ChatMessage =>
            !!m &&
            typeof m === "object" &&
            (m.role === "user" || m.role === "assistant") &&
            typeof m.text === "string" &&
            m.text.length <= 1200
        )
    : [];

  const { data: profileRow } = await db
    .from("profiles")
    .select("skin, products")
    .eq("user_id", user.id)
    .maybeSingle();

  const profile: Profile | null =
    profileRow && profileRow.skin in SKINS
      ? {
          skin: profileRow.skin as Skin,
          products: Array.isArray(profileRow.products)
            ? profileRow.products.filter((p): p is Product => p in PRODUCTS)
            : [],
        }
      : null;

  let catalog: CatalogProduct[] = [];
  const { data: catalogRows } = await db
    .from("product_catalog")
    .select(
      "id, brand, name, category, texture, sunscreen_type, suitable_skin_types, key_ingredients, benefits, caution_notes, is_fragrance_free, source_url"
    )
    .eq("is_verified", true);
  if (Array.isArray(catalogRows)) {
    catalog = catalogRows as CatalogProduct[];
  }

  const systemPrompt = buildSystemPrompt(profile);

  let reply: string | null = null;
  let mode: "ai" | "assistant" = "assistant";

  try {
    reply = await callGemini(systemPrompt, history, message);
    if (!reply) reply = await callOpenAI(systemPrompt, history, message);
    if (reply) mode = "ai";
  } catch {
    reply = null;
  }

  if (!reply) {
    reply = smartFallbackReply(message, profile, history, catalog);
    mode = "assistant";
  }

  return NextResponse.json({ reply, mode });
}
