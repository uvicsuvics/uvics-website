"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  createNewsAction,
  updateNewsAction,
} from "@/app/admin/(protected)/news/actions";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import {
  callAction,
  cmsErrorMap,
  cmsFailureView,
  slugify,
  type FailureError,
} from "@/lib/admin/cms";
import {
  newsFormSchema,
  newsToForm,
  toNewsPayload,
  type AdminPost,
  type NewsFormValues,
} from "@/lib/admin/news";
import { CmsFormShell, CmsSection } from "./CmsFormShell";
import { dismissNotice } from "./CmsNotice";
import { FormField } from "./FormField";

const FIELDS = [
  "title",
  "slug",
  "excerpt",
  "content",
  "category",
  "author",
] as const;

interface NewsFormProps {
  /** Berita yang diedit; tanpa nilai berarti berita baru. */
  post?: AdminPost;
  statusSlot?: ReactNode;
}

/** Form create/edit berita. Thumbnail belum bisa diubah di sini sampai jalur media CMS ada (D44). */
export function NewsForm({ post, statusSlot }: NewsFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [banner, setBanner] = useState("");
  const defaults = newsToForm(post);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    getFieldState,
    reset,
    control,
    formState: { errors, isDirty },
  } = useForm<NewsFormValues>({
    resolver: zodResolver(newsFormSchema, { error: cmsErrorMap }, { raw: true }),
    defaultValues: defaults,
  });
  const excerpt = useWatch({ control, name: "excerpt" });

  const fail = (error: FailureError) => {
    dismissNotice();
    const view = cmsFailureView(error, FIELDS);
    if (view.kind === "banner") return setBanner(view.message);
    setBanner(
      `Berita belum disimpan. Periksa ${view.fields.length} isian yang ditandai.`,
    );
    view.fields.forEach(([name, message], index) =>
      setError(name, { message }, { shouldFocus: index === 0 }),
    );
  };

  const submit = handleSubmit((values) => {
    setBanner("");
    startTransition(async () => {
      const payload = toNewsPayload(values);
      if (post) {
        const result = await callAction(() => updateNewsAction(post.id, payload));
        if (!result.ok) return fail(result.error);
        reset(newsToForm(payload));
        router.replace(`/admin/news/${post.id}?notice=saved`, { scroll: false });
        return;
      }
      const result = await callAction(() => createNewsAction(payload));
      if (result.ok) router.replace(`/admin/news/${result.data.id}?notice=created`);
      else fail(result.error);
    });
  });

  const title = register("title", {
    onChange: (event) => {
      // Saran slug hanya untuk berita baru dan selama slug belum diubah manual.
      if (!post && !getFieldState("slug").isDirty)
        setValue("slug", slugify(event.target.value));
    },
  });

  return (
    <form onSubmit={submit} noValidate aria-busy={pending}>
      <CmsFormShell
        noun="berita"
        status={post?.status}
        pending={pending}
        banner={banner}
        cancelHref="/admin/news"
        statusSlot={statusSlot}
        statusLocked={isDirty}
      >
        <CmsSection
          title="Konten"
          description="Judul, alamat, ringkasan, dan isi berita di website."
        >
          <FormField id="news-title" label="Judul" required error={errors.title?.message}>
            {(control) => <Input {...control} {...title} defaultValue={defaults.title} />}
          </FormField>
          <FormField
            id="news-slug"
            label="Slug"
            required
            error={errors.slug?.message}
            hint="Menjadi alamat /news/slug. Huruf kecil, angka, dan tanda hubung."
          >
            {(control) => (
              <Input {...control} {...register("slug")} defaultValue={defaults.slug} />
            )}
          </FormField>
          <FormField
            id="news-excerpt"
            label="Ringkasan"
            error={errors.excerpt?.message}
            aside={`${excerpt.length}/500`}
            hint="Tampil di kartu daftar berita dan pratinjau tautan."
          >
            {(control) => (
              <Textarea
                {...control}
                rows={3}
                {...register("excerpt")}
                defaultValue={defaults.excerpt}
              />
            )}
          </FormField>
          <FormField
            id="news-content"
            label="Isi berita"
            error={errors.content?.message}
            hint="Teks polos. Baris kosong memisahkan paragraf."
          >
            {(control) => (
              <Textarea
                {...control}
                rows={12}
                {...register("content")}
                defaultValue={defaults.content}
              />
            )}
          </FormField>
        </CmsSection>
        <CmsSection
          title="Kategori dan penulis"
          description="Opsional. Membantu pembaca mengenali jenis dan sumber berita."
        >
          <div className="grid gap-5 md:grid-cols-2">
            <FormField
              id="news-category"
              label="Kategori"
              error={errors.category?.message}
              hint="Misalnya Pengumuman, Kegiatan, atau Kompetisi."
            >
              {(control) => (
                <Input
                  {...control}
                  {...register("category")}
                  defaultValue={defaults.category}
                />
              )}
            </FormField>
            <FormField
              id="news-author"
              label="Penulis"
              error={errors.author?.message}
              hint="Nama orang atau unit, misalnya Humas UVICS."
            >
              {(control) => (
                <Input {...control} {...register("author")} defaultValue={defaults.author} />
              )}
            </FormField>
          </div>
        </CmsSection>
      </CmsFormShell>
    </form>
  );
}
