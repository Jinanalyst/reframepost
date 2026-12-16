// Dates here are calendar dates in the account timezone, not elapsed UTC hours.
const steps = [
  ["Complete your business profile", "Save your product, audience and goal.", "profile", 1],
  ["Publish your first post", "Review a draft and publish it on LinkedIn.", "studio", 12],
  ["Add a tracking link", "Use a campaign link on your next post.", "studio", 11],
  ["Check clicks and visits", "Compare clicks with reported website visits.", "analytics", 16],
  ["Set up conversion events", "Record a visit or connect your event source.", "analytics?view=Conversions", 22],
  ["Check conversions", "Check signups, trials and purchases against visits.", "analytics?view=Conversions", 23],
  ["Review your first week", "Choose one change to test next week.", "analytics?view=Growth%20Coach", 28],
] as const;
const practice = [
  ["Write about one customer problem", "Pick a weekly template and add a real example.", "strategy", 0],
  ["Answer a customer question", "Draft an answer that teaches one practical step.", "studio", 0],
  ["Compare two posts", "Review your results and choose one change for your next hook.", "analytics", 0],
  ["Share a product lesson", "Describe a decision and its outcome without inventing results.", "studio", 0],
  ["Review your call to action", "Make the next step clear and specific.", "profile", 0],
  ["Try a different format", "Turn a recent story into a short checklist.", "studio", 0],
  ["Choose next week’s topics", "Pick a topic for each audience need.", "strategy", 0],
] as const;
export function fixedTask(start: string, day: string, paid: boolean, completed: number[] = []) {
  const index = Math.round((Date.parse(day) - Date.parse(start)) / 86400000);
  if (!Number.isInteger(index) || index < 0 || (paid && index >= steps.length)) return null;
  const [title, action, target, legacy] = steps[index] ?? practice[(index - steps.length) % practice.length];
  const external = !paid && index >= 2 && index <= 5;
  return {
    title,
    action: external ? action + " Use your own website tools or explore lifetime tracking." : action,
    target: external ? "analytics" : target,
    done: index === 0 || (legacy > 0 && completed.includes(legacy)),
    number: index + 1
  };
}
