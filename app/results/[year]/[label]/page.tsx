import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { Button } from "@/components/ui/button";
import { getFetchUrl } from "@/lib/utils";
import { MoveLeftIcon, ScaleIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

const CACHE_INTERVAL = parseInt(process.env.CACHE_INTERVAL_SECONDS ?? "3600");

type Params = {
  params: Promise<{
    year: string;
    label: string;
  }>;
};

async function getResults(year: string, label: string) {
  const url = getFetchUrl(`results/${year}/${label}`);
  const res = await fetch(url.toString(), {
    next: { revalidate: CACHE_INTERVAL }
  });

  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch results");

  return res.json();
}

export default async function ResultsPage({ params }: Params) {
  const { year, label } = await params;
  const data = await getResults(year, label);
  const title = `${year} ${label[0].toUpperCase()}${label.slice(1)} Monthly Series Standings`

  if (!data?.results) {
    notFound();
  }

  return (
    <div className="prose max-w-4xl mx-auto p-6">
      <div className="flex justify-between items-center pb-6">
        <Button variant="outline" size="sm" asChild>
          <Link href="/">
            <MoveLeftIcon />
            Back to Home
          </Link>
        </Button>
        <Button variant="outline" size="sm" asChild>
          <Link href="/rules">
            Rules <ScaleIcon />
          </Link>
        </Button>
      </div>

      <h1 className="font-semibold">{title}</h1>
      <MarkdownRenderer contents={data.results} />
    </div>
  );
}