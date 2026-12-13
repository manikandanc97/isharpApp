"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { StudentOverviewTab } from "./student-overview-tab";
import { StudentTabPanelSkeleton } from "./student-skeleton";
import type { LanguageMode, StudentPortalData, TabId } from "./student-types";

const StudentDppTab = dynamic(
  () => import("./student-dpp-tab").then((m) => m.StudentDppTab),
  { ssr: false, loading: () => <StudentTabPanelSkeleton /> },
);

const StudentMocksTab = dynamic(
  () => import("./student-mocks-tab").then((m) => m.StudentMocksTab),
  { ssr: false, loading: () => <StudentTabPanelSkeleton /> },
);

const StudentAnalyticsTab = dynamic(
  () => import("./student-analytics-tab").then((m) => m.StudentAnalyticsTab),
  { ssr: false, loading: () => <StudentTabPanelSkeleton /> },
);

const MockInstructionsDialog = dynamic(
  () =>
    import("./student-mock-instructions-dialog").then(
      (m) => m.MockInstructionsDialog,
    ),
  { ssr: false },
);

interface StudentPortalContentProps {
  data: StudentPortalData;
  activeTab: TabId;
  language: LanguageMode;
  onTabChange: (tab: TabId) => void;
}

export function StudentPortalContent({
  data,
  activeTab,
  language,
  onTabChange,
}: StudentPortalContentProps) {
  const [selectedMock, setSelectedMock] = useState<StudentPortalData["mockTests"][number] | null>(null);
  const [mockDialogOpen, setMockDialogOpen] = useState(false);

  const handleOpenMockDetails = (mock: StudentPortalData["mockTests"][number]) => {
    setSelectedMock(mock);
    setMockDialogOpen(true);
  };

  return (
    <div className="w-full transition-opacity duration-200">
      {activeTab === "overview" && (
        <StudentOverviewTab
          data={data}
          onTabChange={onTabChange}
          onOpenMockDetails={handleOpenMockDetails}
        />
      )}

      {activeTab === "dpp" && (
        <StudentDppTab
          data={data}
          globalLanguage={language}
        />
      )}

      {activeTab === "mocks" && (
        <StudentMocksTab
          data={data}
          onTabChange={onTabChange}
          onOpenMockDetails={handleOpenMockDetails}
        />
      )}

      {activeTab === "analytics" && (
        <StudentAnalyticsTab data={data} onTabChange={onTabChange} />
      )}

      {/* Global Mock Test Instructions Dialog */}
      {mockDialogOpen && (
        <MockInstructionsDialog
          mock={selectedMock}
          open={mockDialogOpen}
          onOpenChange={setMockDialogOpen}
        />
      )}
    </div>
  );
}
