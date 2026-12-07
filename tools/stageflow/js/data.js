// Example data shown the first time the app opens (and after "Reset examples").
// All names and figures are made up. Dates are relative to today so the examples never look stale.

import { addDays, todayISO, uid } from "./utils.js";

const today = todayISO();
const d = (n) => addDays(today, n);

const task = (title, status, over = {}) => ({
  id: uid("t"), title, status, priority: "should", category: "", stageId: "", due: "", notes: "", subtasks: [],
  created: d(-30), completedAt: status === "done" ? d(-5) : null, ...over,
});
const sub = (...texts) => texts.map((text) => ({ id: uid("c"), text, done: false }));

function warehouseProject() {
  const S = { init: uid("s"), design: uid("s"), install: uid("s"), close: uid("s") };
  const stage = (id, name, status, start, end, budget, actual, objective, extra = {}) =>
    ({ id, name, status, start: d(start), end: d(end), budget, actual, objective, checks: {}, recommendation: "", ...extra });

  return {
    id: "ex_warehouse", type: "prince2", example: true,
    name: "Warehouse Wi-Fi & Network Refresh", code: "WNR-01", status: "active",
    manager: "Jordan Ellis", sponsor: "Sam Patel", start: d(-60), end: d(35), budget: 55000,
    summary: "Replace the ageing warehouse Wi-Fi and core switches so handheld scanners stop dropping out during peak picking.",
    tolerance: { timeDays: 5, costPct: 10, scope: "Coverage and scanner roaming are fixed; reporting dashboards and signage are negotiable." },
    pid: {
      background: "Handheld scanners drop their connection several times a shift in the east bays. The access points are eight years old and the core switches are out of support.",
      objectives: "No scanner drop-outs in a typical peak shift, 100% coverage of the pick floor and goods-in, and supported hardware on every switch.",
      scope: "Survey, design, new access points and switches across the main warehouse, controller migration, scanner reconfiguration, staff briefing.",
      outOfScope: "Office Wi-Fi, WAN links, replacing the handhelds themselves.",
      constraints: "Peak trading freeze starts in six weeks, so cut-over must finish before then. Budget capped at £55k. Installs only between 22:00 and 05:00.",
      bcReasons: "Lost pick time and mis-scans from drop-outs are costing roughly 40 labour hours a week, and out-of-support switches are a security audit finding.",
      bcOptions: "1. Do nothing. 2. Add extra access points to the current system. 3. Replace the wireless and core network (recommended).",
      bcBenefits: "Recovered pick time (about 40 hours a week), audit finding closed, scanner uptime above 99.5%.",
      approach: "Buy the hardware under an existing framework, use the supplier's engineers for install, and run the migration in two overnight windows.",
      quality: "Site survey sign-off, post-install coverage map, and a one-week parallel run before the old system is switched off.",
      change: "Changes raised in the issue register, assessed by the Project Manager, and escalated to the Executive if they touch scope or cost tolerance.",
      risk: "Scored probability x impact on a five-point scale and reviewed at every highlight report.",
    },
    team: { executive: "Sam Patel (Operations Director)", seniorUser: "Chris Walker (Warehouse Manager)", seniorSupplier: "NetSure Ltd account lead", projectManager: "Jordan Ellis", assurance: "IT security lead" },
    auth: { brief: { done: true, date: d(-58) }, initiation: { done: true, date: d(-55) }, project: { done: true, date: d(-44) }, closure: { done: false, date: "" } },
    notes: { highlight: "Install is progressing well in the east bays. Main watch item is the scanner firmware compatibility check." },
    stages: [
      stage(S.init, "Initiation", "done", -60, -46, 2000, 1850, "Agree the brief, business case and plan for the rest of the project.", {
        checks: Object.fromEntries(["objectives", "products", "risks", "issues", "case", "nextplan", "lessons", "board"].map((k) => [k, true])),
        recommendation: "Proceed to design and procurement. The business case is sound.",
      }),
      stage(S.design, "Design & procurement", "done", -45, -15, 18000, 19200, "Survey the building, agree the design and place the hardware order.", {
        checks: Object.fromEntries(["objectives", "products", "risks", "issues", "case", "nextplan", "lessons", "board"].map((k) => [k, true])),
        recommendation: "Proceed to installation. Cost ran 6% over on the stage because the survey needed a second visit; still within tolerance.",
      }),
      stage(S.install, "Install & migrate", "active", -14, 21, 32000, 14500, "Install the new network overnight and migrate scanners to it, bay by bay.", { checks: { objectives: false, risks: true } }),
      stage(S.close, "Handover & closure", "planned", 22, 35, 3000, 0, "Hand over to IT support, remove old kit, review benefits and lessons."),
    ],
    products: [
      { id: uid("pr"), title: "Wireless site survey report", purpose: "Shows coverage and interference so the design is right first time.", composition: "Heat maps, access point positions, interference scan.", criteria: "Covers every pick bay; signal at least -67 dBm in all work areas.", method: "Engineer walk-through with the Warehouse Manager.", reviewer: "Chris Walker", owner: "NetSure Ltd", stageId: S.design, status: "approved" },
      { id: uid("pr"), title: "Network design", purpose: "The agreed layout of access points, switches and VLANs.", composition: "Diagrams, IP plan, VLAN plan, equipment list.", criteria: "Meets coverage targets and security policy; peer reviewed.", method: "Technical review plus assurance sign-off.", reviewer: "IT security lead", owner: "Jordan Ellis", stageId: S.design, status: "approved" },
      { id: uid("pr"), title: "Installed access points (east bays)", purpose: "New hardware live across the east warehouse.", composition: "24 access points, cabling, labelling.", criteria: "All units online, labelled, and passing the coverage walk.", method: "Coverage walk and speed test.", reviewer: "Chris Walker", owner: "NetSure Ltd", stageId: S.install, status: "review" },
      { id: uid("pr"), title: "Installed access points (west bays)", purpose: "New hardware live across the west warehouse.", composition: "18 access points, cabling, labelling.", criteria: "As east bays.", method: "Coverage walk and speed test.", reviewer: "Chris Walker", owner: "NetSure Ltd", stageId: S.install, status: "dev" },
      { id: uid("pr"), title: "Scanner configuration pack", purpose: "Tested settings so scanners roam between access points.", composition: "Profile, firmware versions, rollout guide.", criteria: "No drop-outs in a one-hour roaming test.", method: "Test run with 10 scanners.", reviewer: "IT support", owner: "Jordan Ellis", stageId: S.install, status: "todo" },
      { id: uid("pr"), title: "Handover pack", purpose: "Everything IT support needs to run the network.", composition: "As-built diagrams, passwords vault entries, support contacts.", criteria: "Accepted by IT support.", method: "Handover meeting.", reviewer: "IT support", owner: "Jordan Ellis", stageId: S.close, status: "todo" },
    ],
    tasks: [
      task("Run the wireless site survey", "done", { stageId: S.design, priority: "must", completedAt: d(-38) }),
      task("Agree the network design with security", "done", { stageId: S.design, priority: "must", completedAt: d(-28) }),
      task("Place the hardware order", "done", { stageId: S.design, priority: "must", completedAt: d(-17) }),
      task("Install east bay access points", "done", { stageId: S.install, priority: "must", completedAt: d(-4) }),
      task("Test scanner roaming with firmware 4.2", "doing", { stageId: S.install, priority: "must", due: d(-3), notes: "Waiting on the supplier's updated firmware.", subtasks: sub("Get the firmware file", "Load onto 10 test scanners", "One-hour roaming walk") }),
      task("Install west bay access points", "doing", { stageId: S.install, priority: "must", due: d(6) }),
      task("Migrate the east bay scanners", "next", { stageId: S.install, priority: "must", due: d(10) }),
      task("Migrate the west bay scanners", "next", { stageId: S.install, priority: "must", due: d(16) }),
      task("Brief the night shift supervisors", "next", { stageId: S.install, priority: "should", due: d(8) }),
      task("Switch off and remove the old controllers", "backlog", { stageId: S.close, priority: "should", due: d(28) }),
      task("Hand over to IT support", "backlog", { stageId: S.close, priority: "must", due: d(32) }),
      task("Run the benefits review", "backlog", { stageId: S.close, priority: "should", due: d(35) }),
      task("Install guest Wi-Fi in the canteen", "backlog", { stageId: "", priority: "wont", notes: "Parked: not part of this project." }),
    ],
    risks: [
      { id: uid("r"), title: "Scanner firmware not compatible with new access points", description: "Older scanners may not roam correctly on the new system.", probability: 3, impact: 4, response: "reduce", owner: "Jordan Ellis", mitigation: "Test on 10 scanners before migrating; supplier providing updated firmware.", status: "open" },
      { id: uid("r"), title: "Night-time install window overruns", description: "Cabling faults could push installs into the morning shift.", probability: 2, impact: 4, response: "reduce", owner: "NetSure Ltd", mitigation: "Pre-test cable runs the day before each install.", status: "open" },
      { id: uid("r"), title: "Key supplier engineer unavailable", description: "One named engineer knows the design.", probability: 2, impact: 3, response: "transfer", owner: "Jordan Ellis", mitigation: "Contract requires a named deputy.", status: "open" },
      { id: uid("r"), title: "Peak trading freeze starts before cut-over", description: "A late finish would push migration into the freeze.", probability: 2, impact: 5, response: "avoid", owner: "Sam Patel", mitigation: "Hard stop date agreed; west bays can move first if needed.", status: "open" },
      { id: uid("r"), title: "Hardware delivery delayed", description: "", probability: 3, impact: 3, response: "reduce", owner: "NetSure Ltd", mitigation: "Delivered early; risk closed.", status: "closed" },
    ],
    issues: [
      { id: uid("i"), type: "change", title: "Add coverage to the new loading yard", description: "Operations want scanners to work at the yard gate too (four extra access points).", priority: "medium", status: "review", owner: "Jordan Ellis", raised: d(-6), decision: "" },
      { id: uid("i"), type: "problem", title: "East bay ceiling too high for planned mounts", description: "Mounting brackets are too short in bays 7 to 9.", priority: "high", status: "open", owner: "NetSure Ltd", raised: d(-3), decision: "" },
      { id: uid("i"), type: "problem", title: "Survey needed a second visit", description: "Shelving layout had changed since the plan.", priority: "low", status: "closed", owner: "Jordan Ellis", raised: d(-40), decision: "Second visit done; cost absorbed within tolerance." },
    ],
    lessons: [
      { id: uid("l"), date: d(-20), category: "process", text: "The survey was out of date by the time we started.", recommendation: "Re-walk the floor with the Warehouse Manager the week before any survey." },
      { id: uid("l"), date: d(-9), category: "supplier", text: "Naming one engineer in the contract made planning easy but left us exposed.", recommendation: "Always require a named deputy." },
    ],
    log: [
      { id: uid("g"), date: d(-1), text: "Project Board update call. Agreed to look at the yard coverage as a possible change." },
      { id: uid("g"), date: d(-3), text: "East bay brackets issue raised with the supplier." },
      { id: uid("g"), date: d(-4), text: "East bay access points all online." },
      { id: uid("g"), date: d(-14), text: "Install stage started." },
    ],
    created: d(-60),
  };
}

