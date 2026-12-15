import type { Profile } from "./voice.ts";

export const original = "We’ve added a search bar so you can find old drafts without scrolling through the list. 🔎 #Update What do you think?";

const examples = {
  direct: {
    short: "Search your drafts. Skip the scrolling.",
    mixed: "Find old drafts with the new search bar. No scrolling needed.",
    long: "Use the new search bar to find an old draft without scrolling through the entire list."
  },
  conversational: {
    short: "Looking for an old draft? Just search. No more scrolling.",
    mixed: "You can finally search your drafts. No more scrolling to find that post you started.",
    long: "Next time you’re looking for that draft you started, you can just search for it instead of scrolling through the list."
  },
  reflective: {
    short: "I used to scroll through old drafts. Now I just search.",
    mixed: "I think about all the scrolling it took to find an old draft. Now I just search.",
    long: "When I look back at how I used to scroll through drafts, I appreciate how simple it is to find one with search."
  }
};

export function styleExample(p: Profile) {
  return examples[p.tone][p.length] + (p.noEmoji ? "" : " 🔎") +
    (p.noTags ? "" : " #Update") + (p.noQuestions ? "" : " What do you think?");
}
