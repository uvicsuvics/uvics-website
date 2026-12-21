"use server";
import { mutate } from "@/lib/admin/server";
import { requireAdmin } from "@/lib/auth/admin";
import {
  convertRegistrationToMember,
  reviewRegistration,
} from "@/lib/backend/registration-review";

const PATH = "/admin/registrations";

// Fungsi backend #29 tidak memeriksa admin sendiri, jadi requireAdmin dipanggil di sini.
export async function reviewRegistrationAction(input: unknown) {
  return mutate(PATH, async (client) => {
    await requireAdmin(client);
    await reviewRegistration(client, input);
    return null;
  });
}

export async function convertRegistrationAction(input: unknown) {
  return mutate(PATH, async (client) => {
    await requireAdmin(client);
    await convertRegistrationToMember(client, input);
    return null;
  });
}
