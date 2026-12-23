-- ============================================================================
-- SkinSync — Skema Database PostgreSQL (Supabase)
-- Cara pakai: Supabase Dashboard > SQL Editor > New query > paste > Run
--
-- Catatan Keamanan & Kompatibilitas:
--   1. Autentikasi & password hashing (bcrypt/argon2) dikelola sepenuhnya oleh
--      Supabase Auth (`auth.users`). Tidak ada password plaintext atau data
--      sensitif yang disimpan di schema `public`.
--   2. Seluruh akses dari frontend menggunakan Supabase client (PostgREST)
--      yang terparameterisasi untuk mencegah SQL injection.
--   3. Skema ini 100% kompatibel dengan tabel & kolom yang sudah dipakai
--      aplikasi (`public.profiles` dan `public.checklists`) serta aman
--      dijalankan ulang (idempotent) pada database baru maupun lama.
-- ============================================================================


-- ============================================================================
-- 1. DATABASE INITIALIZATION & HELPER FUNCTIONS
-- ============================================================================

-- Pastikan schema public tersedia (standar Supabase).
create schema if not exists public;

-- Fungsi trigger generik untuk memperbarui kolom `updated_at` secara otomatis.
-- `set search_path = ''` mencegah search_path hijacking (Supabase Advisor).
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

comment on function public.set_updated_at() is
  'Trigger helper untuk mengisi updated_at secara otomatis setiap kali baris diperbarui.';


-- ============================================================================
-- 2. PEMBUATAN TABEL (NORMALISASI KATALOG + TABEL UTAMA)
-- ============================================================================

