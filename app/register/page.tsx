import type { Metadata } from "next";
import AuthForm from "../components/AuthForm";

export const metadata: Metadata = {
  title: "Daftar",
  description: "Buat akun SkinSync dan susun rutinitas skincare sesuai jenis kulitmu.",
};

export default function Page() {
  return <AuthForm mode="register" />;
}
