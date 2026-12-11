"use client";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { z } from "zod";
import { loginAction } from "@/app/admin/actions";
import { loginSchema } from "@/lib/backend/validation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Reveal } from "@/components/ui/Reveal";
export function AdminLoginForm() {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
    setError,
  } = useForm<
    z.input<typeof loginSchema>,
    unknown,
    z.output<typeof loginSchema>
  >({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });
  const submit = handleSubmit((values) => {
    setMessage("");
    setShowPassword(false);
    startTransition(async () => {
      const result = await loginAction(values);
      if (result && !result.ok) {
        setMessage(result.error.message);
        for (const name of ["email", "password"] as const) {
          const error = result.error.field_errors?.[name];
          if (error?.length) setError(name, { message: error[0] });
        }
      }
    });
  });
  return (
    <form
      onSubmit={submit}
      className="space-y-5"
      noValidate
      aria-busy={pending}
    >
      <Reveal delay={0.43} className="space-y-2">
        <label htmlFor="admin-email" className="text-sm font-semibold">
          Email
        </label>
        <Input
          id="admin-email"
          type="email"
          autoComplete="username"
          {...register("email")}
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? "email-error" : undefined}
          disabled={pending}
        />
        {errors.email && (
          <p id="email-error" className="text-sm text-error">
            Masukkan alamat email yang valid.
          </p>
        )}
      </Reveal>
      <Reveal delay={0.5} className="space-y-2">
        <label htmlFor="admin-password" className="text-sm font-semibold">
          Password
        </label>
        <div className="relative">
          <Input
            id="admin-password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            {...register("password")}
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? "password-error" : undefined}
            disabled={pending}
            className="pr-12"
          />
          <button
            type="button"
            onClick={() => setShowPassword((shown) => !shown)}
            aria-label={
              showPassword ? "Sembunyikan password" : "Tampilkan password"
            }
            aria-controls="admin-password"
            disabled={pending}
            className="absolute top-1/2 right-1.5 grid size-9 -translate-y-1/2 place-items-center text-gray-500 rounded-md transition-colors hover:text-accent focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50"
          >
            {showPassword ? (
              <EyeOff aria-hidden className="size-[18px]" />
            ) : (
              <Eye aria-hidden className="size-[18px]" />
            )}
          </button>
        </div>
        {errors.password && (
          <p id="password-error" className="text-sm text-error">
            Password wajib diisi.
          </p>
        )}
      </Reveal>
      {message && (
        <p
          role="alert"
          className="rounded-lg bg-error/10 p-3 text-sm text-error"
        >
          {message}
        </p>
      )}
      <Reveal delay={0.57} className="pt-2">
        <Button
          type="submit"
          disabled={pending}
          className="group w-full gap-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary disabled:opacity-60"
        >
          {pending ? (
            <>
              <LoaderCircle aria-hidden className="size-[18px] animate-spin" />
              Memproses…
            </>
          ) : (
            <>
              Masuk
              <ArrowRight
                aria-hidden
                className="size-4 transition-transform duration-300 group-hover:translate-x-0.5 motion-reduce:transition-none"
              />
            </>
          )}
        </Button>
      </Reveal>
    </form>
  );
}
