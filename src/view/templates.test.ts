import { describe, it, expect } from "vitest";
import { renderDrivers } from "./templates";

describe("View Templates", () => {
  describe("renderDrivers", () => {
    it("renders empty list as empty string", () => {
      expect(renderDrivers([])).toBe("");
    });

    it("renders driver items correctly", () => {
      const drivers = [
        { label: "Headline", detail: "War news", impact: "+15", tone: "bull" as const },
        { label: "Diplomacy", detail: "Peace talks", impact: "-5", tone: "bear" as const }
      ];

      const html = renderDrivers(drivers);
      
      expect(html).toContain("Headline");
      expect(html).toContain("War news");
      expect(html).toContain('data-tone="bull"');
      expect(html).toContain("+15");
      
      expect(html).toContain("Diplomacy");
      expect(html).toContain("Peace talks");
      expect(html).toContain('data-tone="bear"');
      expect(html).toContain("-5");
      
      expect(html).toContain('class="driver-item"');
      expect(html).toContain('class="driver-item__impact"');
    });
  });
});
