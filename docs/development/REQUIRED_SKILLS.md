# Required Expo and React Native guidance

The rule in [AGENTS.md](../../AGENTS.md) applies from planning through review. Both sources are mandatory. Installation is optional because the source files are readable directly.

## Sources checked for the initial plan

| Source | Entry point | Revision reviewed on 21 December 2026 |
|---|---|---|
| [Official Expo directory](https://docs.expo.dev/skills/) | [expo-overview](https://github.com/expo/skills/blob/759923e0f388dbdab41d014a47fbf87a74bf6621/plugins/expo/skills/expo-overview/SKILL.md) | [expo/skills · 759923e0](https://github.com/expo/skills/tree/759923e0f388dbdab41d014a47fbf87a74bf6621/plugins/expo/skills) |
| Vercel React Native | [vercel-react-native-skills](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-native-skills/SKILL.md) | [vercel-labs/agent-skills · 18e8440f](https://github.com/vercel-labs/agent-skills/tree/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-native-skills) |

Read the entry points and then the guidance for the specific problem. The table gives examples. Follow the current official directory if a file moves. For a missing local skill use the linked source, including referenced files. The revision links let a reviewer reproduce planning assumptions. Recheck upstream changes when adopting a new SDK or changing a decision. Record the updated revision and its effect.

| Work | Expo selection after the overview | Vercel review |
|---|---|---|
| New project and Android builds | `expo-project-structure`, `expo-dev-client` | Native dependencies, fonts and configuration |
| Routes, back behavior and sheets | `expo-router`, `expo-native-ui`, `expo-ui` | [Native navigation](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-native-skills/rules/navigation-native-navigators.md), modal and safe area rules |
| Shared controls and motion | `expo-design-system`, `expo-ui`, `expo-animation` where relevant | Press handling, accessible rendering and animation performance |
| Notes, practice catalog and journal | `expo-native-ui` and `expo-ui` | [Virtualized lists](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-native-skills/rules/list-performance-virtualize.md) and [derived state](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-native-skills/rules/react-state-minimize.md) |
| SDK changes | `expo-upgrade` and affected topic skills | Recheck navigation, rendering and native package assumptions |

## Applying the guidance to Mend

Consult Expo UI for native controls before selecting another component. Check Android accessibility, supported SDK APIs and the approved design. Prefer native controls for standard interactions. A custom illustrated capacity button can remain a labeled pressable with a decorative vector. Keep a single theme and one source of truth for saved records. Test virtualized lists with the 500-note fixture.

Use versioned Expo and Android references for native capabilities outside the skills. A local development build supports investigating SQLCipher. A separate release-like build with bundled JavaScript is needed to demonstrate offline startup without a development server. Leave cloud deployment, remote updates and remote monitoring out of scope.

For each engineering change, record the guidance used and the decision it affected in the relevant plan, review or change description. Include tradeoffs and outstanding evidence. The links above point to the original source files.
