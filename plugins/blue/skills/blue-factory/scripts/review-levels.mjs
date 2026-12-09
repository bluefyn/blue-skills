// The review levels and the team's caps. This file imports nothing, so code-review-guard.mjs, which needs only these,
// still loads when another script is broken mid-edit: a hook that fails to load lets every review through.

export const LEVELS = ['low', 'medium', 'high', 'xhigh', 'max'];

// The team's ceilings. Raising one means editing this line, so the change shows in review.
export const CEILING = { maxLevel: 'medium', maxRounds: 3 };

export const rank = (level) => LEVELS.indexOf(level);

// The level a /code-review call asks for. /code-review strips its flags before it reads the level, so a flag may
// come first.
export function reviewLevel(args) {
  const words = String(args ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  for (let index = 0; index < words.length; index += 1) {
    if (words[index] === '--max-findings') index += 1;
    else if (!words[index].startsWith('--')) return words[index];
  }

  return undefined;
}