-- 2a. Tabel referensi jenis kulit (normalized lookup catalog)
create table if not exists public.skin_types (
  code                text primary key,
  name                text not null,
  description         text not null default '',
  is_gentle_schedule  boolean not null default false,
  sort_order          smallint not null default 0,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- 2b. Tabel referensi produk skincare (normalized lookup catalog)
create table if not exists public.skincare_products (
  code                  text primary key,
  name                  text not null,
  category              text not null,
  recommended_period    text not null,
  description           text not null default '',
  is_active_ingredient  boolean not null default false,
  sort_order            smallint not null default 0,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- 2c. Profil kulit pengguna (1 baris per pengguna)
--     Menjaga nama tabel & kolom asli agar kompatibel dengan frontend/backend.
create table if not exists public.profiles (
  user_id     uuid primary key references auth.users(id) on delete cascade on update cascade,
  skin        text not null,
  products    text[] not null default '{}',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 2d. Checklist rutinitas harian pengguna (1 baris per pengguna per tanggal)
create table if not exists public.checklists (
  user_id     uuid not null references auth.users(id) on delete cascade on update cascade,
  day         date not null,
  done        text[] not null default '{}',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, day)
);

-- Migrasi aman untuk database lama (menambahkan kolom timestamp jika belum ada)
alter table public.profiles   add column if not exists created_at timestamptz not null default now();
alter table public.profiles   add column if not exists updated_at timestamptz not null default now();
alter table public.checklists add column if not exists created_at timestamptz not null default now();
alter table public.checklists add column if not exists updated_at timestamptz not null default now();

-- 2e. Katalog produk skincare terverifikasi (untuk rekomendasi produk nyata)
--     PENTING: Jangan mengisi produk fiktif. Hanya tambahkan data produk yang
--     valid/terverifikasi (misalnya melalui admin atau import sumber resmi).
create table if not exists public.product_catalog (
  id                   uuid primary key default gen_random_uuid(),
  brand                text not null,
  name                 text not null,
  category             text not null,
  texture              text not null,
  sunscreen_type       text,
  suitable_skin_types  text[] not null default '{}',
  key_ingredients      text[] not null default '{}',
  benefits             text[] not null default '{}',
  caution_notes        text not null default '',
  is_fragrance_free    boolean not null default false,
  is_verified          boolean not null default false,
  source_url           text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (brand, name)
);

-- 2f. Riwayat tes & hasil AI Skin Analysis per pengguna
create table if not exists public.skin_analyses (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users(id) on delete cascade on update cascade,
  predicted_skin     text not null,
  sensitivity_level  text not null,
  answers            jsonb not null default '{}'::jsonb,
  analysis_summary   jsonb not null default '{}'::jsonb,
  model_used         text not null default 'guided',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- 2g. Riwayat rekomendasi produk yang ditautkan ke suatu hasil analisis
create table if not exists public.analysis_product_recommendations (
  id            uuid primary key default gen_random_uuid(),
  analysis_id   uuid not null references public.skin_analyses(id) on delete cascade on update cascade,
  product_id    uuid references public.product_catalog(id) on delete set null on update cascade,
  category      text not null,
  reason        text not null default '',
  caution_note  text not null default '',
  created_at    timestamptz not null default now()
);


-- ============================================================================
-- 3. PRIMARY KEY & FOREIGN KEY CONSTRAINTS
-- ============================================================================

-- Primary Key sudah didefinisikan pada langkah pembuatan tabel:
--   - public.skin_types(code)
--   - public.skincare_products(code)
--   - public.profiles(user_id)
--   - public.checklists(user_id, day)
--
-- Foreign Key:
--   - profiles.user_id   -> auth.users(id)      ON DELETE CASCADE ON UPDATE CASCADE
--   - checklists.user_id -> auth.users(id)      ON DELETE CASCADE ON UPDATE CASCADE
--   - profiles.skin      -> skin_types(code)    ON DELETE RESTRICT ON UPDATE CASCADE
--     (RESTRICT mencegah jenis kulit terhapus jika masih dipakai profil aktif)

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'fk_profiles_skin_type'
      and conrelid = 'public.profiles'::regclass
  ) then
    -- Ditambahkan dengan NOT VALID dulu agar aman pada database yang sudah berisi
    -- data `profiles`; langsung divalidasi setelah seed `skin_types` di bagian 5.
    alter table public.profiles
      add constraint fk_profiles_skin_type
      foreign key (skin)
      references public.skin_types(code)
      on update cascade
      on delete restrict
      not valid;
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'fk_skin_analyses_skin_type'
      and conrelid = 'public.skin_analyses'::regclass
  ) then
    alter table public.skin_analyses
      add constraint fk_skin_analyses_skin_type
      foreign key (predicted_skin)
      references public.skin_types(code)
      on update cascade
      on delete restrict
      not valid;
  end if;
end;
$$;


-- ============================================================================
-- 4. CONSTRAINTS, TRIGGERS, INDEXES & ROW LEVEL SECURITY (RLS)
-- ============================================================================

-- 4a. Check constraints (integritas data di level database, bukan hanya frontend)
do $$
begin
  -- skin_types
  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_skin_types_code_format' and conrelid = 'public.skin_types'::regclass
  ) then
    alter table public.skin_types
      add constraint chk_skin_types_code_format
      check (code ~ '^[a-z][a-z0-9_]*$');
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_skin_types_sort_order' and conrelid = 'public.skin_types'::regclass
  ) then
    alter table public.skin_types
      add constraint chk_skin_types_sort_order
      check (sort_order >= 0);
  end if;

  -- skincare_products
  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_skincare_products_code_format' and conrelid = 'public.skincare_products'::regclass
  ) then
    alter table public.skincare_products
      add constraint chk_skincare_products_code_format
      check (code ~ '^[a-z][a-z0-9_]*$');
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_skincare_products_category' and conrelid = 'public.skincare_products'::regclass
  ) then
    alter table public.skincare_products
      add constraint chk_skincare_products_category
      check (category in ('pembersih', 'persiapan', 'serum', 'pelembap', 'proteksi', 'bahan_aktif'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_skincare_products_period' and conrelid = 'public.skincare_products'::regclass
  ) then
    alter table public.skincare_products
      add constraint chk_skincare_products_period
      check (recommended_period in ('am', 'pm', 'both'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_skincare_products_sort_order' and conrelid = 'public.skincare_products'::regclass
  ) then
    alter table public.skincare_products
      add constraint chk_skincare_products_sort_order
      check (sort_order >= 0);
  end if;

  -- profiles
  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_profiles_products_valid' and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint chk_profiles_products_valid
      check (
        array_position(products, null) is null
        and products <@ array['cleanser','toner','vitc','moist','sunscreen','exfo','retinol']::text[]
      );
  end if;

  -- checklists
  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_checklists_day_valid' and conrelid = 'public.checklists'::regclass
  ) then
    alter table public.checklists
      add constraint chk_checklists_day_valid
      check (day >= date '2020-01-01');
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_checklists_done_valid' and conrelid = 'public.checklists'::regclass
  ) then
    alter table public.checklists
      add constraint chk_checklists_done_valid
      check (
        array_position(done, null) is null
        and done <@ array[
          'am:cleanser','am:toner','am:vitc','am:moist','am:sunscreen',
          'pm:cleanser','pm:toner','pm:retinol','pm:exfo','pm:moist'
        ]::text[]
      );
  end if;

  -- product_catalog
  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_product_catalog_category' and conrelid = 'public.product_catalog'::regclass
  ) then
    alter table public.product_catalog
      add constraint chk_product_catalog_category
      check (category in ('facial_wash', 'moisturizer', 'sunscreen'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_product_catalog_sunscreen_type' and conrelid = 'public.product_catalog'::regclass
  ) then
    alter table public.product_catalog
      add constraint chk_product_catalog_sunscreen_type
      check (
        sunscreen_type is null
        or sunscreen_type in ('chemical', 'mineral', 'hybrid')
      );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_product_catalog_skin_types' and conrelid = 'public.product_catalog'::regclass
  ) then
    alter table public.product_catalog
      add constraint chk_product_catalog_skin_types
      check (
        array_position(suitable_skin_types, null) is null
        and suitable_skin_types <@ array['normal','kering','berminyak','kombinasi','sensitif']::text[]
      );
  end if;

  -- skin_analyses
  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_skin_analyses_sensitivity' and conrelid = 'public.skin_analyses'::regclass
  ) then
    alter table public.skin_analyses
      add constraint chk_skin_analyses_sensitivity
      check (sensitivity_level in ('rendah', 'sedang', 'tinggi'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_skin_analyses_json_object' and conrelid = 'public.skin_analyses'::regclass
  ) then
    alter table public.skin_analyses
      add constraint chk_skin_analyses_json_object
      check (
        jsonb_typeof(answers) = 'object'
        and jsonb_typeof(analysis_summary) = 'object'
      );
  end if;

  -- analysis_product_recommendations
  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_analysis_rec_category' and conrelid = 'public.analysis_product_recommendations'::regclass
  ) then
    alter table public.analysis_product_recommendations
      add constraint chk_analysis_rec_category
      check (category in ('facial_wash', 'moisturizer', 'sunscreen'));
  end if;
