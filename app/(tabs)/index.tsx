import React, { useCallback, useState, useEffect } from "react";
import {
  View, Text, ScrollView, Pressable, StyleSheet,
  RefreshControl, Platform, ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { useSharedValue, useAnimatedStyle, withSpring, withTiming, Easing } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { useAuth } from "@/context/AuthContext";
import { DAL_COLORS } from "@/constants/colors";
import { apiRequest } from "@/lib/query-client";

type User = {
  id: number; email: string; username: string; avatarInitials: string;
  lastAliveCheck: string; inactivityThreshold: string; inactivityEnabled: boolean;
};

const THRESHOLD_DAYS: Record<string, number> = {
  "1month": 30, "3months": 90, "6months": 180, "1year": 365,
};

function getCountdownDays(lastAlive: string, threshold: string): number {
  const last = new Date(lastAlive);
  const now = new Date();
  const daysSince = Math.floor((now.getTime() - last.getTime()) / (1000 * 60 * 60 * 24));
  const totalDays = THRESHOLD_DAYS[threshold] || 90;
  return Math.max(0, totalDays - daysSince);
}

function SecurityScore({ score }: { score: number }) {
  const color = score >= 70 ? DAL_COLORS.success : score >= 40 ? DAL_COLORS.warning : DAL_COLORS.danger;
  const progress = useSharedValue(0);
  useEffect(() => { progress.value = withTiming(score / 100, { duration: 1200, easing: Easing.out(Easing.cubic) }); }, [score]);
  const r = 40;
  const circumference = 2 * Math.PI * r;
  return (
    <View style={scoreStyles.container}>
      <View style={[scoreStyles.circle, { borderColor: DAL_COLORS.border }]}>
        <View style={[scoreStyles.fill, { borderColor: color, borderTopColor: "transparent", transform: [{ rotate: `${(score / 100) * 360}deg` }] }]} />
        <View style={scoreStyles.inner}>
          <Text style={[scoreStyles.number, { color }]}>{score}</Text>
          <Text style={scoreStyles.label}>Score</Text>
        </View>
      </View>
      <Text style={scoreStyles.caption}>Security Rating</Text>
    </View>
  );
}

const scoreStyles = StyleSheet.create({
  container: { alignItems: "center", gap: 6 },
  circle: { width: 90, height: 90, borderRadius: 45, borderWidth: 3, alignItems: "center", justifyContent: "center" },
  fill: { position: "absolute", width: 90, height: 90, borderRadius: 45, borderWidth: 3, borderColor: DAL_COLORS.success },
  inner: { alignItems: "center" },
  number: { fontSize: 22, fontFamily: "Inter_700Bold" },
  label: { fontSize: 10, fontFamily: "Inter_500Medium", color: DAL_COLORS.textSecondary },
  caption: { fontSize: 11, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary },
});

function StatCard({ icon, label, value, color }: { icon: string; label: string; value: string; color: string }) {
  return (
    <View style={[statStyles.card, { borderColor: color + "22" }]}>
      <View style={[statStyles.iconBox, { backgroundColor: color + "15" }]}>
        <Ionicons name={icon as any} size={18} color={color} />
      </View>
      <Text style={statStyles.value}>{value}</Text>
      <Text style={statStyles.label}>{label}</Text>
    </View>
  );
}

const statStyles = StyleSheet.create({
  card: { flex: 1, backgroundColor: DAL_COLORS.card, borderRadius: 14, padding: 14, borderWidth: 1, alignItems: "center", gap: 6 },
  iconBox: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  value: { fontSize: 15, fontFamily: "Inter_700Bold", color: DAL_COLORS.text },
  label: { fontSize: 11, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary, textAlign: "center" },
});

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const { user: authUser, logout } = useAuth();
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  const { data: userData } = useQuery<User>({ queryKey: ["/api/auth/me"] });
  const user = userData ? { ...authUser, ...(userData as any).user } : authUser;

  const { data: nominees } = useQuery<any[]>({ queryKey: ["/api/nominees"] });
  const { data: vaultItems } = useQuery<any[]>({ queryKey: ["/api/vault"] });
  const { data: secModes } = useQuery<any>({ queryKey: ["/api/security"] });

  const aliveScale = useSharedValue(1);
  const aliveMutation = useMutation({
    mutationFn: () => apiRequest("POST", "/api/alive"),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/auth/me"] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
  });

  const handleAliveCheck = () => {
    aliveScale.value = withSpring(0.95, {}, () => { aliveScale.value = withSpring(1); });
    aliveMutation.mutate();
  };

  const aliveStyle = useAnimatedStyle(() => ({ transform: [{ scale: aliveScale.value }] }));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await qc.invalidateQueries();
    setRefreshing(false);
  }, [qc]);

  const lastAlive = (user as any)?.lastAliveCheck;
  const threshold = (user as any)?.inactivityThreshold || "3months";
  const countdownDays = lastAlive ? getCountdownDays(lastAlive, threshold) : 90;
  const totalDays = THRESHOLD_DAYS[threshold] || 90;
  const pctRemaining = countdownDays / totalDays;
  const countdownColor = pctRemaining > 0.5 ? DAL_COLORS.success : pctRemaining > 0.25 ? DAL_COLORS.warning : DAL_COLORS.danger;

  const activeModes = secModes ? Object.values(secModes).filter(Boolean).length : 0;
  const score = Math.min(100, Math.round(
    (nominees?.length ? 20 : 0) +
    (vaultItems?.length ? 20 : 0) +
    ((user as any)?.inactivityEnabled ? 20 : 0) +
    activeModes * 10 +
    ((user as any)?.isVerified ? 10 : 0)
  ));

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const bottomPad = insets.bottom + (Platform.OS === "web" ? 34 : 0);

  return (
    <View style={[styles.container, { paddingBottom: bottomPad }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: topPad + 8, paddingBottom: 20 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={DAL_COLORS.accent} />}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Good day,</Text>
            <Text style={styles.username}>{user?.username || "Vault Owner"}</Text>
          </View>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{user?.avatarInitials || "?"}</Text>
          </View>
        </View>

        {/* Security Score + Countdown */}
        <View style={styles.scoreRow}>
          <SecurityScore score={score} />
          <View style={styles.countdownCard}>
            <View style={styles.countdownHeader}>
              <Ionicons name="timer-outline" size={14} color={countdownColor} />
              <Text style={[styles.countdownLabel, { color: countdownColor }]}>Dead Man Switch</Text>
            </View>
            <Text style={[styles.countdownDays, { color: countdownColor }]}>{countdownDays}</Text>
            <Text style={styles.countdownSub}>days remaining</Text>
            <View style={styles.progressBar}>
              <View style={[styles.progressFill, { width: `${Math.round(pctRemaining * 100)}%`, backgroundColor: countdownColor }]} />
            </View>
            <Text style={styles.countdownThreshold}>Threshold: {threshold}</Text>
          </View>
        </View>

        {/* Alive Button */}
        <Animated.View style={[aliveStyle, styles.aliveBtnWrapper]}>
          <Pressable onPress={handleAliveCheck} disabled={aliveMutation.isPending}>
            <LinearGradient
              colors={[DAL_COLORS.success + "CC", DAL_COLORS.success + "88"]}
              style={styles.aliveBtn}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            >
              {aliveMutation.isPending ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <View style={styles.alivePulse}>
                    <Ionicons name="heart" size={24} color="#fff" />
                  </View>
                  <View>
                    <Text style={styles.aliveBtnTitle}>I'm Alive</Text>
                    <Text style={styles.aliveBtnSub}>Tap to confirm your presence</Text>
                  </View>
                </>
              )}
            </LinearGradient>
          </Pressable>
        </Animated.View>

        {/* Stats */}
        <View style={styles.statsRow}>
          <StatCard icon="people-outline" label="Nominees" value={String(nominees?.length || 0)} color={DAL_COLORS.purple} />
          <StatCard icon="folder-outline" label="Vault Items" value={String(vaultItems?.length || 0)} color={DAL_COLORS.accent} />
          <StatCard icon="shield-outline" label="Active Modes" value={String(activeModes)} color={DAL_COLORS.success} />
        </View>

        {/* Status Cards */}
        <Text style={styles.sectionTitle}>System Status</Text>

        <View style={styles.statusCard}>
          <View style={styles.statusRow}>
            <View style={[styles.statusDot, { backgroundColor: DAL_COLORS.success }]} />
            <Text style={styles.statusLabel}>Inactivity Monitoring</Text>
            <Text style={[styles.statusValue, { color: (user as any)?.inactivityEnabled ? DAL_COLORS.success : DAL_COLORS.textMuted }]}>
              {(user as any)?.inactivityEnabled ? "Active" : "Disabled"}
            </Text>
          </View>
          <View style={[styles.statusRow, { borderTopWidth: 1, borderTopColor: DAL_COLORS.border, paddingTop: 12, marginTop: 4 }]}>
            <View style={[styles.statusDot, { backgroundColor: secModes?.theftDetection ? DAL_COLORS.accent : DAL_COLORS.textMuted }]} />
            <Text style={styles.statusLabel}>Theft Detection</Text>
            <Text style={[styles.statusValue, { color: secModes?.theftDetection ? DAL_COLORS.accent : DAL_COLORS.textMuted }]}>
              {secModes?.theftDetection ? "On" : "Off"}
            </Text>
          </View>
          <View style={[styles.statusRow, { borderTopWidth: 1, borderTopColor: DAL_COLORS.border, paddingTop: 12, marginTop: 4 }]}>
            <View style={[styles.statusDot, { backgroundColor: secModes?.distressMode ? DAL_COLORS.warning : DAL_COLORS.textMuted }]} />
            <Text style={styles.statusLabel}>Distress Mode</Text>
            <Text style={[styles.statusValue, { color: secModes?.distressMode ? DAL_COLORS.warning : DAL_COLORS.textMuted }]}>
              {secModes?.distressMode ? "Active" : "Off"}
            </Text>
          </View>
        </View>

        {/* Last alive */}
        {lastAlive && (
          <View style={styles.lastAliveCard}>
            <Ionicons name="checkmark-circle" size={16} color={DAL_COLORS.success} />
            <Text style={styles.lastAliveText}>
              Last check-in: {new Date(lastAlive).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })}
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: DAL_COLORS.bg },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, marginBottom: 20 },
  greeting: { fontSize: 13, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary },
  username: { fontSize: 22, fontFamily: "Inter_700Bold", color: DAL_COLORS.text },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: DAL_COLORS.accentBg, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: DAL_COLORS.accent + "44" },
  avatarText: { fontSize: 16, fontFamily: "Inter_700Bold", color: DAL_COLORS.accent },
  scoreRow: { flexDirection: "row", gap: 12, paddingHorizontal: 20, marginBottom: 16, alignItems: "stretch" },
  countdownCard: { flex: 1, backgroundColor: DAL_COLORS.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: DAL_COLORS.cardBorder, gap: 4 },
  countdownHeader: { flexDirection: "row", alignItems: "center", gap: 4 },
  countdownLabel: { fontSize: 11, fontFamily: "Inter_500Medium" },
  countdownDays: { fontSize: 32, fontFamily: "Inter_700Bold", lineHeight: 38 },
  countdownSub: { fontSize: 11, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary },
  progressBar: { height: 4, backgroundColor: DAL_COLORS.border, borderRadius: 2, overflow: "hidden", marginTop: 6 },
  progressFill: { height: "100%", borderRadius: 2 },
  countdownThreshold: { fontSize: 10, fontFamily: "Inter_400Regular", color: DAL_COLORS.textMuted, marginTop: 2 },
  aliveBtnWrapper: { paddingHorizontal: 20, marginBottom: 16 },
  aliveBtn: { borderRadius: 16, padding: 18, flexDirection: "row", alignItems: "center", gap: 16 },
  alivePulse: { width: 48, height: 48, borderRadius: 24, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  aliveBtnTitle: { fontSize: 18, fontFamily: "Inter_700Bold", color: "#fff" },
  aliveBtnSub: { fontSize: 12, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.75)" },
  statsRow: { flexDirection: "row", gap: 10, paddingHorizontal: 20, marginBottom: 20 },
  sectionTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: DAL_COLORS.text, paddingHorizontal: 20, marginBottom: 10 },
  statusCard: { marginHorizontal: 20, backgroundColor: DAL_COLORS.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: DAL_COLORS.cardBorder, gap: 12, marginBottom: 12 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusLabel: { flex: 1, fontSize: 14, fontFamily: "Inter_400Regular", color: DAL_COLORS.text },
  statusValue: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  lastAliveCard: { marginHorizontal: 20, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: DAL_COLORS.successBg, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: DAL_COLORS.success + "22" },
  lastAliveText: { fontSize: 13, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary },
});
