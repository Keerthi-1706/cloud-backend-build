import React, { useState } from "react";
import {
  View, Text, ScrollView, Pressable, StyleSheet,
  Platform, Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { DAL_COLORS } from "@/constants/colors";
import { useAuth } from "@/context/AuthContext";
import { LinearGradient } from "expo-linear-gradient";

type User = {
  id: number; email: string; username: string; avatarInitials: string;
  lastAliveCheck: string; inactivityThreshold: string; inactivityEnabled: boolean; createdAt: string;
};

function MenuItem({ icon, label, value, color, onPress, danger }: {
  icon: string; label: string; value?: string; color?: string; onPress?: () => void; danger?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.menuItem, { opacity: pressed ? 0.7 : 1 }]}
    >
      <View style={[styles.menuIcon, { backgroundColor: (danger ? DAL_COLORS.danger : color || DAL_COLORS.accent) + "15" }]}>
        <Ionicons name={icon as any} size={18} color={danger ? DAL_COLORS.danger : color || DAL_COLORS.accent} />
      </View>
      <Text style={[styles.menuLabel, danger && { color: DAL_COLORS.danger }]}>{label}</Text>
      {value ? (
        <Text style={styles.menuValue}>{value}</Text>
      ) : (
        <Ionicons name="chevron-forward" size={16} color={DAL_COLORS.textMuted} />
      )}
    </Pressable>
  );
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { user: authUser, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);

  const { data: userData } = useQuery<{ user: User }>({ queryKey: ["/api/auth/me"] });
  const user = userData?.user;

  const handleLogout = () => {
    if (Platform.OS === "web") {
      (async () => {
        setLoggingOut(true);
        try {
          await logout();
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          router.replace("/(auth)/login" as any);
        } catch (err) { console.error(err); }
        finally { setLoggingOut(false); }
      })();
      return;
    }
    Alert.alert("Sign Out", "Are you sure you want to sign out of your vault?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out", style: "destructive", onPress: async () => {
          setLoggingOut(true);
          try {
            await logout();
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            router.replace("/(auth)/login" as any);
          } catch (err) { console.error(err); }
          finally { setLoggingOut(false); }
        },
      },
    ]);
  };

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const bottomPad = insets.bottom + (Platform.OS === "web" ? 34 : 0);

  const displayUser = user || authUser;

  return (
    <View style={[styles.container, { paddingBottom: bottomPad }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: topPad + 8, padding: 20, gap: 20 }}>
        <Text style={styles.screenTitle}>Profile</Text>

        {/* Avatar Card */}
        <LinearGradient
          colors={["#0D1F2D", "#0A1219"]}
          style={styles.profileCard}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        >
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarText}>{displayUser?.avatarInitials || "?"}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.profileName}>{displayUser?.username || "Vault Owner"}</Text>
            <Text style={styles.profileEmail}>{displayUser?.email || ""}</Text>
            <View style={styles.verifiedBadge}>
              <Ionicons name="checkmark-circle" size={12} color={DAL_COLORS.success} />
              <Text style={styles.verifiedText}>Vault Active</Text>
            </View>
          </View>
        </LinearGradient>

        {/* Account Info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Account</Text>
          <View style={styles.card}>
            <MenuItem
              icon="mail-outline"
              label="Email"
              value={displayUser?.email || ""}
              color={DAL_COLORS.accent}
            />
            <View style={styles.divider} />
            <MenuItem
              icon="calendar-outline"
              label="Member Since"
              value={user?.createdAt ? new Date(user.createdAt).toLocaleDateString("en-US", { month: "short", year: "numeric" }) : "—"}
              color={DAL_COLORS.purple}
            />
            <View style={styles.divider} />
            <MenuItem
              icon="timer-outline"
              label="Inactivity Threshold"
              value={user?.inactivityThreshold || "3months"}
              color={DAL_COLORS.warning}
            />
          </View>
        </View>

        {/* Features */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Features</Text>
          <View style={styles.card}>
            <MenuItem
              icon="shield-checkmark-outline"
              label="AES-256 Encryption"
              value="Active"
              color={DAL_COLORS.success}
            />
            <View style={styles.divider} />
            <MenuItem
              icon="cloud-outline"
              label="Cloud Backup"
              value="Enabled"
              color={DAL_COLORS.accent}
            />
            <View style={styles.divider} />
            <MenuItem
              icon="key-outline"
              label="Split-Key Recovery"
              value="Available"
              color={DAL_COLORS.purple}
            />
          </View>
        </View>

        {/* Edge Case Protections */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Protections</Text>
          <View style={styles.card}>
            {[
              { icon: "person-outline", label: "Fake Death Claim Prevention", desc: "72-hour safety hold + document verification" },
              { icon: "phone-portrait-outline", label: "Device Binding", desc: "OTP required for new device approval" },
              { icon: "time-outline", label: "Server-side UTC Timing", desc: "Device clock manipulation protection" },
              { icon: "document-outline", label: "Audit Logs", desc: "All actions are logged and timestamped" },
            ].map((item, i) => (
              <View key={item.label}>
                {i > 0 && <View style={styles.divider} />}
                <View style={styles.protectionRow}>
                  <View style={[styles.protectionIcon, { backgroundColor: DAL_COLORS.success + "15" }]}>
                    <Ionicons name={item.icon as any} size={16} color={DAL_COLORS.success} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.protectionLabel}>{item.label}</Text>
                    <Text style={styles.protectionDesc}>{item.desc}</Text>
                  </View>
                  <Ionicons name="checkmark" size={16} color={DAL_COLORS.success} />
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Sign Out */}
        <Pressable
          onPress={handleLogout}
          disabled={loggingOut}
          style={({ pressed }) => [styles.logoutBtn, { opacity: pressed || loggingOut ? 0.7 : 1 }]}
        >
          <Ionicons name="log-out-outline" size={18} color={DAL_COLORS.danger} />
          <Text style={styles.logoutText}>{loggingOut ? "Signing Out..." : "Sign Out"}</Text>
        </Pressable>

        <Text style={styles.versionText}>DAL v1.0.0 · Digital Afterlife Locker</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: DAL_COLORS.bg },
  screenTitle: { fontSize: 24, fontFamily: "Inter_700Bold", color: DAL_COLORS.text },
  profileCard: { borderRadius: 18, padding: 20, flexDirection: "row", alignItems: "center", gap: 16, borderWidth: 1, borderColor: DAL_COLORS.accent + "22" },
  avatarCircle: { width: 60, height: 60, borderRadius: 30, backgroundColor: DAL_COLORS.accentBg, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: DAL_COLORS.accent + "44" },
  avatarText: { fontSize: 22, fontFamily: "Inter_700Bold", color: DAL_COLORS.accent },
  profileName: { fontSize: 18, fontFamily: "Inter_700Bold", color: DAL_COLORS.text },
  profileEmail: { fontSize: 13, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary, marginTop: 2 },
  verifiedBadge: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 },
  verifiedText: { fontSize: 11, fontFamily: "Inter_500Medium", color: DAL_COLORS.success },
  section: { gap: 10 },
  sectionTitle: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: DAL_COLORS.text },
  card: { backgroundColor: DAL_COLORS.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: DAL_COLORS.cardBorder, gap: 12 },
  menuItem: { flexDirection: "row", alignItems: "center", gap: 12 },
  menuIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  menuLabel: { flex: 1, fontSize: 14, fontFamily: "Inter_400Regular", color: DAL_COLORS.text },
  menuValue: { fontSize: 13, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary },
  divider: { height: 1, backgroundColor: DAL_COLORS.border },
  protectionRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  protectionIcon: { width: 34, height: 34, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  protectionLabel: { fontSize: 13, fontFamily: "Inter_500Medium", color: DAL_COLORS.text },
  protectionDesc: { fontSize: 11, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary, marginTop: 1 },
  logoutBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: DAL_COLORS.dangerBg, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: DAL_COLORS.danger + "33" },
  logoutText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: DAL_COLORS.danger },
  versionText: { textAlign: "center", fontSize: 12, fontFamily: "Inter_400Regular", color: DAL_COLORS.textMuted },
});
