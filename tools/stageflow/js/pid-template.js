// The sections of the Project Brief and Project Initiation Document (PID) builder.
// Each section has a prompt to help you write it. Add or reword sections here.

export const PID_GROUPS = [
  {
    title: "Project Brief",
    note: "Enough to decide whether the project is worth starting.",
    sections: [
      { key: "background", title: "Background", help: "Why does this project exist? What triggered it?", ph: "The current situation, and what's wrong with it." },
      { key: "objectives", title: "Objectives and desired outcomes", help: "What will be different when the project is done?", ph: "Specific, measurable outcomes." },
      { key: "scope", title: "Scope", help: "What's included.", ph: "Main deliverables, areas and teams affected." },
      { key: "outOfScope", title: "Out of scope", help: "What's deliberately excluded, so nobody assumes otherwise.", ph: "Things people might expect but aren't included." },
      { key: "constraints", title: "Constraints and assumptions", help: "Fixed dates, budgets, dependencies, and what you're taking for granted.", ph: "Deadlines, budget caps, key assumptions." },
    ],
  },
  {
    title: "Business case",
    note: "Why the project is worth doing, and still worth doing at each stage boundary.",
    sections: [
      { key: "bcReasons", title: "Reasons", help: "Why is this needed now?", ph: "The driver: risk, cost, growth, compliance, failure of the old way." },
      { key: "bcOptions", title: "Business options", help: "Do nothing, do the minimum, or do something. What was considered?", ph: "Option 1: do nothing. Option 2: do the minimum. Option 3: the recommended option." },
      { key: "bcBenefits", title: "Expected benefits", help: "Measurable, with who benefits and how it'll be measured.", ph: "Benefit, measure, baseline, target." },
      { key: "bcDisbenefits", title: "Expected dis-benefits", help: "The downsides some people will experience.", ph: "Disruption, retraining, temporary loss of capacity." },
      { key: "bcTimescale", title: "Timescale", help: "Project duration and when benefits will land.", ph: "Project runs X weeks; benefits tracked for Y months." },
      { key: "bcCosts", title: "Costs", help: "Project costs and ongoing run costs.", ph: "One-off cost, running costs, contingency." },
      { key: "bcAppraisal", title: "Investment appraisal", help: "Does the benefit justify the cost?", ph: "Payback period, return, or the plain-English case." },
      { key: "bcRisks", title: "Major risks", help: "The few risks that could sink the case.", ph: "Top three, with how you'll handle them." },
    ],
  },
  {
    title: "Approach and management",
    note: "How the work will be delivered and controlled.",
    sections: [
      { key: "approach", title: "Project approach", help: "Build, buy, reuse or reconfigure, and why.", ph: "How the solution will be delivered." },
      { key: "quality", title: "Quality management approach", help: "How you'll know each product is good enough.", ph: "Quality criteria, reviews, testing and who signs off." },
      { key: "change", title: "Change control approach", help: "How changes are raised, assessed and decided.", ph: "Who can raise changes, who decides, thresholds for escalation." },
      { key: "risk", title: "Risk management approach", help: "How risks are identified, scored and reviewed.", ph: "Scoring scale, review frequency, escalation route." },
      { key: "comms", title: "Communication management approach", help: "Who needs to hear what, when and how.", ph: "Stakeholders, channels, frequency." },
      { key: "controls", title: "Project controls", help: "Stages, reports, board meetings and tolerances.", ph: "Stage plan, highlight report frequency, board cadence." },
      { key: "tailoring", title: "Tailoring", help: "What you've scaled down or adapted, and why.", ph: "Which parts of the method you're using lightly for this size of project." },
    ],
  },
];

export const TEAM_ROLES = [
  ["executive", "Executive"],
  ["seniorUser", "Senior User"],
  ["seniorSupplier", "Senior Supplier"],
  ["projectManager", "Project Manager"],
  ["teamManager", "Team Manager"],
  ["assurance", "Project Assurance"],
  ["support", "Project Support"],
];

export const ALL_SECTIONS = PID_GROUPS.flatMap((g) => g.sections);

/** Count of filled sections (the team counts as one section: needs Executive and Project Manager). */
export function pidProgress(p) {
  const filled = ALL_SECTIONS.filter((s) => (p.pid?.[s.key] || "").trim()).length;
  const team = p.team?.executive?.trim() && p.team?.projectManager?.trim() ? 1 : 0;
  return { done: filled + team, total: ALL_SECTIONS.length + 1 };
}
