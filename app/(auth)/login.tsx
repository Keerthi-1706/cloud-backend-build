import React, { useState } from "react";
import {
  View, Text, TextInput, Pressable, StyleSheet,
  ScrollView, ActivityIndicator, Platform,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/context/AuthContext";
import { DAL_COLORS } from "@/constants/colors";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      setError("Please fill in all fields");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await login(email.trim().toLowerCase(), password);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace("/(tabs)" as any);
    } catch (err: any) {
      setError(err.message?.replace(/^\d+:\s*/, "") || "Login failed");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + (Platform.OS === "web" ? 67 : 0), paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 0) }]}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <LinearGradient colors={["rgba(0,212,255,0.2)", "transparent"]} style={styles.iconBg}>
            <Ionicons name="shield-checkmark" size={40} color={DAL_COLORS.accent} />
          </LinearGradient>
          <Text style={styles.title}>DAL</Text>
          <Text style={styles.subtitle}>Digital Afterlife Locker</Text>
          <Text style={styles.tagline}>Your Digital Legacy, Protected Beyond Life.</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.formTitle}>Welcome Back</Text>

          {!!error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={16} color={DAL_COLORS.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Email</Text>
            <View style={styles.inputWrapper}>
              <Ionicons name="mail-outline" size={18} color={DAL_COLORS.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="your@email.com"
                placeholderTextColor={DAL_COLORS.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Password</Text>
            <View style={styles.inputWrapper}>
              <Ionicons name="lock-closed-outline" size={18} color={DAL_COLORS.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
                placeholderTextColor={DAL_COLORS.textMuted}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
              />
              <Pressable onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
                <Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={18} color={DAL_COLORS.textSecondary} />
              </Pressable>
            </View>
          </View>

          <Pressable
            style={({ pressed }) => [styles.loginBtn, { opacity: pressed ? 0.85 : 1 }]}
            onPress={handleLogin}
            disabled={loading}
          >
            <LinearGradient colors={[DAL_COLORS.accent, DAL_COLORS.accentDim]} style={styles.loginBtnGrad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              {loading ? (
                <ActivityIndicator color="#000" />
              ) : (
                <>
                  <Ionicons name="log-in-outline" size={18} color="#000" />
                  <Text style={styles.loginBtnText}>Unlock Vault</Text>
                </>
              )}
            </LinearGradient>
          </Pressable>

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>New to DAL?</Text>
            <View style={styles.dividerLine} />
          </View>

          <Pressable
            style={({ pressed }) => [styles.registerBtn, { opacity: pressed ? 0.8 : 1 }]}
            onPress={() => router.push("/(auth)/register" as any)}
          >
            <Text style={styles.registerBtnText}>Create Your Vault</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: DAL_COLORS.bg },
  scroll: { flexGrow: 1, padding: 24 },
  header: { alignItems: "center", paddingVertical: 40, gap: 8 },
  iconBg: { width: 80, height: 80, borderRadius: 20, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  title: { fontSize: 32, fontFamily: "Inter_700Bold", color: DAL_COLORS.accent, letterSpacing: 2 },
  subtitle: { fontSize: 14, fontFamily: "Inter_500Medium", color: DAL_COLORS.textSecondary, letterSpacing: 1 },
  tagline: { fontSize: 13, fontFamily: "Inter_400Regular", color: DAL_COLORS.textMuted, textAlign: "center", marginTop: 8, paddingHorizontal: 20 },
  form: { backgroundColor: DAL_COLORS.card, borderRadius: 20, padding: 24, borderWidth: 1, borderColor: DAL_COLORS.cardBorder, gap: 16 },
  formTitle: { fontSize: 22, fontFamily: "Inter_700Bold", color: DAL_COLORS.text, marginBottom: 4 },
  errorBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: DAL_COLORS.dangerBg, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: DAL_COLORS.danger + "33" },
  errorText: { fontSize: 13, fontFamily: "Inter_400Regular", color: DAL_COLORS.danger, flex: 1 },
  inputGroup: { gap: 6 },
  label: { fontSize: 13, fontFamily: "Inter_500Medium", color: DAL_COLORS.textSecondary },
  inputWrapper: { flexDirection: "row", alignItems: "center", backgroundColor: DAL_COLORS.surface, borderRadius: 12, borderWidth: 1, borderColor: DAL_COLORS.border, paddingHorizontal: 12 },
  inputIcon: { marginRight: 8 },
  input: { flex: 1, height: 48, fontSize: 15, fontFamily: "Inter_400Regular", color: DAL_COLORS.text },
  eyeBtn: { padding: 8 },
  loginBtn: { borderRadius: 12, overflow: "hidden", marginTop: 4 },
  loginBtnGrad: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 16 },
  loginBtnText: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#000" },
  divider: { flexDirection: "row", alignItems: "center", gap: 12 },
  dividerLine: { flex: 1, height: 1, backgroundColor: DAL_COLORS.border },
  dividerText: { fontSize: 12, fontFamily: "Inter_400Regular", color: DAL_COLORS.textMuted },
  registerBtn: { borderRadius: 12, borderWidth: 1, borderColor: DAL_COLORS.accent + "44", padding: 14, alignItems: "center" },
  registerBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: DAL_COLORS.accent },
});
