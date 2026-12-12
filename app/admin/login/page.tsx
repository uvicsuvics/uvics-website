import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminLoginForm } from "@/components/forms/AdminLoginForm";
import { Reveal } from "@/components/ui/Reveal";
import { SmokeCanvas } from "@/components/ui/SmokeCanvas";
import { serverClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/admin";
import { AppError } from "@/lib/backend/errors";
export const metadata = {
  title: "Login Admin | UVICS",
  robots: { index: false, follow: false },
};
// Tekstur kertas: noise SVG abu-abu netral yang di-multiply ke warna di bawahnya.
const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 .6 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";
export default async function AdminLoginPage() {
  let authenticated = false;
  try {
    await requireAdmin(await serverClient());
    authenticated = true;
  } catch (error) {
    if (
      !(error instanceof AppError) ||
      !["UNAUTHENTICATED", "FORBIDDEN"].includes(error.code)
    )
      throw error;
  }
  if (authenticated) redirect("/admin/dashboard");
  return (
    <main className="relative grid min-h-dvh w-full grid-cols-1 gap-3 overflow-x-clip p-3 bg-muted lg:grid-cols-[1.08fr_1fr]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-40 mix-blend-multiply"
        style={{ backgroundImage: GRAIN }}
      />
      <div className="relative min-h-72 sm:min-h-96 lg:min-h-0">
        <div
          aria-hidden
          className="absolute inset-0 -rotate-1 rounded-3xl bg-primary-50 shadow-sm"
        />
        <div
          aria-hidden
          className="absolute inset-0 rotate-1 rounded-3xl bg-surface shadow-md"
        />
        <div className="relative h-full overflow-hidden rounded-3xl bg-surface shadow-xl">
          <SmokeCanvas className="absolute inset-0 size-full" />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-60 mix-blend-multiply"
            style={{ backgroundImage: GRAIN }}
          />
          <Link
            href="/"
            className="absolute top-5 left-5 inline-flex items-center gap-2 py-1.5 pr-4 pl-1.5 text-sm font-bold tracking-widest text-primary bg-surface/90 rounded-full shadow-sm backdrop-blur-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Image
              src="/logo/logo_uvics.webp"
              alt=""
              width={28}
              height={28}
              className="size-7 object-contain"
            />
            UVICS
          </Link>
          <Reveal
            delay={0.15}
            className="absolute right-5 bottom-5 left-5 hidden max-w-sm sm:block"
          >
            <div className="p-5 bg-surface/90 rounded-2xl shadow-sm backdrop-blur-sm">
              <p className="font-(family-name:--font-heading) text-2xl leading-tight text-primary-900">
                Satu pintu untuk merawat website UVICS.
              </p>
              <p className="mt-2 text-sm text-gray-600">
                Unklab Virtue In Computer Science, Universitas Klabat.
              </p>
            </div>
          </Reveal>
        </div>
      </div>
      <section className="relative flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-sm">
          <Reveal delay={0.29}>
            <h1 className="font-heading text-4xl font-semibold text-gray-900">
              Login Admin
            </h1>
          </Reveal>
          <Reveal delay={0.36}>
            <p className="mt-3 mb-9 text-base text-gray-600">
              Masuk untuk mengelola website dan data organisasi.
            </p>
          </Reveal>
          <AdminLoginForm />
          <Reveal delay={0.71}>
            <div className="mt-9 flex items-center gap-3">
              <span aria-hidden className="h-1 w-8 bg-secondary rounded-full" />
              <p className="text-sm text-gray-600">
                Akses diberikan oleh pengelola UVICS.
              </p>
            </div>
            <Link
              href="/"
              className="mt-4 inline-block text-sm font-semibold text-primary underline underline-offset-4 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Kembali ke website
            </Link>
          </Reveal>
        </div>
      </section>
    </main>
  );
}
