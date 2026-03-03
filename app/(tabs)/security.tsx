import React, { useState, useEffect } from "react";
import {
  View, Text, ScrollView, Pressable, StyleSheet,
  Switch, Platform, ActivityIndicator, Modal,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { DAL_COLORS } from "@/constants/colors";
import { apiRequest } from "@/lib/query-client";
import { useAuth } from "@/context/AuthContext";
import Animated, { useSharedValue, useAnimatedStyle, withTiming } from "react-native-reanimated";

type SecurityModes = {
  theftDetection: boolean;
  forgottenPinRecovery: boolean;
  distressMode: boolean;
  twoFactorEnabled: boolean;
};

type User = {
  inactivityThreshold: string;
  inactivityEnabled: boolean;
};

const THRESHOLDS = [
  { key: "1month", label: "1 Month" },
  { key: "3months", label: "3 Months" },
  { key: "6months", label: "6 Months" },
  { key: "1year", label: "1 Year" },
];

function SecurityModeRow({
  icon,
  title,
  subtitle,
  value,
  onChange,
  color,
  dangerous,
}: {
  icon: string;
  title: string;
  subtitle: string;
  value: boolean;
  onChange: (v: boolean) => void;
  color: string;
  dangerous?: boolean;
}) {
  const opacity = useSharedValue(value ? 1 : 0.7);
  useEffect(() => { opacity.value = withTiming(value ? 1 : 0.7, { duration: 200 }); }, [value]);
  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  const activeColor = dangerous && value ? DAL_COLORS.danger : color;

  const handleChange = (v: boolean) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onChange(v);
  };

  return (
    <Animated.View style={[styles.modeRow, animStyle]}>
      <View style={[styles.modeIconBox, { backgroundColor: activeColor + "15" }]}>
        <Ionicons name={icon as any} size={20} color={activeColor} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.modeTitle}>{title}</Text>
        <Text style={styles.modeSub}>{subtitle}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={handleChange}
        trackColor={{ false: DAL_COLORS.border, true: activeColor + "66" }}
        thumbColor={value ? activeColor : DAL_COLORS.textMuted}
      />
    </Animated.View>
  );
}

