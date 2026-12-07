import type { Metadata } from "next";
import { FeatureGrid } from "@/components/marketing/feature-grid";
import { Hero } from "@/components/marketing/hero";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";
import { buildCanonicalMetadata } from "@/lib/seo";

export const metadata: Metadata = buildCanonicalMetadata("/");

export default function Home() {
	return (
		<div className="flex min-h-screen flex-col">
			<SiteHeader />
			<main className="flex-1">
				<Hero />
				<FeatureGrid />
			</main>
			<SiteFooter />
		</div>
	);
}