end;
$$;

-- 4b. Trigger otomatis untuk updated_at pada seluruh tabel
drop trigger if exists trg_skin_types_updated_at on public.skin_types;
create trigger trg_skin_types_updated_at
  before update on public.skin_types
  for each row execute function public.set_updated_at();

drop trigger if exists trg_skincare_products_updated_at on public.skincare_products;
create trigger trg_skincare_products_updated_at
  before update on public.skincare_products
  for each row execute function public.set_updated_at();

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_checklists_updated_at on public.checklists;
create trigger trg_checklists_updated_at
  before update on public.checklists
  for each row execute function public.set_updated_at();

drop trigger if exists trg_product_catalog_updated_at on public.product_catalog;
create trigger trg_product_catalog_updated_at
  before update on public.product_catalog
  for each row execute function public.set_updated_at();

drop trigger if exists trg_skin_analyses_updated_at on public.skin_analyses;
create trigger trg_skin_analyses_updated_at
  before update on public.skin_analyses
  for each row execute function public.set_updated_at();

-- 4c. Indexes untuk pencarian, filtering, dan performa relasi
create index if not exists idx_skin_types_sort
  on public.skin_types (sort_order);

create index if not exists idx_skincare_products_sort
  on public.skincare_products (sort_order);

create index if not exists idx_profiles_skin
  on public.profiles (skin);

