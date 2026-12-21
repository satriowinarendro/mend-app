# How the modules work together

The user can leave discovery at any time. The illustrated preview is optional.

```mermaid
flowchart TD
 A["Start"] --> B["Optional preferences"]
 B --> C["Optional situations"]
 C --> D["Suggested practice"]
 A --> E["Browse practices"]
 B --> E
 C --> E
 E --> D
 D -->|Start| F["Today with one practice"]
 A -->|Skip| G["Today without a practice"]
 G --> E
 F --> H["My practices"]
 H --> E
```

## A day with plans

```mermaid
flowchart TD
 P["Selected practices"] --> R["Local rules"]
 B["Explicit pauses and safety"] --> R
 T -.->|Log capacity| H["Timed journal moments"]
 H --> O["Daily journal in Notes"]
 C["Plans and promises"] --> R
 R --> T["Today"]
 T --> G["My practices"]
 G -.-> P
 T --> X["Put the phone away"]
 X -.-> J["Optional journal answer"]
 X -.-> L["Linked plan outcome"]
 J --> W["Review my week"]
 L --> W
 W -.-> Y["Optional self-assessment"]
 W -.-> G
 N["Notes"] --> J
 N -.->|Create a plan| C
```

Dashed arrows represent deliberate actions. Only explicit journal answers and linked plan outcomes inform the practice counts. A note can remain independent. No changes are automatic.

