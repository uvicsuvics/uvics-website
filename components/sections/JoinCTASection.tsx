import React from "react";
import Image from "next/image";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { CURRENT_RECRUITMENT } from "@/data/mock/recruitment";
import type { RecruitmentInfo } from "@/data/mock/recruitment";

interface JoinCTASectionProps {
  recruitment?: RecruitmentInfo;
}

/**
 * Seksi 13: Join UVICS Final CTA.
 * Pita biru penuh di atas foto kegiatan: judul dan tombol sejajar, lalu tiga fakta singkat.
 * Saat pendaftaran ditutup, ajakan berganti ke media sosial UVICS (spesifikasi §4).
 * @param recruitment - Data rekrutmen aktif (opsional, default CURRENT_RECRUITMENT)
 */
export function JoinCTASection({
  recruitment = CURRENT_RECRUITMENT,
}: JoinCTASectionProps) {
  const isOpen = recruitment.status === "open";

  return (
    <section className="relative isolate overflow-hidden px-6 py-16 w-full text-white sm:px-10 lg:py-22">
      <Image
        src="/images/img/foto-8.webp"
        alt=""
        fill
        sizes="100vw"
        className="-z-20 object-cover"
      />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-primary/85" />

      <Reveal className="flex flex-col gap-12 w-full max-w-7xl mx-auto">
        <div className="flex flex-col items-start gap-6 md:flex-row md:items-end md:justify-between md:gap-12">
          <div className="flex flex-col gap-4 max-w-2xl">
            <h2 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
              {isOpen ? recruitment.headline : "Rekrutmen berikutnya segera dibuka"}
            </h2>
            <p className="text-base leading-relaxed text-primary-50 sm:text-lg">
              {isOpen
                ? recruitment.subheadline
                : "Ikuti media sosial UVICS untuk info rekrutmen berikutnya."}
            </p>
          </div>

          <div className="flex flex-col items-start gap-3 shrink-0 md:items-end">
            {isOpen ? (
              <>
                <Button variant="secondary" size="md" href={recruitment.registrationUrl} className="font-bold">
                  <span>Daftar Sekarang</span>
                  <ArrowRight aria-hidden="true" className="w-4 h-4 ml-2" />
                </Button>
                <p className="text-sm text-primary-50">{recruitment.deadlineText}</p>
              </>
            ) : (
              <Button variant="secondary" size="md" href="https://instagram.com/uvics" external className="font-bold">
                <span>Ikuti Instagram UVICS</span>
                <ArrowUpRight aria-hidden="true" className="w-4 h-4 ml-2" />
              </Button>
            )}
          </div>
        </div>

        <ul className="grid grid-cols-1 gap-6 pt-8 border-t border-white/30 sm:grid-cols-3 sm:gap-8">
          {recruitment.highlights.map((item) => (
            <li key={item.value} className="flex flex-col gap-1.5">
              <span className="text-2xl font-bold font-(family-name:--font-heading) text-secondary sm:text-3xl">{item.value}</span>
              <span className="text-sm leading-relaxed text-primary-50 sm:text-base">{item.label}</span>
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}
