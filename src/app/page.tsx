import type { Metadata } from "next";
import GradeApp from "@/components/grade-app";
import { getShareSummary } from "@/lib/share-summary";
import { formatShareSummary } from "@/lib/summary";

type PageProps = {
  searchParams: Promise<{ share?: string; data?: string }>;
};

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const params = await searchParams;
  const isSharedLink = Boolean(params.share || params.data);
  const summary = await getShareSummary(params);

  if (summary) {
    const { title, description } = formatShareSummary(summary);
    const query = new URLSearchParams({
      students: String(summary.students),
      avg: summary.average.toFixed(2),
      pass: summary.passRate.toFixed(0),
      scale: String(summary.scale),
    });
    const image = `/api/og?${query.toString()}`;

    return {
      title,
      description,
      robots: { index: false, follow: false },
      openGraph: {
        title,
        description,
        type: "website",
        siteName: "Grade Stats",
        images: [
          {
            url: image,
            width: 1200,
            height: 630,
            alt: `${title} - ${description}`,
          },
        ],
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: [image],
      },
    };
  }

  const title = "Grade Stats";
  const description = "Parse, analyze and share UPV grades - all in your browser.";

  return {
    title,
    description,
    ...(isSharedLink ? { robots: { index: false, follow: false } } : {}),
    openGraph: {
      title,
      description,
      type: "website",
      siteName: "Grade Stats",
      images: [
        {
          url: "/api/og",
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/api/og"],
    },
  };
}

export default function Page() {
  return <GradeApp />;
}