export default function SecurityScreen() {
  const insets = useSafeAreaInsets();
  const { user: authUser } = useAuth();
  const qc = useQueryClient();
  const [activityModal, setActivityModal] = useState(false);

  const { data: secData, isLoading: secLoading } = useQuery<SecurityModes>({ queryKey: ["/api/security"] });
  const { data: userData } = useQuery<{ user: User }>({ queryKey: ["/api/auth/me"] });
  const { data: activityLogs } = useQuery<any[]>({ queryKey: ["/api/activity"] });

  const user = userData?.user;
  const modes = secData || { theftDetection: false, forgottenPinRecovery: false, distressMode: false, twoFactorEnabled: false };

  const secMutation = useMutation({
    mutationFn: (data: Partial<SecurityModes>) => apiRequest("PUT", "/api/security", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/security"] }),
  });

  const inactivityMutation = useMutation({
    mutationFn: (data: { threshold: string; enabled: boolean }) => apiRequest("PUT", "/api/inactivity", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/auth/me"] }),
  });

  const updateMode = (key: keyof SecurityModes, value: boolean) => {
    secMutation.mutate({ [key]: value });
  };

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const bottomPad = insets.bottom + (Platform.OS === "web" ? 34 : 0);

  return (
    <View style={[styles.container, { paddingBottom: bottomPad }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: topPad + 8, padding: 20, gap: 20 }}
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.screenTitle}>Security</Text>
            <Text style={styles.screenSub}>Manage protection modes</Text>
          </View>
          <Pressable onPress={() => setActivityModal(true)} style={styles.historyBtn}>
            <Ionicons name="time-outline" size={18} color={DAL_COLORS.accent} />
          </Pressable>
        </View>

        {/* Dead Man Switch Settings */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Dead Man Switch</Text>
          <View style={styles.card}>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchLabel}>Inactivity Monitoring</Text>
                <Text style={styles.switchSub}>Trigger after prolonged inactivity</Text>
              </View>
              <Switch
                value={user?.inactivityEnabled ?? true}
                onValueChange={(v) => inactivityMutation.mutate({ threshold: user?.inactivityThreshold || "3months", enabled: v })}
                trackColor={{ false: DAL_COLORS.border, true: DAL_COLORS.accent + "66" }}
                thumbColor={user?.inactivityEnabled ? DAL_COLORS.accent : DAL_COLORS.textMuted}
              />
            </View>

            <View style={[styles.divider, { marginVertical: 4 }]} />

            <Text style={styles.thresholdLabel}>Inactivity Threshold</Text>
            <View style={styles.thresholdRow}>
              {THRESHOLDS.map((t) => (
                <Pressable
                  key={t.key}
                  onPress={() => inactivityMutation.mutate({ threshold: t.key, enabled: user?.inactivityEnabled ?? true })}
                  style={[
                    styles.thresholdBtn,
                    user?.inactivityThreshold === t.key && styles.thresholdBtnActive,
                  ]}
                >
                  <Text style={[
                    styles.thresholdBtnText,
                    user?.inactivityThreshold === t.key && { color: DAL_COLORS.accent },
                  ]}>{t.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>

        {/* Security Modes */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Security Modes</Text>
          <View style={styles.card}>
            {secLoading ? (
              <ActivityIndicator color={DAL_COLORS.accent} />
            ) : (
              <>
                <SecurityModeRow
                  icon="shield-outline"
                  title="Theft Detection"
                  subtitle="Alert on suspicious login attempts"
                  value={modes.theftDetection}
                  onChange={(v) => updateMode("theftDetection", v)}
                  color={DAL_COLORS.accent}
                />
                <View style={styles.divider} />
                <SecurityModeRow
                  icon="key-outline"
                  title="PIN Recovery"
                  subtitle="Backup recovery for forgotten PIN"
                  value={modes.forgottenPinRecovery}
                  onChange={(v) => updateMode("forgottenPinRecovery", v)}
                  color={DAL_COLORS.purple}
                />
                <View style={styles.divider} />
                <SecurityModeRow
                  icon="lock-closed"
                  title="Two-Factor Auth"
                  subtitle="Require email OTP for login"
                  value={modes.twoFactorEnabled}
                  onChange={(v) => updateMode("twoFactorEnabled", v)}
                  color={DAL_COLORS.success}
                />
                <View style={styles.divider} />
                <SecurityModeRow
                  icon="alert-circle-outline"
                  title="Distress Mode"
                  subtitle="Emergency trigger — alerts nominees immediately"
                  value={modes.distressMode}
                  onChange={(v) => updateMode("distressMode", v)}
                  color={DAL_COLORS.warning}
                  dangerous
                />
              </>
            )}
          </View>
        </View>

        {/* Risk Indicator */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Risk Level</Text>
          <View style={styles.card}>
            {[
              { label: "Low Risk", desc: "All security modes enabled, recent activity", color: DAL_COLORS.success, active: Object.values(modes).filter(Boolean).length >= 3 },
              { label: "Medium Risk", desc: "Some security features disabled", color: DAL_COLORS.warning, active: Object.values(modes).filter(Boolean).length === 1 || Object.values(modes).filter(Boolean).length === 2 },
              { label: "High Risk", desc: "No security modes active", color: DAL_COLORS.danger, active: Object.values(modes).filter(Boolean).length === 0 },
            ].map((level) => (
              <View key={level.label} style={[styles.riskRow, level.active && { backgroundColor: level.color + "10", borderRadius: 10, margin: -4, padding: 10 }]}>
                <View style={[styles.riskDot, { backgroundColor: level.active ? level.color : DAL_COLORS.border }]} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.riskLabel, { color: level.active ? level.color : DAL_COLORS.textMuted }]}>{level.label}</Text>
                  <Text style={styles.riskDesc}>{level.desc}</Text>
                </View>
                {level.active && <Ionicons name="checkmark-circle" size={18} color={level.color} />}
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      <Modal visible={activityModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setActivityModal(false)}>
        <View style={{ flex: 1, backgroundColor: DAL_COLORS.bg }}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Activity Log</Text>
            <Pressable onPress={() => setActivityModal(false)}>
              <Ionicons name="close" size={24} color={DAL_COLORS.textSecondary} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 8 }}>
            {(activityLogs || []).length === 0 ? (
              <View style={{ alignItems: "center", padding: 40, gap: 10 }}>
                <Ionicons name="time-outline" size={40} color={DAL_COLORS.textMuted} />
                <Text style={{ fontSize: 16, fontFamily: "Inter_600SemiBold", color: DAL_COLORS.text }}>No Activity Yet</Text>
              </View>
            ) : (activityLogs || []).map((log) => (
              <View key={log.id} style={styles.logItem}>
                <View style={styles.logDot} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.logAction}>{log.action}</Text>
                  <Text style={styles.logMeta}>{new Date(log.createdAt).toLocaleString()}</Text>
                  {!!log.device && <Text style={styles.logDevice} numberOfLines={1}>{log.device}</Text>}
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: DAL_COLORS.bg },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  screenTitle: { fontSize: 24, fontFamily: "Inter_700Bold", color: DAL_COLORS.text },
  screenSub: { fontSize: 12, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary, marginTop: 2 },
  historyBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: DAL_COLORS.accentBg, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: DAL_COLORS.accent + "33" },
  section: { gap: 10 },
  sectionTitle: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: DAL_COLORS.text },
  card: { backgroundColor: DAL_COLORS.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: DAL_COLORS.cardBorder, gap: 12 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  switchLabel: { fontSize: 14, fontFamily: "Inter_500Medium", color: DAL_COLORS.text },
  switchSub: { fontSize: 12, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary, marginTop: 2 },
  divider: { height: 1, backgroundColor: DAL_COLORS.border },
  thresholdLabel: { fontSize: 13, fontFamily: "Inter_500Medium", color: DAL_COLORS.textSecondary },
  thresholdRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  thresholdBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: DAL_COLORS.border, backgroundColor: DAL_COLORS.surface },
  thresholdBtnActive: { borderColor: DAL_COLORS.accent, backgroundColor: DAL_COLORS.accentBg },
  thresholdBtnText: { fontSize: 13, fontFamily: "Inter_500Medium", color: DAL_COLORS.textSecondary },
  modeRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  modeIconBox: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  modeTitle: { fontSize: 14, fontFamily: "Inter_500Medium", color: DAL_COLORS.text },
  modeSub: { fontSize: 12, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary, marginTop: 1 },
  riskRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  riskDot: { width: 10, height: 10, borderRadius: 5 },
  riskLabel: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  riskDesc: { fontSize: 11, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary, marginTop: 1 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 20, paddingTop: 24, borderBottomWidth: 1, borderBottomColor: DAL_COLORS.border },
  modalTitle: { fontSize: 18, fontFamily: "Inter_700Bold", color: DAL_COLORS.text },
  logItem: { flexDirection: "row", alignItems: "flex-start", gap: 10, backgroundColor: DAL_COLORS.card, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: DAL_COLORS.cardBorder },
  logDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: DAL_COLORS.accent, marginTop: 4 },
  logAction: { fontSize: 14, fontFamily: "Inter_500Medium", color: DAL_COLORS.text },
  logMeta: { fontSize: 11, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary, marginTop: 2 },
  logDevice: { fontSize: 11, fontFamily: "Inter_400Regular", color: DAL_COLORS.textMuted, marginTop: 1 },
});
