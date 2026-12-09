import type { Metadata } from "next";
import { ScorerApp } from "@/components/scorer/scorer-app";

export const metadata: Metadata = {
  title: "Scorer",
  robots: { index: false, follow: false },
  alternates: { canonical: "/score" },
};

export default function ScorePage() {
  return <ScorerApp />;
}