create index if not exists idx_profiles_updated_at
  on public.profiles (updated_at desc);

create index if not exists idx_profiles_products_gin
  on public.profiles using gin (products);

create index if not exists idx_checklists_day
  on public.checklists (day desc);

create index if not exists idx_checklists_user_day_desc
  on public.checklists (user_id, day desc);

create index if not exists idx_product_catalog_category_verified
  on public.product_catalog (category, is_verified);

create index if not exists idx_product_catalog_skin_gin
  on public.product_catalog using gin (suitable_skin_types);

create index if not exists idx_skin_analyses_user_created
  on public.skin_analyses (user_id, created_at desc);

create index if not exists idx_skin_analyses_predicted_skin
  on public.skin_analyses (predicted_skin);

create index if not exists idx_analysis_product_rec_analysis
  on public.analysis_product_recommendations (analysis_id);

create index if not exists idx_analysis_product_rec_product
  on public.analysis_product_recommendations (product_id);

-- 4d. Privileges (Least Privilege Principle)
revoke all on public.profiles, public.checklists, public.skin_analyses, public.analysis_product_recommendations from public, anon;
grant select, insert, update, delete on public.profiles, public.checklists, public.skin_analyses, public.analysis_product_recommendations to authenticated;

revoke insert, update, delete on public.skin_types, public.skincare_products, public.product_catalog from public, anon, authenticated;
grant select on public.skin_types, public.skincare_products, public.product_catalog to anon, authenticated;

-- 4e. Row Level Security (RLS)
alter table public.skin_types enable row level security;
alter table public.skincare_products enable row level security;
alter table public.product_catalog enable row level security;
alter table public.profiles enable row level security;
alter table public.checklists enable row level security;
alter table public.skin_analyses enable row level security;
alter table public.analysis_product_recommendations enable row level security;

-- Hapus policy lama jika database pernah memakai skema sebelumnya
drop policy if exists "milik sendiri" on public.profiles;
drop policy if exists "milik sendiri" on public.checklists;

-- Policy read-only untuk tabel katalog referensi
drop policy if exists "skin_types_read_all" on public.skin_types;
create policy "skin_types_read_all"
  on public.skin_types for select
  to anon, authenticated
  using (true);

drop policy if exists "skincare_products_read_all" on public.skincare_products;
create policy "skincare_products_read_all"
  on public.skincare_products for select
  to anon, authenticated
  using (true);

-- Policy granular per aksi pada public.profiles (optimasi `(select auth.uid())`)
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own"
  on public.profiles for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Policy granular per aksi pada public.checklists (optimasi `(select auth.uid())`)
drop policy if exists "checklists_select_own" on public.checklists;
create policy "checklists_select_own"
  on public.checklists for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "checklists_insert_own" on public.checklists;
create policy "checklists_insert_own"
  on public.checklists for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "checklists_update_own" on public.checklists;
create policy "checklists_update_own"
  on public.checklists for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "checklists_delete_own" on public.checklists;
create policy "checklists_delete_own"
  on public.checklists for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Policy read-only untuk katalog produk terverifikasi
drop policy if exists "product_catalog_read_verified" on public.product_catalog;
create policy "product_catalog_read_verified"
  on public.product_catalog for select
  to anon, authenticated
  using (is_verified = true);

-- Policy granular per aksi pada public.skin_analyses
drop policy if exists "skin_analyses_select_own" on public.skin_analyses;
create policy "skin_analyses_select_own"
  on public.skin_analyses for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "skin_analyses_insert_own" on public.skin_analyses;
