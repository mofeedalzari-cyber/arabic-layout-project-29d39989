import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";
import { PageHeader } from "@/components/app-shell";
import { CommissionsPanel } from "@/components/commissions-panel";

export const Route = createFileRoute("/app/commissions")({
  head: () => ({
    meta: [
      { title: "عمولات التطبيق — كرتي" },
      { name: "description", content: "نسبة عمولة التطبيق ومستحقات شبكتك وتقارير العمولات والتسديدات." },
      { property: "og:title", content: "عمولات التطبيق — كرتي" },
      { property: "og:description", content: "نسبة عمولة التطبيق ومستحقات شبكتك وتقارير العمولات والتسديدات." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: CommissionsPage,
});

function CommissionsPage() {
  const { role, loading } = useAuth();
  if (loading) return null;
  if (role !== "admin") return <Navigate to="/app" />;
  return (
    <div>
      <PageHeader title="عمولات التطبيق" />
      <CommissionsPanel mode="owner" />
    </div>
  );
}
