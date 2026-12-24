import { Hero } from "@/components/sections/HeroSection";
import { AboutSection as About } from "@/components/sections/about/AboutSection";
import { GlanceSection } from "@/components/sections/GlanceSection";
import { DepartmentsSection } from "@/components/sections/DepartmentsSection";
import { ProgramsSection } from "@/components/sections/ProgramsSection";
import { CompetitionsSection } from "@/components/sections/CompetitionsSection";
import { EventsSection } from "@/components/sections/EventsSection";
import { ProjectsSection } from "@/components/sections/ProjectsSection";
import { AchievementsSection } from "@/components/sections/AchievementsSection";
import { NewsSection } from "@/components/sections/NewsSection";
import { OrganizationPreviewSection } from "@/components/sections/OrganizationPreviewSection";
import { PartnersSection } from "@/components/sections/PartnersSection";
import { JoinCTASection } from "@/components/sections/JoinCTASection";
import { getAllAchievements } from "@/lib/services/achievementService";
import { getCompetitions } from "@/lib/services/competitionService";
import { getDepartments } from "@/lib/services/departmentService";
import { getActivePeriod, getCoreTeam } from "@/lib/services/organizationService";
import { getPrograms } from "@/lib/services/programService";
import { getAllProjects } from "@/lib/services/projectService";
import { orEmpty } from "@/lib/services/query";

export default async function Home() {
  const [competitions, projects, achievements, departments, programs, activePeriod] = await Promise.all([
    orEmpty("competitions", getCompetitions({ page_size: 3 }).then(({ items }) => items)),
    orEmpty("projects", getAllProjects()),
    orEmpty("achievements", getAllAchievements()),
    getDepartments(),
    getPrograms({ limit: 6 }),
    getActivePeriod(),
  ]);
  const coreTeam = activePeriod ? await getCoreTeam(activePeriod.id) : [];

  return (
    <div className="min-h-screen">
      {/* Seksi 01: Hero Section */}
      <Hero />

      {/* Seksi 02: About UVICS Preview */}
      <About />

      {/* Seksi 03: UVICS at a Glance */}
      <GlanceSection />

      {/* Seksi 04: Departments Preview */}
      <DepartmentsSection departments={departments} />

      {/* Seksi 05: Programs / What We Do */}
      <ProgramsSection programs={programs} />

      {/* Seksi 06: Featured Competitions */}
      <CompetitionsSection competitions={competitions} />

      {/* Seksi 07: Upcoming Events */}
      <EventsSection />

      {/* Seksi 08: Featured Projects */}
      <ProjectsSection projects={projects} />

      {/* Seksi 09: Latest Achievements */}
      <AchievementsSection achievements={achievements} />

      {/* Seksi 10: Latest News */}
      <NewsSection />

      {/* Seksi 11: Current Organization Preview */}
      <OrganizationPreviewSection periodName={activePeriod?.name} coreTeam={coreTeam} />

      {/* Seksi 12: Partners & Collaborator Network */}
      <PartnersSection />

      {/* Seksi 13: Join UVICS Final CTA */}
      <JoinCTASection />
    </div>
  );
}
