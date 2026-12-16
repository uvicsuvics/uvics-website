"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { convertRegistrationAction } from "@/app/admin/(protected)/registrations/actions";
import { CmsBanner } from "@/components/admin/cms/CmsBanner";
import { dismissNotice } from "@/components/admin/cms/CmsNotice";
import { ConfirmDialog } from "@/components/admin/cms/ConfirmDialog";
import { FormField } from "@/components/admin/cms/FormField";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { callAction } from "@/lib/admin/cms";
import {
  conversionFailure,
  conversionFormSchema,
  conversionSummary,
  departmentName,
  needsDepartment,
  periodRange,
  type ConversionFormValues,
} from "@/lib/admin/registrations";
import type { DepartmentOption, PlacementOptions } from "@/lib/backend/registration-review";

interface ConversionFormProps {
  registration: { id: string; full_name: string; preferred_department_id: string | null };
  placement: PlacementOptions;
  departments: DepartmentOption[];
}

/** Penempatan anggota baru: pilihan dan rentang tanggal dibatasi sebelum RPC konversi dipanggil. */
export function ConversionForm({ registration, placement, departments }: ConversionFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [banner, setBanner] = useState("");
  const [confirming, setConfirming] = useState<ConversionFormValues | null>(null);
  const activePeriod = placement.periods.find(({ status }) => status === "ACTIVE")?.id ?? "";
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors },
  } = useForm<ConversionFormValues>({
    resolver: zodResolver(conversionFormSchema(placement)),
    // Departemen sengaja kosong: pilihan pendaftar hanya petunjuk, agar pengurus inti tidak ikut terpasang (D24).
    defaultValues: {
      organization_period_id: activePeriod,
      position_id: "",
      department_id: "",
      start_date: "",
    },
  });
  const [periodId, positionId] = useWatch({
    control,
    name: ["organization_period_id", "position_id"],
  });
  const period = placement.periods.find(({ id }) => id === periodId);
  const position = placement.positions.find(({ id }) => id === positionId);
  const departmentRequired = !!position && needsDepartment(position.level);

  const convert = (values: ConversionFormValues) =>
    startTransition(async () => {
      const result = await callAction(() =>
        convertRegistrationAction({
          ...values,
          registration_id: registration.id,
          department_id: values.department_id || null,
        }),
      );
      setConfirming(null);
      if (result.ok)
        return router.replace(`/admin/registrations/${registration.id}?notice=converted`, {
          scroll: false,
        });
      dismissNotice();
      const { field, message } = conversionFailure(result.error);
      if (field) setError(field, { message }, { shouldFocus: true });
      else setBanner(message);
    });

  return (
    <form
      onSubmit={handleSubmit((values) => {
        setBanner("");
        setConfirming(values);
      })}
      noValidate
      aria-busy={pending}
      className="flex flex-col gap-5"
    >
      {banner ? <CmsBanner tone="error">{banner}</CmsBanner> : null}
      <FormField
        id="convert-period"
        label="Periode"
        required
        error={errors.organization_period_id?.message}
      >
        {(attributes) => (
          <Select
            {...attributes}
            {...register("organization_period_id", { deps: "start_date" })}
            defaultValue={activePeriod}
          >
            <option value="">Pilih periode</option>
            {placement.periods.map(({ id, name, status }) => (
              <option key={id} value={id}>
                {status === "UPCOMING" ? `${name} (akan datang)` : name}
              </option>
            ))}
          </Select>
        )}
      </FormField>
      <FormField id="convert-position" label="Posisi" required error={errors.position_id?.message}>
        {(attributes) => (
          <Select {...attributes} {...register("position_id", { deps: "department_id" })}>
            <option value="">Pilih posisi</option>
            {placement.positions.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        )}
      </FormField>
      <FormField
        id="convert-department"
        label="Departemen"
        required={departmentRequired}
        error={errors.department_id?.message}
        hint={`Pilihan pendaftar: ${departmentName(departments, registration.preferred_department_id)}. Pengurus inti dan advisor boleh tanpa departemen.`}
      >
        {(attributes) => (
          <Select {...attributes} {...register("department_id")}>
            <option value="">{departmentRequired ? "Pilih departemen" : "Tanpa departemen"}</option>
            {departments
              .filter(({ active }) => active)
              .map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
          </Select>
        )}
      </FormField>
      <FormField
        id="convert-start"
        label="Tanggal mulai"
        required
        error={errors.start_date?.message}
        hint={period ? `Dari ${periodRange(period)}.` : undefined}
      >
        {(attributes) => (
          <Input
            {...attributes}
            type="date"
            min={period?.start_date}
            max={period?.end_date}
            {...register("start_date")}
          />
        )}
      </FormField>
      <Button type="submit" size="sm" className="min-h-11" disabled={pending} aria-busy={pending}>
        Jadikan anggota
      </Button>
      <ConfirmDialog
        open={confirming !== null}
        title={`Jadikan ${registration.full_name} anggota?`}
        description={
          confirming
            ? conversionSummary(registration.full_name, confirming, placement, departments)
            : ""
        }
        confirmLabel="Jadikan anggota"
        tone="primary"
        pending={pending}
        onConfirm={() => confirming && convert(confirming)}
        onCancel={() => setConfirming(null)}
      />
    </form>
  );
}
