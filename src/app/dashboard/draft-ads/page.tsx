import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parsePhoto, type Draft } from "@/lib/services/ads/photo";
import { Studio } from "./studio";
import { DraftCard } from "./draft-card";

export default async function DraftAds({
  searchParams,
}: {
  searchParams: Promise<{
    photo?: string;
    id?: string;
    edit?: string;
    copy?: string;
  }>;
}) {
  const { id: userId } = await requireSession();
  const q = await searchParams;
  const business = await prisma.businessProfile.findUnique({
    where: { userId },
  });
  if (!business)
    return (
      <Link className="btn-primary" href="/onboarding">
        Complete your business profile
      </Link>
    );
  const rows = await prisma.adCreative.findMany({
    where: { userId, status: "photo_draft", ...(q.id ? { id: q.id } : {}) },
    orderBy: { createdAt: "desc" },
    select: { id: true, generationMetaJson: true, complianceStatus: true },
  });
  const drafts = rows.flatMap((row) => {
    const value = parsePhoto(row.generationMetaJson);
    return value?.businessId === business.id
      ? [{ ...value, id: row.id, status: row.complianceStatus }]
      : [];
  });
  const ids = drafts.map((d) => d.mediaId);
  const photo = q.id ? drafts[0]?.photo : q.photo;
  if (photo) ids.push(photo);
  const assets = await prisma.mediaAsset.findMany({
    where: {
      userId,
      id: { in: ids },
      mediaType: "image",
      processingStatus: "ready",
      OR: [{ businessId: null }, { businessId: business.id }],
    },
    select: { id: true, url: true, storageKey: true },
  });
  const urls = new Map(
    assets.filter((a) => a.storageKey).map((a) => [a.id, a.url]),
  );
  const items: Draft[] = drafts.map((d) => ({
    ...d,
    url: urls.get(d.mediaId) || "",
  }));
  const missing = (
    <div className="card p-6">
      This version or photo is unavailable.{" "}
      <Link className="underline" href="/dashboard/draft-ads">
        View current drafts
      </Link>{" "}
      ·{" "}
      <Link className="underline" href="/dashboard/media">
        Choose a photo
      </Link>
    </div>
  );
  if (q.id || q.photo) {
    if (!photo || !urls.get(photo)) return missing;
    const accent = business.brandColors?.match(/#[a-f0-9]{6}\b/i)?.[0] || null;
    const services = (business.services || "")
      .split(/[,;\n]/)
      .map((s) => s.replace(/[\[\]"]/g, "").trim())
      .filter((s) => s && s.length < 50)
      .slice(0, 4);
    return (
      <Studio
        key={JSON.stringify(q)}
        draft={q.id ? items[0] : undefined}
        mode={q.copy ? "copy" : q.edit ? "edit" : "review"}
        photo={photo}
        source={urls.get(photo)!}
        name={business.businessName}
        accent={accent}
        services={services}
      />
    );
  }
  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Draft Ads</h1>
          <p className="mt-2 text-slate-600">
            Preview and reuse your ads across campaigns. Nothing here is
            published.
          </p>
        </div>
        <Link className="btn-primary" href="/dashboard/media">
          Create from a photo
        </Link>
      </header>
      {!items.length && (
        <div className="card p-10 text-center">
          <h2 className="text-xl font-semibold">Create your first photo ad</h2>
          <p className="my-4">
            Choose an imported photo and tell us what to promote. You’ll see the
            ad before saving.
          </p>
          <Link className="btn-secondary" href="/dashboard/media">
            Choose a photo
          </Link>
        </div>
      )}
      <div className="grid items-start gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((d) => <DraftCard key={d.id} draft={d} businessName={business.businessName} />)}
      </div>
    </section>
  );
}
