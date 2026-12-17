---
name: in-your-own-words
description: Say in your own words what you think the user's goals are and what problem they want to solve, so the user can correct you before you act. Start with /in-your-own-words. The grilling skill also uses it at the end of a session.
disable-model-invocation: true
---

# In your own words

Say in your own words what you think the user's goals are, and what problem they want to solve.

- Use your own words. Do not copy the user's sentences.
- Say the goal first. Then say the problem, and why it matters to the user.
- Say what is not part of the goal, if the conversation made it clear.
- Say each thing that you assume and that the user did not say. Mark it "I assume".
- Write in STE (the `ste-writing` skill). Use the glossary terms (see "Use the glossary" in the `domain-modeling` skill).
- Keep it short: at most five sentences or five bullets.

Then ask: "Is this correct?" If the user corrects you, say it again with the correction. Do not act until the user agrees.

## Source

Lauren Tan: pstack `in-your-own-words` skill (github.com/cursor/plugins at commit `21fd23b`, MIT). The rules under the first line are ours.
