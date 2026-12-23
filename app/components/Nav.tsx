"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { SKINS, type Skin } from "@/lib/rutin";

function CalendarIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="15.5" rx="3.5" />
      <path d="M8 3v4M16 3v4M3.5 10h17" />
      <path d="M9 15l2 2 4-4" />
    </svg>
  );
}

function SparkleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9L12 3.5z" />
      <path d="M18.5 16.5l.7 2 .8.3-.8.3-.7 2-.7-2-.8-.3.8-.3.7-2z" />
    </svg>
  );
}

function UserIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8.5" r="3.6" />
      <path d="M5 19.5c1.6-3.4 4.1-5 7-5s5.4 1.6 7 5" />
    </svg>
  );
}

function SlidersIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5M21 12H9" />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg className="chevron-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function ScanIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
      <path d="M12 8l1 2.8 2.8 1-2.8 1L12 15.6l-1-2.8-2.8-1 2.8-1L12 8z" />
    </svg>
  );
}

const APP_ROUTES = ["/jadwal", "/analisis", "/kuis", "/profil"];

export default function Nav() {
  const path = usePathname();
  const router = useRouter();
  const isAppRoute = APP_ROUTES.includes(path);

  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [skin, setSkin] = useState<Skin | "">("");
  const [loggingOut, setLoggingOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [path]);

  useEffect(() => {
    if (!isAppRoute) return;
    let active = true;

    async function loadUser() {
      const db = supabase();
      const {
        data: { user },
      } = await db.auth.getUser();
      if (!active || !user) return;
      setEmail(user.email ?? "");

      const { data } = await db
        .from("profiles")
        .select("skin")
        .eq("user_id", user.id)
        .maybeSingle();
      if (!active) return;
      if (data?.skin && data.skin in SKINS) {
        setSkin(data.skin as Skin);
      } else {
        setSkin("");
      }
    }

    loadUser();
    return () => {
      active = false;
    };
  }, [isAppRoute, path]);

  useEffect(() => {
    if (!open) return;

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }

    function onPointerDown(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [open]);

  if (!isAppRoute) return null;

  const displayName = email ? email.split("@")[0] : "Akun saya";
  const initial = (displayName[0] ?? "S").toUpperCase();
  const skinLabel = skin ? `Kulit ${SKINS[skin]}` : "Belum diatur";

  async function handleLogout() {
    setLoggingOut(true);
    await supabase().auth.signOut();
    setOpen(false);
    router.push("/login");
  }

  return (
    <div className="nav-cluster">
      <nav className="site-nav" aria-label="Menu utama">
        <Link
          href="/jadwal"
          className="nav-link"
          aria-current={path === "/jadwal" ? "page" : undefined}
        >
          <CalendarIcon className="nav-icon" />
          <span>Jadwal</span>
        </Link>
        <Link
          href="/analisis"
          className="nav-link"
          aria-current={path === "/analisis" ? "page" : undefined}
        >
          <ScanIcon className="nav-icon" />
          <span>Analisis</span>
        </Link>
        <Link
          href="/kuis"
          className="nav-link"
          aria-current={path === "/kuis" ? "page" : undefined}
        >
          <SparkleIcon className="nav-icon" />
          <span>Profil kulit</span>
        </Link>
        <Link
          href="/profil"
          className="nav-link mobile-only"
          aria-current={path === "/profil" ? "page" : undefined}
        >
          <UserIcon className="nav-icon" />
          <span>Profil</span>
        </Link>
      </nav>

      <div className="profile-menu-wrap" ref={menuRef}>
        <button
          type="button"
          className="profile-trigger"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label="Buka menu profil"
        >
          <span className="avatar-circle" aria-hidden="true">
            {initial}
          </span>
          <span className="profile-trigger-meta">
            <span className="profile-trigger-name">{displayName}</span>
            <span className="profile-trigger-sub">{skinLabel}</span>
          </span>
          <ChevronDownIcon />
        </button>

        {open && (
          <div className="profile-dropdown" role="menu" aria-label="Menu akun">
            <div className="dropdown-head">
              <span className="avatar-circle" aria-hidden="true">
                {initial}
              </span>
              <div className="dropdown-head-info">
                <span className="dropdown-email" title={email || "Akun SkinSync"}>
                  {email || "Akun SkinSync"}
                </span>
                <span className="dropdown-skin">
                  <span className="dropdown-skin-dot" aria-hidden="true" />
                  {skinLabel}
                </span>
              </div>
            </div>

            <div className="dropdown-group">
              <Link
                href="/profil"
                role="menuitem"
                className="dropdown-item"
                aria-current={path === "/profil" ? "page" : undefined}
              >
                <UserIcon />
                <span>Profil saya</span>
              </Link>
              <Link
                href="/jadwal"
                role="menuitem"
                className="dropdown-item"
                aria-current={path === "/jadwal" ? "page" : undefined}
              >
                <CalendarIcon />
                <span>Jadwal hari ini</span>
              </Link>
              <Link
                href="/analisis"
                role="menuitem"
                className="dropdown-item"
                aria-current={path === "/analisis" ? "page" : undefined}
              >
                <ScanIcon />
                <span>Analisis kulit AI</span>
              </Link>
              <Link
                href="/kuis"
                role="menuitem"
                className="dropdown-item"
                aria-current={path === "/kuis" ? "page" : undefined}
              >
                <SlidersIcon />
                <span>Ubah profil kulit</span>
              </Link>
            </div>

            <div className="dropdown-divider" />

            <button
              type="button"
              role="menuitem"
              className="dropdown-item danger"
              onClick={handleLogout}
              disabled={loggingOut}
            >
              <LogoutIcon />
              <span>{loggingOut ? "Keluar..." : "Keluar dari akun"}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
