import type { Metadata } from "next";
import AuthForm from "../components/AuthForm";

export const metadata: Metadata = {
  title: "Masuk",
  description: "Masuk ke akun SkinSync untuk mengakses jadwal skincare harianmu.",
};

export default function Page() {
  return <AuthForm mode="login" />;
}
