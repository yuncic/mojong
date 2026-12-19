export const webMembers = ['A', 'B', 'C', 'D'] as const;
export type WebMember = (typeof webMembers)[number];
export const webSites = {
  A: 'https://chatgpt.com/',
  B: 'https://gemini.google.com/app',
  C: 'https://claude.ai/new',
  D: 'https://muse.ai/',
};
