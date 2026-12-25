import { ResearchSubNav } from "@/app/admin/research/_components/ResearchSubNav";

export default function DeanResearchLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-4">
      <ResearchSubNav portalBase="/dean" hideSync />
      {children}
    </div>
  );
}
