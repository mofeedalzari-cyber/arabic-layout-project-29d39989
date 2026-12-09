import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/app/networks")({
  head: () => ({ meta: [{ title: "شبكات كرتي — الإدارة" }, { name: "description", content: "إدارة الشبكات المرتبطة بحساب كرتي." }, { property: "og:title", content: "شبكات كرتي — الإدارة" }, { property: "og:description", content: "عرض الشبكات وإدارة الحسابات المخولة." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <Outlet />,
});
