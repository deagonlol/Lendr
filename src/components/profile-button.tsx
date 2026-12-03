import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, StyleSheet } from "react-native";

import { Avatar } from "@/components/avatar";
import { requireSignIn, useCurrentUser, useIsGuest } from "@/hooks/use-session";
import { useTheme } from "@/hooks/use-theme";

/** Header photo that opens your profile. Guests see a blank one that offers to log in. */
export function ProfileButton() {
  const user = useCurrentUser();
  const guest = useIsGuest();
  const theme = useTheme();

  if (guest) {
    return (
      <Pressable
        onPress={() => requireSignIn("Log in to see your profile.")}
        accessibilityRole="button"
        accessibilityLabel="Guest. Log in to see your profile"
        hitSlop={8}
        style={({ pressed }) => [
          styles.guest,
          { backgroundColor: theme.backgroundSelected },
          pressed && styles.pressed,
        ]}
      >
        <SymbolView
          name={{ ios: "person.fill", android: "person", web: "person" }}
          tintColor={theme.textSecondary}
          size={22}
        />
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={() => router.push("/profile")}
      accessibilityRole="link"
      accessibilityLabel="Open your profile"
      hitSlop={8}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Avatar name={user.name} uri={user.avatarUrl} size={36} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: {
    opacity: 0.6,
  },
  guest: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
});