function toolRoadmap() {
  const CAT = { road: "On the road", it: "IT", biz: "Business", plat: "Platform" };
  const built = [
    ["Subnet & CIDR calculator", CAT.it], ["Password policy generator", CAT.it], ["Asset tracker", CAT.it], ["IT service desk (DeskFlow)", CAT.it],
    ["Trailer coupling checklist", CAT.road], ["Tachograph break calculator", CAT.road], ["Working Time Directive calculator", CAT.road],
    ["Tradesman CRM (TradeFlow)", CAT.biz], ["Job quote calculator", CAT.biz], ["Tax estimator", CAT.biz], ["SubsPaid payment tracker", CAT.biz],
    ["CIS and invoice tool", CAT.biz, 5], ["Starter and leaver checklist builder", CAT.it, 1], ["Email and DNS health checker", CAT.it, 0],
  ].map(([title, category, daysAgo], i) => task(title, "done", { category, priority: "must", completedAt: daysAgo === undefined ? d(-240 + i * 14) : d(-daysAgo), notes: "Live on the portfolio." }));

  const buildSteps = () => sub("Build the tool", "Add its card to the portfolio", "Add to the command palette", "Capture a screenshot", "Write a blog post");
  const idea = (title, category, priority, status, notes = "") => task(title, status, { category, priority, notes, subtasks: buildSteps() });

  return {
    id: "ex_roadmap", type: "backlog", example: true,
    name: "Tool roadmap", code: "", status: "active", manager: "", sponsor: "", start: d(-240), end: "",
    summary: "Every tool we've built and the ones we're planning, so you can see what's left at a glance.",
    budget: 0, tolerance: { timeDays: 5, costPct: 10, scope: "" },
    pid: {}, team: {}, auth: {}, notes: {}, stages: [], products: [], risks: [], issues: [], lessons: [],
    tasks: [
      ...built,
      task("StageFlow: project planner", "doing", { category: CAT.plat, priority: "must", notes: "This app." , subtasks: [...sub("Build the app"), { id: uid("c"), text: "Publish to GitHub Pages", done: false }, ...sub("Add its card to the portfolio", "Write a blog post")] }),
      idea("Drivers' hours planner", CAT.road, "must", "next", "What's left today and this week, the fortnightly limit, and extended-driving days used. A planner, not a legal record."),
      idea("Holiday pay for variable-hours drivers", CAT.road, "should", "backlog", "Handle regular voluntary overtime. Check the rules on GOV.UK."),
      idea("Walkaround and defect report", CAT.road, "should", "backlog", "Sibling to the trailer coupling checklist, with a shareable report."),
      idea("Day-rate and hourly-rate calculator", CAT.biz, "should", "backlog", "What to charge to take home a target figure."),
      idea("Driver CPC hours tracker", CAT.road, "could", "backlog"),
      idea("Overnight and working-away expense log", CAT.road, "could", "backlog"),
      idea("Downtime cost and RTO/RPO calculator", CAT.it, "could", "backlog"),
      idea("Software renewals tracker", CAT.it, "could", "backlog", "SubsPaid logic applied to business licences."),
      idea("Post-incident report generator", CAT.it, "could", "backlog"),
      idea("Quarterly tax set-aside tracker (Making Tax Digital)", CAT.biz, "could", "backlog", "Check the start dates on GOV.UK before building."),
    ],
    log: [], created: d(-240),
  };
}

export function seedData() {
  return { settings: { theme: "auto" }, projects: [warehouseProject(), toolRoadmap()] };
}
