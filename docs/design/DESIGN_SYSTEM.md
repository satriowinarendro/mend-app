# Hybrid design foundations

| Primitive | Single light theme |
|---|---|
| Canvas | #FCFBF7 |
| Primary text | #173C38 |
| Action background | #00695D |
| Action text | #FFFFFF |
| Spacing | 4, 8, 12, 16, 24, 32 dp |
| Type | DM Sans for controls and 16 sp body, Lora for personal prompts and page headings |

Use semantic tokens for surface, text, focus, pending, warning and destructive action. Check contrast in each state, allow font scaling and wrapping, aim for 48 dp touch targets and announce selected states. Avoid color-only cues. Respect reduced motion.

Components include a next-action card, due row, capacity selector, note sheet, optional tag group, observation with evidence, confirmation dialog and empty state. Show explicit verbs such as “Change reminder” and “Change due time”. Keep success feedback quiet.

The mockups use mint #E2F2EB, warm peach #FAE7D7 and clay #9B492C. Keep landscape backgrounds inside the Today card. Small water-level icons accompany capacity labels. Preserve the one-tap energy choice with Undo and keep the option to pause separate.

## Capacity picker · accepted direction

[Picker example](Mend-Capacity-Picker.png) · [Try Today and Log now](Mend-Prototype.html)

Use four individual rounded tiles with visible labels, 8 dp gaps and an inset outline. Each water level is a decorative vector. Label each button in text, hide decorative paths from screen readers and provide visible focus. Use 84 dp as the starting height on Today, 72 dp when plans are present and 96 dp in the sheet. Allow growth and wrapping for large type. Keep the whole tile tappable. Respect reduced motion.

| Label | Tile | Text | Water level |
|---|---|---|---|
| Plenty | #E1F2E8 | #174F41 | Near the top |
| Enough | #E1F2F0 | #1B5154 | Above halfway |
| Low | #E6EFF7 | #294E69 | Below halfway |
| Drained | #EEECF7 | #4C476D | Near the bottom |

These are four descriptive choices with no numerical value. Each tap on Today or Log now adds a moment. The check beside the saved timestamp confirms a log. A check and outline inside a tile appear only while correcting an existing entry. Choosing a different level in that sheet updates just the selected moment. Skip and Close leave the log unchanged. Keep the journal plot and Pause reminders separate.
