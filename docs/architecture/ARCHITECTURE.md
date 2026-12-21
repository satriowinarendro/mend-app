# Local application boundaries

One repository and one Android app package. Use strict TypeScript, React Native, Expo development builds and Expo Router. Thin routes compose feature screens. Use StyleSheet with semantic tokens, React Hook Form and Zod at form boundaries, date-fns with explicit clock and time zone policy, and Zustand for transient cross-screen state.

| Layer | Owns | Allowed dependencies |
|---|---|---|
| Screens | Rendering, navigation, accessibility | Feature commands, query models, shared UI |
| Application | Save, reschedule, capture, restore, refresh | Domain functions and repository or device interfaces |
| Domain | Daily plan, eligibility, weekly patterns | Typed values, injected time, bundled content |
| Adapters | Drizzle, Expo SQLite with SQLCipher, SecureStore, LocalAuthentication, local notifications | Platform APIs and interfaces |

Feature screens never import another feature's database tables. An application command coordinates multi-record changes. Read models use persisted inputs. Domain functions return a plan and reasons without performing I/O. Commit a write before scheduling a reminder. Repair scheduling failures on the next foreground.

See diagram 8. Use [Expo SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/), [SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/) and [notifications](https://docs.expo.dev/versions/latest/sdk/notifications/) as integration references. Verify native configuration against the pinned SDK in a real development build.
