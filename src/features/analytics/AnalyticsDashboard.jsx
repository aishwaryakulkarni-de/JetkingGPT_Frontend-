import { useState } from "react";
import CollectionDashboard from "./dashboards/CollectionDashboard";
import StudentDashboard from "./dashboards/StudentDashboard";
import CourseRevenueDashboard from "./dashboards/CourseRevenueDashboard";
import MarketingDashboard from "./dashboards/MarketingDashboard";
import BEPDashboard from "./dashboards/BEPDashboard";
import ComparisonDashboard from "./dashboards/ComparisonDashboard";
import AnalyticsVoiceBot from "./assistant/AnalyticsVoiceBot";
import { AnalyticsFilterProvider } from "./context/AnalyticsFilterContext";
import DataFreshness from "./components/DataFreshness";

const ANALYTICS_TABS = [
  { id: "student",        label: "Student",       icon: "🎓" },
  { id: "course-revenue", label: "Course Revenue", icon: "💰" },
  { id: "collection",     label: "Collection",     icon: "🗂️" },
  { id: "marketing",      label: "Marketing",      icon: "📣" },
  { id: "bep",            label: "BEP",            icon: "📊" },
  { id: "comparison",     label: "Comparison",     icon: "⚖️" },
];

function ComingSoon({ tab }) {
  return (
    <div className="h-full flex items-center justify-center">
      <div className="text-center text-gray-400">
        <p className="text-4xl mb-4">{tab.icon}</p>
        <p className="text-lg font-semibold text-gray-500">{tab.label}</p>
        <p className="text-sm mt-1">Coming soon</p>
      </div>
    </div>
  );
}

export default function AnalyticsDashboard() {
  const [activeSection, setActiveSection] = useState("student");
  const activeTab = ANALYTICS_TABS.find((t) => t.id === activeSection);

  return (
    <AnalyticsFilterProvider>
    <div className="h-full flex flex-col bg-gray-50 relative">
      {/* Sub-navigation bar */}
      <div className="flex-shrink-0 bg-white border-b border-gray-200 px-4 py-3">
        <div className="flex items-center gap-2 flex-wrap">
          {ANALYTICS_TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveSection(tab.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-150 ${
                activeSection === tab.id
                  ? "bg-blue-600 text-white shadow-lg shadow-blue-500/30"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-gray-900"
              }`}
            >
              <span className="text-base leading-none">{tab.icon}</span>
              {tab.label}
            </button>
          ))}
          <DataFreshness />
        </div>
      </div>

      {/* Content area — keep every dashboard mounted so shared filters apply to all */}
      <div className="flex-1 overflow-hidden relative">
        <div className={activeSection === "student" ? "h-full" : "hidden h-full"}>
          <StudentDashboard active={activeSection === "student"} />
        </div>
        <div className={activeSection === "collection" ? "h-full" : "hidden h-full"}>
          <CollectionDashboard active={activeSection === "collection"} />
        </div>
        <div className={activeSection === "course-revenue" ? "h-full" : "hidden h-full"}>
          <CourseRevenueDashboard active={activeSection === "course-revenue"} />
        </div>
        <div className={activeSection === "marketing" ? "h-full" : "hidden h-full"}>
          <MarketingDashboard active={activeSection === "marketing"} />
        </div>
        <div className={activeSection === "bep" ? "h-full" : "hidden h-full"}>
          <BEPDashboard active={activeSection === "bep"} />
        </div>
        <div className={activeSection === "comparison" ? "h-full" : "hidden h-full"}>
          <ComparisonDashboard active={activeSection === "comparison"} />
        </div>
        {!ANALYTICS_TABS.some((t) => t.id === activeSection) && (
          <ComingSoon tab={activeTab} />
        )}
      </div>

      {/* Voice chatbot — floats over all dashboard pages */}
      <AnalyticsVoiceBot activeDashboard={activeSection} />
    </div>
    </AnalyticsFilterProvider>
  );
}
