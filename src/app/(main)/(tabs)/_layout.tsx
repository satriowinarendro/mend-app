import React from "react";
import { Tabs, useRouter } from "expo-router";
import { MendTabBarView, type MendTabName } from "../../../components/TabFrame";

export const unstable_settings = { anchor: "today" };

type TabBarProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs>["tabBar"]>
>[0];

function MendTabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const router = useRouter();
  const items = state.routes
    .filter(
      (route): route is typeof route & { name: MendTabName } =>
        route.name === "today" ||
        route.name === "plans" ||
        route.name === "notes",
    )
    .map((route) => ({
      name: route.name,
      selected: state.routes[state.index]?.key === route.key,
      onPress: () => {
        const event = emitter.emit({
          type: "tabPress",
          target: route.key,
          canPreventDefault: true,
        });
        if (
          !event.defaultPrevented &&
          state.routes[state.index]?.key !== route.key
        ) {
          navigateToTab(route.key);
        }
      },
    }));
  return <MendTabBarView items={items} onAdd={() => router.push("/add")} />;
}

export default function TabsLayout() {
  return (
    <Tabs
      backBehavior="initialRoute"
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <MendTabBar {...props} />}
    >
      <Tabs.Screen name="today" options={{ title: "Today" }} />
      <Tabs.Screen name="plans" options={{ title: "Plans" }} />
      <Tabs.Screen name="notes" options={{ title: "Notes" }} />
    </Tabs>
  );
}
