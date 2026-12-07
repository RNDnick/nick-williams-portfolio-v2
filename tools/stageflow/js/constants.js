// Option lists used across the app. Each is [value, label] pairs.

export const TASK_STATUS = [["backlog", "Backlog"], ["next", "Up next"], ["doing", "In progress"], ["done", "Done"]];
export const PRIORITY = [["must", "Must"], ["should", "Should"], ["could", "Could"], ["wont", "Won't (this time)"]];
export const PRIORITY_ORDER = { must: 0, should: 1, could: 2, wont: 3 };

export const PROJECT_STATUS = [
  ["initiating", "Initiating"], ["active", "Delivering"], ["closing", "Closing"], ["closed", "Closed"], ["hold", "On hold"],
];
export const STAGE_STATUS = [["planned", "Planned"], ["active", "Active"], ["done", "Complete"]];

export const RISK_RESPONSE = [
  ["reduce", "Reduce"], ["avoid", "Avoid"], ["transfer", "Transfer"], ["share", "Share"], ["accept", "Accept"], ["contingency", "Contingent plan"],
];
export const RISK_STATUS = [["open", "Open"], ["closed", "Closed"]];
export const LEVELS = [["1", "1 – Very low"], ["2", "2 – Low"], ["3", "3 – Medium"], ["4", "4 – High"], ["5", "5 – Very high"]];

export const ISSUE_TYPE = [["change", "Request for change"], ["offspec", "Off-specification"], ["problem", "Problem / concern"]];
export const ISSUE_PRIORITY = [["low", "Low"], ["medium", "Medium"], ["high", "High"], ["critical", "Critical"]];
export const ISSUE_STATUS = [["open", "Open"], ["review", "Under review"], ["approved", "Approved"], ["rejected", "Rejected"], ["closed", "Closed"]];
export const OPEN_ISSUE = ["open", "review"];

export const PRODUCT_STATUS = [["todo", "Not started"], ["dev", "In development"], ["review", "In quality review"], ["approved", "Approved"]];

export const LESSON_CATEGORY = [["process", "Process"], ["people", "People"], ["tools", "Tools & tech"], ["supplier", "Supplier"], ["other", "Other"]];

/** Project Board decision points, shown on the overview. */
export const AUTHORISATIONS = [
  ["brief", "Project Brief approved"],
  ["initiation", "Initiation authorised"],
  ["project", "Project authorised"],
  ["closure", "Closure authorised"],
];

/** Checked off before a stage is closed (a lightweight stage-boundary checklist). */
export const STAGE_CHECKS = [
  ["objectives", "Stage objectives achieved"],
  ["products", "Products approved through quality review"],
  ["risks", "Risk register reviewed"],
  ["issues", "Issue and change register reviewed"],
  ["case", "Business case still valid"],
  ["nextplan", "Next stage plan drafted"],
  ["lessons", "Lessons captured"],
  ["board", "Project Board authorisation requested"],
];

export const label = (list, value) => (list.find(([v]) => v === value) || [value, value || "—"])[1];
