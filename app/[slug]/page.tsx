import AgencyCatalogPage, { generateMetadata as generateAgencyMetadata } from "@/app/agency/[id]/page";

type SearchParams = {
  sent?: string;
  message?: string;
  page?: string;
  q?: string;
  intent?: string;
  type?: string;
  min?: string;
  max?: string;
  beds?: string;
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return generateAgencyMetadata({ params: Promise.resolve({ id: slug }) });
}

export default async function AgencySlugPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { slug } = await params;
  return <AgencyCatalogPage params={Promise.resolve({ id: slug })} searchParams={searchParams} />;
}
