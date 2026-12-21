# Design direction

Design for the few seconds between closing a laptop and going home. Show a useful step above the fold. The person can put the phone away without completing an exercise.

**Approved direction D · Hybrid** combines the following three explorations. [Current navigation](INFORMATION_ARCHITECTURE.md) supersedes the original screen set.

| Concept | Visual direction | Risk to test |
|---|---|---|
| Calm Minimalism | Warm white, teal, ample spacing, one focused card | Can the user still find a due item? |
| Modern Utility | Compact rows, crisp labels, visible time cues | Does the screen feel like another work list? |
| Warm Introspection | Muted clay and sage, softer typography, first-person prompts | Can the user still act quickly? |

The name and icon are working proposals. Use a single light theme for v0.1. Defer dark mode and theme switching. The diagram palette is illustrative.

## D · Hybrid with time-of-day illustrations

[Review the walkthroughs](Mend-Walkthroughs.pdf). The earlier [simplified screens](Mend-Simplified.png) still illustrate Add and Help. Disregard the earlier plan-status reflection. The visual direction is approved. Screen copy, interactions and prototype usability remain open for review.

Combine A’s teal palette and spacious layout with B’s energy control above the main suggestion, a distinct due time and one-tap energy selection with Undo. Use C’s warm accents, serif headings and first-person suggestions. Keep times, controls and longer body copy in a sans serif face. The user can pause contact reminders separately from changing their energy level.

Review whether someone can find the 7 pm commitment, record capacity and return to the same reminder and deadline.

## Four local illustrations

[Compare the Today cards](Mend-Landscapes.png). The app uses a single light theme. Only the illustration changes with the time window. The actual suggestion also considers explicit pauses and commitments. A sunset does not imply a low-energy response.

| Routine window | Local asset | Illustrative start |
|---|---|---|
| Morning | [Sunrise](landscapes/morning.svg) | 7 am |
| Lunch | [Afternoon sun](landscapes/afternoon.svg) | 12.30 pm |
| After work | [Sunset](landscapes/after-work.svg) | 6 pm |
| Evening | [Moonlight](landscapes/night.svg) | 9 pm |

Proposed behavior for the prototype uses the latest started window in the active routine and wraps through midnight. Recompute on foreground, window change, timezone change and routine override. Use local device time without location permission. The artwork must never create a notification or change a deadline. Test switching to the night card with contact prompts paused. The pause must remain in force.

The SVGs are decorative backgrounds without embedded copy. Render live, scalable text separately. Keep the illustration below text at larger font sizes. Hide decorative imagery from the accessibility tree.
