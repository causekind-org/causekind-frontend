import { redirect } from "next/navigation";

type Props = { searchParams?: Promise<{ status?: string }> };

/** Old address of the donation documents queue (admin bells link here); it is now a tab of the admin console. */
export default async function DonationDocumentsRedirect({ searchParams }: Props) {
  const status = (await searchParams)?.status;
  redirect(`/admin/dashboard?tab=donation-documents${status ? `&status=${encodeURIComponent(status)}` : ""}`);
}