Help is available on every tab. Local storage, backup and deletion apply to every saved record. The [current JSON flow](#personal-backup-and-restore) supersedes the earlier passphrase diagram on page 7.

## Local reminder delivery

```mermaid
flowchart TD
 A["Committed reminder settings"] --> B{"Eligible at requested time?"}
 B -->|No| C["Keep the plan without an alert"]
 B -->|Yes| D["Group by alert instant"]
 D --> E["Arm next eligible wake-ups"]
 E --> F{"Still eligible when Android wakes?"}
 F -->|No| G["Suppress expired or blocked slots"]
 F -->|Yes| H["Show one generic notification"]
 H -->|Tap| I["Unlock and check current members"]
 I -->|Current| J["Open the item or group"]
 I -->|Stale| K["Safe home screen"]
```

Both delivery paths advance to the next eligible wake-ups. Snoozing changes only one member's alert. Review [Android constraints](../architecture/NOTIFICATIONS.md) and [device tests](../development/NOTIFICATION_TESTS.md).

## Personal backup and restore

```mermaid
flowchart TD
 A["Unlocked Settings"] --> B{"Save readable JSON?"}
 B -->|Cancel| C["Keep current records"]
 B -->|Continue| D["Choose destination and save"]
 E["Setup or unlocked Settings"] --> F["Choose a backup file"]
 F --> G{"Valid supported records?"}
 G -->|No| C
 G -->|Yes| H["Preview staged counts and warn"]
 H -->|Cancel| C
 H -->|Confirm replacement| I["Switch encrypted local store"]
 I --> J["Review reminders before enabling"]
```

The file can be read and edited outside Mend. Deleting local records leaves it intact. See [privacy copy](../privacy/PRIVACY_REQUIREMENTS.md) and [recovery](../architecture/STORAGE_RECOVERY.md).

## A tired evening with a promise already due

```mermaid
sequenceDiagram
 actor U as User
 participant T as Today or Add
 participant D as Local records
 participant R as Rules and insights
 participant P as Phone reminders
 U->>T: Save a follow-up for this evening
 T->>D: Write once with a stable ID
 D->>R: Read new plan inputs
 R->>P: Schedule if permitted
 U->>T: Report low energy after work
 T->>D: Append a journal moment
 D->>T: Show time and optional writing
 Note over T,P: Same cue, due plans and scheduled reminders
 alt Contact is welcome
 U->>U: Put phone aside and check in
 U->>T: Record outcome if useful
 else Space requested
 U->>T: Pause connection prompts
 T->>P: Suppress contact nudges
 end
 T->>D: Save only explicit changes
 U->>T: Open weekly review
 T->>R: Request summary of recorded observations
 R->>T: Return separate journal answers and linked plan outcomes
 opt User chooses a self-assessment
  U->>T: Describe how practice felt
  T->>D: Save separately even without logs
 end
 opt User chooses a different time
 U->>T: Confirm new routine
 T->>D: Update future schedule
 D->>R: Recalculate plan
 R->>P: Replace obsolete reminders
 end
```

## Write freely and ask for guidance

```mermaid
flowchart TD
 A["Open the daily journal"] --> B["Write or keep reading"]
 B --> C["Choose journal guidance"]
 C --> D["Writing prompt or template"]
 D --> B
 C --> E["Practice question"]
 E -->|Skip| B
 E -->|Choose| F["Save answer in this note"]
 F --> B
 F --> G["My week by practice"]
 B --> H["Leave anytime"]
```

One optional proactive suggestion can appear each day. The person can return to the picker as often as they want.

## Earlier entries and corrections

```mermaid
flowchart TD
 A["Practice history"] --> B["Week and day"]
 B --> C["Original journal"]
 N["Notes by date"] --> C
 C --> D["Edit writing"]
 C --> E["Correct or remove answer"]
 D --> F["Preserve journal date"]
 E --> F
 E --> G["Refresh affected weeks"]
 G --> A
```

Keep the original assessment independent. Saving a change to prose never changes the practice totals.

## Two ways to get guidance

```mermaid
flowchart TD
 J["Journal"] --> Q["Quick check-in"]
 J --> H["Help me write"]
 Q --> A["Current or other practice"]
 Q --> B["Browse all practices"]
 A --> C["Select an answer"]
 B --> C
 C --> W["My week"]
 C --> N["Same daily entry"]
 H --> D["Suggested question"]
 H --> E["Browse by topic"]
 H --> F["Template"]
 D --> G["Add after preview"]
 E --> G
 F --> G
 G --> N
```

Closing either menu returns to the original writing without adding anything.

## How a writing question is chosen · Q228–235

```mermaid
flowchart TD
 A["Help me write"] --> B{"Choose a route"}
 B -->|Browse| C["Choose a topic or template"]
 C --> D["Pick a question or template"]
 B -->|Suggestion| E{"Explicit pause?"}
 E -->|Yes| F["Neutral starter"]
 E -->|No| G{"Eligible main practice match?"}
 G -->|Yes| H["Default question"]
 G -->|No| F
 D --> I["Preview"]
 F --> I
 H --> I
 I -->|Add| J["Editable journal text"]
 I -->|Dismiss| K["Original editor"]
```

Practice discovery preferences never feed this flow. Only a separately saved Quick check-in can contribute journal evidence to My week.

## Optional capacity entries

```mermaid
flowchart TD
 A["Chosen transition time"] --> B{"Private alert allowed?"}
 B -->|No| C["No alert"]
 B -->|Yes| D["Generic alert"]
 D -->|Unlock| E["Capacity picker"]
 F["Today or journal"] --> E
 E -->|Skip| G["No entry"]
 E -->|Tap level| H["Save timed moment"]
 H --> I["Same daily journal"]
 H -->|Optional| J["Write a thought"]
 J --> I
```

The capacity path ends in private journal history. The weekly answer count and reminder rules have no dependency on this path.

## Journal by date

```mermaid
flowchart TD
 A["Today, Notes or My week"] --> B["Open dated journal"]
 B --> C{"Any capacity entries?"}
 C -->|Yes| D["One dot per entry"]
 C -->|No| E["Omit chart"]
 D --> F{"Today?"}
 E --> F
 F -->|Yes| G["Write or log now"]
 F -->|No| H["Read past entry"]
 H -->|Edit| I["Correct original day"]
 I -->|Done| H
 H --> J["Previous or next saved day"]
 G --> J
 J --> B
```

All points use equal spacing. Access each recorded time from a dot or View list. Empty dates are skipped when browsing.