create policy "skin_analyses_insert_own"
  on public.skin_analyses for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "skin_analyses_update_own" on public.skin_analyses;
create policy "skin_analyses_update_own"
  on public.skin_analyses for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "skin_analyses_delete_own" on public.skin_analyses;
create policy "skin_analyses_delete_own"
  on public.skin_analyses for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Policy granular pada public.analysis_product_recommendations (terikat kepemilikan skin_analyses)
drop policy if exists "analysis_rec_select_own" on public.analysis_product_recommendations;
create policy "analysis_rec_select_own"
  on public.analysis_product_recommendations for select
  to authenticated
  using (
    exists (
      select 1 from public.skin_analyses sa
      where sa.id = analysis_id
        and sa.user_id = (select auth.uid())
    )
  );

drop policy if exists "analysis_rec_insert_own" on public.analysis_product_recommendations;
create policy "analysis_rec_insert_own"
  on public.analysis_product_recommendations for insert
  to authenticated
  with check (
    exists (
      select 1 from public.skin_analyses sa
      where sa.id = analysis_id
        and sa.user_id = (select auth.uid())
    )
  );

drop policy if exists "analysis_rec_delete_own" on public.analysis_product_recommendations;
create policy "analysis_rec_delete_own"
  on public.analysis_product_recommendations for delete
  to authenticated
  using (
    exists (
      select 1 from public.skin_analyses sa
      where sa.id = analysis_id
        and sa.user_id = (select auth.uid())
    )
  );

-- 4f. Dokumentasi tabel & kolom
comment on table public.skin_types is 'Katalog referensi jenis kulit yang didukung oleh SkinSync.';
comment on column public.skin_types.code is 'Kode unik jenis kulit (sinkron dengan SKINS di lib/rutin.ts).';
comment on column public.skin_types.is_gentle_schedule is 'True jika jadwal bahan aktif dikurangi (mis. kulit sensitif).';

comment on table public.skincare_products is 'Katalog referensi produk skincare yang didukung oleh SkinSync.';
comment on column public.skincare_products.code is 'Kode unik produk (sinkron dengan PRODUCTS di lib/rutin.ts).';
comment on column public.skincare_products.recommended_period is 'Waktu pemakaian utama: am, pm, atau both.';
comment on column public.skincare_products.is_active_ingredient is 'True untuk bahan aktif kuat seperti retinol & AHA/BHA.';

comment on table public.profiles is 'Profil kulit dan daftar produk milik setiap pengguna SkinSync.';
comment on column public.profiles.user_id is 'UUID pengguna dari auth.users (PK & FK).';
comment on column public.profiles.skin is 'Kode jenis kulit pengguna, mengacu ke public.skin_types(code).';
comment on column public.profiles.products is 'Array kode produk valid yang dimiliki pengguna.';

comment on table public.checklists is 'Catatan checklist harian langkah skincare pagi/malam per pengguna.';
comment on column public.checklists.day is 'Tanggal lokal rutinitas pengguna (format YYYY-MM-DD).';
comment on column public.checklists.done is 'Array langkah selesai dengan format "<am|pm>:<kode_produk>".';

comment on table public.product_catalog is 'Katalog produk skincare terverifikasi (facial wash, moisturizer, sunscreen) untuk rekomendasi nyata.';
comment on column public.product_catalog.is_verified is 'Hanya baris bernilai true yang ditampilkan ke pengguna.';
comment on table public.skin_analyses is 'Riwayat tes dan hasil terstruktur AI Skin Analysis milik setiap pengguna.';
comment on column public.skin_analyses.sensitivity_level is 'Tingkat sensitivitas kulit: rendah, sedang, atau tinggi.';
comment on column public.skin_analyses.analysis_summary is 'Output JSON terstruktur hasil analisis AI / guided engine.';
comment on table public.analysis_product_recommendations is 'Relasi riwayat rekomendasi produk pada setiap hasil analisis.';


-- ============================================================================
-- 5. INITIAL DATA / SEED DATA (SINKRON DENGAN lib/rutin.ts)
-- ============================================================================

