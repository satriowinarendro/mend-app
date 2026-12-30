# Dependency and impact map

Each row starts with a change. Follow it across to see the affected modules and the part of the system that must stay stable. The numbers point to earlier diagram pages. Use the current navigation for labels. This describes product behavior. The engineering layer owns writes and cross-feature updates.

| Change and owner | Inputs | What changes next | What stays independent | Page |
|---|---|---|---|---|
| Setup completed | Optional preferences, situations or direct selection | Opens Today, starting a practice only after selection | No partner, history or permission required | 3 |
| Main practice changed | Explicit practice selection | Update the Today cue and reorder eligible suggestions | Existing habits, promises and past logs | 1, 6 |
| Habit edited | Cue, action, days | Refresh affected future occurrences and alerts | Past outcomes keep their original context | 1 |
| Rest today | Pause reminders → Rest today or End rest for today | Update eligible suggestions for the current local day | Explicit due times, private reminders, saved records | 1, 2 |
| Capacity checked | Timed voluntary journal moment | Update journal date, Notes index and latest time on Today | Practice cues, prompts, pinned notes, plans, schedules and review | 2 |
| Space or rest selected | User's boundary, optional resume choice | Suppress unsuitable suggestions and notifications, keep private support accessible | Due records remain visible without pressure to contact | 5, 7 |
| Note saved | Text and optional category | Available in Notes, may prefill a new habit or promise on request | No automatic tasks or analysis of text | 4 |
| Promise created or edited | Description, due time, optional reminder | Update Today and replace pending reminder if permitted | No message to partner, no habit completion | 2, 4 |
| Today opened | Rules, local time, due records, content | Show next action, intention and optional alternatives | No automatic completion | 1 |
| Notification acted on | Opaque reference, current revision, access check | Open current record or change reminder time | Snoozing changes neither deadline nor outcome | 8 |
| Add opened | Plan something or Save a note | Write to the owning feature, preserve origin on optional conversion | No duplicate record on retry | 4 |
| Moment or emotion logged | Positive or difficult marker, optional tag | Offer optional reflection without adding practice evidence | No implied fault, diagnosis or missed habit | 4, 5 |
| Outcome recorded | Explicit habit or commitment status | Clear obsolete alerts, update review counts | Unrecorded events remain unknown | 5, 6 |
| Journal edited | Date, private text, optional structured response | Update the same dated note. Only explicit structured data may inform the weekly review. | Plans and ordinary notes stay independent. | 4, 6 |
| Weekly review accepted | Counts, proposed change and confirmation | Update selected habit or schedule, refresh next plan | Dismissal leaves routine unchanged | 6 |
| Permission revoked | OS state | Remove pending alerts where possible, surface due items in Today | All offline features | 3, 8 |
| Backup restored | Validated file and confirmation | Replace records, preserve plan identities and hold imported reminders for explicit review | Cancel or failure retains previous records | 7 |
| Delete all confirmed | Protected action | Cancel alerts, wipe local state and return to setup | User-held exports remain separate | 7 |
| Safety opened | Available directly from any tab | Show private help, pause or leave | No incident log, partner contact or forced return | 5 |

**Example of an important distinction.** A user saves “ask how Friday went” and chooses 7 pm. At 6 pm they report low energy. Today keeps the listening reminder unchanged. The promise still reads 7 pm. Snoozing the alert to 7.15 pm leaves the earlier commitment visible. Only editing the promise changes its due time. Any real-world change must be communicated separately, when safe.
