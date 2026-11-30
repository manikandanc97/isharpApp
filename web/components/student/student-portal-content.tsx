"use client";

import { useState } from "react";
import { StudentAnalyticsTab } from "./student-analytics-tab";
import { StudentDppTab } from "./student-dpp-tab";
import { MockInstructionsDialog } from "./student-mock-instructions-dialog";
import { StudentMocksTab } from "./student-mocks-tab";
import { StudentOverviewTab } from "./student-overview-tab";
import type { LanguageMode, StudentPortalData, TabId } from "./student-types";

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
        <StudentMocksTab data={data} onTabChange={onTabChange} />
      )}

      {activeTab === "analytics" && (
        <StudentAnalyticsTab data={data} onTabChange={onTabChange} />
      )}

      {/* Global Mock Test Instructions Dialog */}
      <MockInstructionsDialog
        mock={selectedMock}
        open={mockDialogOpen}
        onOpenChange={setMockDialogOpen}
      />
    </div>
  );
}