insert into public.skin_types (code, name, description, is_gentle_schedule, sort_order)
values
  ('normal',    'Normal',    'Seimbang, tidak terlalu kering maupun berminyak.', false, 1),
  ('kering',    'Kering',    'Sering terasa ketarik, kusam, atau mudah bersisik.', true, 2),
  ('berminyak', 'Berminyak', 'Cepat mengilap, terutama di seluruh area wajah.', false, 3),
  ('kombinasi', 'Kombinasi', 'T-zone cenderung berminyak, area pipi normal atau kering.', false, 4),
  ('sensitif',  'Sensitif',  'Mudah memerah atau perih saat mencoba bahan aktif baru.', true, 5)
on conflict (code) do update
set
  name               = excluded.name,
  description        = excluded.description,
  is_gentle_schedule = excluded.is_gentle_schedule,
  sort_order         = excluded.sort_order;

insert into public.skincare_products
  (code, name, category, recommended_period, description, is_active_ingredient, sort_order)
values
  ('cleanser',  'Pembersih wajah',    'pembersih',   'both', 'Langkah dasar untuk mengangkat kotoran dan minyak.', false, 1),
  ('toner',     'Toner hidrasi',      'persiapan',   'both', 'Mengembalikan kelembapan dan menyiapkan kulit.', false, 2),
  ('vitc',      'Serum vitamin C',    'serum',       'am',   'Antioksidan pencerah untuk rutinitas pagi.', false, 3),
  ('moist',     'Pelembap',           'pelembap',    'both', 'Mengunci hidrasi dan menjaga skin barrier.', false, 4),
  ('sunscreen', 'Sunscreen',          'proteksi',    'am',   'Perlindungan utama dari paparan sinar UV.', false, 5),
  ('exfo',      'Eksfoliasi AHA/BHA', 'bahan_aktif', 'pm',   'Membantu mengangkat sel kulit mati dan meratakan tekstur.', true, 6),
  ('retinol',   'Retinol',            'bahan_aktif', 'pm',   'Mendukung regenerasi kulit dan kehalusan tekstur.', true, 7)
on conflict (code) do update
set
  name                 = excluded.name,
  category             = excluded.category,
  recommended_period   = excluded.recommended_period,
  description          = excluded.description,
  is_active_ingredient = excluded.is_active_ingredient,
  sort_order           = excluded.sort_order;

-- Validasi foreign key setelah tabel referensi `skin_types` terisi data seed.
alter table public.profiles
  validate constraint fk_profiles_skin_type;

alter table public.skin_analyses
  validate constraint fk_skin_analyses_skin_type;


-- ============================================================================
-- 6. STRATEGI MIGRASI AMAN (REFERENSI UNTUK DATABASE PRODUKSI BERDATA)
-- ============================================================================
-- File ini sudah aman dijalankan langsung pada database lama tanpa menghapus
-- tabel maupun data yang sudah ada. Sebelum menjalankan pada data produksi:
--   1. Lakukan backup melalui Supabase Dashboard > Database > Backups.
--   2. Cek apakah ada data lama yang tidak sesuai constraint (harus 0 baris):
--        select user_id, skin, products from public.profiles
--        where skin not in ('normal','kering','berminyak','kombinasi','sensitif')
--           or not (products <@ array['cleanser','toner','vitc','moist','sunscreen','exfo','retinol']::text[]);
--        select user_id, day, done from public.checklists
--        where not (done <@ array[
--          'am:cleanser','am:toner','am:vitc','am:moist','am:sunscreen',
--          'pm:cleanser','pm:toner','pm:retinol','pm:exfo','pm:moist'
--        ]::text[]);
--   3. Saat menambah produk baru di masa mendatang:
--        - Tambahkan baris baru ke `public.skincare_products`
--        - Perbarui constraint `chk_profiles_products_valid` dan `chk_checklists_done_valid`
--        - Sinkronkan `PRODUCTS` di `lib/rutin.ts`.
