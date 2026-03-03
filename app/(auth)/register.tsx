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

export default function RegisterScreen() {
  const insets = useSafeAreaInsets();
  const { register } = useAuth();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleRegister = async () => {
    if (!username.trim() || !email.trim() || !password.trim()) {
      setError("Please fill in all fields");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await register(email.trim().toLowerCase(), username.trim(), password);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace("/(tabs)" as any);
    } catch (err: any) {
      setError(err.message?.replace(/^\d+:\s*/, "") || "Registration failed");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + (Platform.OS === "web" ? 67 : 0), paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 0) }]}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={20} color={DAL_COLORS.textSecondary} />
          </Pressable>
          <Text style={styles.title}>Create Your Vault</Text>
          <Text style={styles.subtitle}>Secure your digital legacy forever</Text>
        </View>

        <View style={styles.form}>
          {!!error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={16} color={DAL_COLORS.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {[
            { label: "Full Name", value: username, setter: setUsername, placeholder: "John Doe", icon: "person-outline" as const, type: "default" as const },
            { label: "Email", value: email, setter: setEmail, placeholder: "your@email.com", icon: "mail-outline" as const, type: "email-address" as const },
          ].map((field) => (
            <View key={field.label} style={styles.inputGroup}>
              <Text style={styles.label}>{field.label}</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name={field.icon} size={18} color={DAL_COLORS.textSecondary} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  value={field.value}
                  onChangeText={field.setter}
                  placeholder={field.placeholder}
                  placeholderTextColor={DAL_COLORS.textMuted}
                  keyboardType={field.type}
                  autoCapitalize={field.type === "email-address" ? "none" : "words"}
                  autoCorrect={false}
                />
              </View>
            </View>
          ))}

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Password</Text>
            <View style={styles.inputWrapper}>
              <Ionicons name="lock-closed-outline" size={18} color={DAL_COLORS.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={password}
                onChangeText={setPassword}
                placeholder="Min. 8 characters"
                placeholderTextColor={DAL_COLORS.textMuted}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
              />
              <Pressable onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
                <Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={18} color={DAL_COLORS.textSecondary} />
              </Pressable>
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Confirm Password</Text>
            <View style={[styles.inputWrapper, confirm && confirm !== password && { borderColor: DAL_COLORS.danger + "66" }]}>
              <Ionicons name="shield-checkmark-outline" size={18} color={DAL_COLORS.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                value={confirm}
                onChangeText={setConfirm}
                placeholder="Repeat password"
                placeholderTextColor={DAL_COLORS.textMuted}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
              />
            </View>
          </View>

          <View style={styles.securityNote}>
            <Ionicons name="information-circle-outline" size={14} color={DAL_COLORS.accent} />
            <Text style={styles.securityNoteText}>All vault data is encrypted with AES-256 before storage</Text>
          </View>

          <Pressable
            style={({ pressed }) => [styles.registerBtn, { opacity: pressed ? 0.85 : 1 }]}
            onPress={handleRegister}
            disabled={loading}
          >
            <LinearGradient colors={[DAL_COLORS.accent, DAL_COLORS.accentDim]} style={styles.registerBtnGrad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              {loading ? (
                <ActivityIndicator color="#000" />
              ) : (
                <>
                  <Ionicons name="shield-checkmark" size={18} color="#000" />
                  <Text style={styles.registerBtnText}>Activate Vault</Text>
                </>
              )}
            </LinearGradient>
          </Pressable>

          <Pressable
            style={({ pressed }) => [styles.loginLink, { opacity: pressed ? 0.7 : 1 }]}
            onPress={() => router.back()}
          >
            <Text style={styles.loginLinkText}>Already have a vault? Sign in</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: DAL_COLORS.bg },
  scroll: { flexGrow: 1, padding: 24 },
  header: { paddingVertical: 24, gap: 6 },
  backBtn: { alignSelf: "flex-start", padding: 8, marginLeft: -8, marginBottom: 8 },
  title: { fontSize: 26, fontFamily: "Inter_700Bold", color: DAL_COLORS.text },
  subtitle: { fontSize: 14, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary },
  form: { backgroundColor: DAL_COLORS.card, borderRadius: 20, padding: 24, borderWidth: 1, borderColor: DAL_COLORS.cardBorder, gap: 16 },
  errorBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: DAL_COLORS.dangerBg, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: DAL_COLORS.danger + "33" },
  errorText: { fontSize: 13, fontFamily: "Inter_400Regular", color: DAL_COLORS.danger, flex: 1 },
  inputGroup: { gap: 6 },
  label: { fontSize: 13, fontFamily: "Inter_500Medium", color: DAL_COLORS.textSecondary },
  inputWrapper: { flexDirection: "row", alignItems: "center", backgroundColor: DAL_COLORS.surface, borderRadius: 12, borderWidth: 1, borderColor: DAL_COLORS.border, paddingHorizontal: 12 },
  inputIcon: { marginRight: 8 },
  input: { flex: 1, height: 48, fontSize: 15, fontFamily: "Inter_400Regular", color: DAL_COLORS.text },
  eyeBtn: { padding: 8 },
  securityNote: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: DAL_COLORS.accentBg, borderRadius: 8, padding: 10, borderWidth: 1, borderColor: DAL_COLORS.accent + "22" },
  securityNoteText: { fontSize: 12, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary, flex: 1 },
  registerBtn: { borderRadius: 12, overflow: "hidden", marginTop: 4 },
  registerBtnGrad: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 16 },
  registerBtnText: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#000" },
  loginLink: { alignItems: "center", padding: 8 },
  loginLinkText: { fontSize: 14, fontFamily: "Inter_400Regular", color: DAL_COLORS.accent },
});
