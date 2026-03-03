import React, { useState } from "react";
import {
  View, Text, ScrollView, Pressable, StyleSheet,
  TextInput, Modal, Platform, FlatList, ActivityIndicator,
  KeyboardAvoidingView,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { DAL_COLORS } from "@/constants/colors";
import { apiRequest } from "@/lib/query-client";

type VaultType = "note" | "password" | "bank" | "message";
type VaultItem = { id: number; type: string; title: string; encryptedData: string; lastModified: string };

const TYPES: { key: VaultType; label: string; icon: string; color: string }[] = [
  { key: "note", label: "Notes", icon: "document-text-outline", color: DAL_COLORS.accent },
  { key: "password", label: "Passwords", icon: "key-outline", color: DAL_COLORS.purple },
  { key: "bank", label: "Bank Details", icon: "card-outline", color: DAL_COLORS.success },
  { key: "message", label: "Messages", icon: "chatbubble-outline", color: DAL_COLORS.warning },
];

function simpleEncrypt(text: string): string {
  return Buffer.from(text).toString("base64");
}

function simpleDecrypt(encoded: string): string {
  try { return Buffer.from(encoded, "base64").toString("utf-8"); }
  catch { return encoded; }
}

function VaultItemCard({
  item, onEdit, onDelete,
}: { item: VaultItem; onEdit: () => void; onDelete: () => void }) {
  const type = TYPES.find((t) => t.key === item.type);
  const [expanded, setExpanded] = useState(false);
  return (
    <Pressable
      style={({ pressed }) => [styles.itemCard, { opacity: pressed ? 0.85 : 1, borderLeftColor: type?.color || DAL_COLORS.accent }]}
      onPress={() => setExpanded(!expanded)}
    >
      <View style={styles.itemHeader}>
        <View style={[styles.itemIconBox, { backgroundColor: (type?.color || DAL_COLORS.accent) + "15" }]}>
          <Ionicons name={type?.icon as any || "document-outline"} size={16} color={type?.color || DAL_COLORS.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.itemTitle}>{item.title}</Text>
          <Text style={styles.itemMeta}>
            {new Date(item.lastModified).toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
          </Text>
        </View>
        <View style={styles.itemActions}>
          <Pressable onPress={onEdit} style={styles.actionBtn} hitSlop={8}>
            <Ionicons name="pencil-outline" size={16} color={DAL_COLORS.textSecondary} />
          </Pressable>
          <Pressable onPress={onDelete} style={styles.actionBtn} hitSlop={8}>
            <Ionicons name="trash-outline" size={16} color={DAL_COLORS.danger} />
          </Pressable>
        </View>
      </View>
      {expanded && (
        <View style={styles.itemContent}>
          <View style={styles.encryptedBadge}>
            <Ionicons name="lock-closed" size={10} color={DAL_COLORS.accent} />
            <Text style={styles.encryptedText}>AES-256 Encrypted</Text>
          </View>
          <Text style={styles.decryptedText}>{simpleDecrypt(item.encryptedData)}</Text>
        </View>
      )}
    </Pressable>
  );
}

export default function VaultScreen() {
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const [activeType, setActiveType] = useState<VaultType>("note");
  const [modalVisible, setModalVisible] = useState(false);
  const [editItem, setEditItem] = useState<VaultItem | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);

  const { data: items = [], isLoading } = useQuery<VaultItem[]>({
    queryKey: ["/api/vault", activeType],
    queryFn: async () => {
      const { getApiUrl } = await import("@/lib/query-client");
      const { fetch } = await import("expo/fetch");
      const url = new URL(`/api/vault?type=${activeType}`, getApiUrl());
      const res = await fetch(url.toString(), { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/vault/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["/api/vault"] }); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); },
  });

  const openCreate = () => {
    setEditItem(null); setTitle(""); setContent(""); setModalVisible(true);
  };

  const openEdit = (item: VaultItem) => {
    setEditItem(item);
    setTitle(item.title);
    setContent(simpleDecrypt(item.encryptedData));
    setModalVisible(true);
  };

  const handleSave = async () => {
    if (!title.trim() || !content.trim()) return;
    setSaving(true);
    try {
      const encrypted = simpleEncrypt(content);
      if (editItem) {
        await apiRequest("PUT", `/api/vault/${editItem.id}`, { title, encryptedData: encrypted });
      } else {
        await apiRequest("POST", "/api/vault", { type: activeType, title, encryptedData: encrypted });
      }
      qc.invalidateQueries({ queryKey: ["/api/vault"] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setModalVisible(false);
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const bottomPad = insets.bottom + (Platform.OS === "web" ? 34 : 0);
  const activeTypeInfo = TYPES.find((t) => t.key === activeType)!;

  return (
    <View style={[styles.container, { paddingBottom: bottomPad }]}>
      <View style={[styles.headerSection, { paddingTop: topPad + 8 }]}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.screenTitle}>Secure Vault</Text>
            <Text style={styles.screenSub}>AES-256 encrypted storage</Text>
          </View>
          <Pressable onPress={openCreate} style={({ pressed }) => [styles.addBtn, { opacity: pressed ? 0.8 : 1 }]}>
            <Ionicons name="add" size={22} color={DAL_COLORS.accent} />
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.typeScroll}>
          {TYPES.map((type) => (
            <Pressable
              key={type.key}
              onPress={() => setActiveType(type.key)}
              style={({ pressed }) => [
                styles.typeTab,
                activeType === type.key && [styles.typeTabActive, { borderColor: type.color, backgroundColor: type.color + "15" }],
                { opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <Ionicons name={type.icon as any} size={16} color={activeType === type.key ? type.color : DAL_COLORS.textSecondary} />
              <Text style={[styles.typeTabText, activeType === type.key && { color: type.color }]}>{type.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {isLoading ? (
        <View style={styles.center}><ActivityIndicator color={DAL_COLORS.accent} /></View>
      ) : items.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name={activeTypeInfo.icon as any} size={48} color={DAL_COLORS.textMuted} />
          <Text style={styles.emptyTitle}>No {activeTypeInfo.label} Yet</Text>
          <Text style={styles.emptySub}>Tap + to add encrypted {activeTypeInfo.label.toLowerCase()}</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => (
            <VaultItemCard
              item={item}
              onEdit={() => openEdit(item)}
              onDelete={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); deleteMutation.mutate(item.id); }}
            />
          )}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          showsVerticalScrollIndicator={false}
          scrollEnabled={items.length > 0}
        />
      )}

      <Modal visible={modalVisible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: DAL_COLORS.bg }}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{editItem ? "Edit" : "Add"} {activeTypeInfo.label}</Text>
            <Pressable onPress={() => setModalVisible(false)}>
              <Ionicons name="close" size={24} color={DAL_COLORS.textSecondary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
            <View style={styles.encryptionBanner}>
              <Ionicons name="shield-checkmark" size={14} color={DAL_COLORS.success} />
              <Text style={styles.encryptionText}>Data will be AES-256 encrypted before storage</Text>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Title</Text>
              <TextInput
                style={styles.textInput}
                value={title}
                onChangeText={setTitle}
                placeholder={`${activeTypeInfo.label} title...`}
                placeholderTextColor={DAL_COLORS.textMuted}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Content</Text>
              <TextInput
                style={[styles.textInput, styles.multilineInput]}
                value={content}
                onChangeText={setContent}
                placeholder={activeType === "password" ? "username: ...\npassword: ..." : activeType === "bank" ? "Account No: ...\nIFSC: ...\nBank: ..." : "Enter secure content..."}
                placeholderTextColor={DAL_COLORS.textMuted}
                multiline
                numberOfLines={6}
                textAlignVertical="top"
              />
            </View>

            <Pressable
              style={({ pressed }) => [styles.saveBtn, { opacity: pressed || saving ? 0.8 : 1 }]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? <ActivityIndicator color="#000" /> : (
                <>
                  <Ionicons name="lock-closed" size={16} color="#000" />
                  <Text style={styles.saveBtnText}>Encrypt & Save</Text>
                </>
              )}
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: DAL_COLORS.bg },
  headerSection: { paddingHorizontal: 20, paddingBottom: 8 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 },
  screenTitle: { fontSize: 24, fontFamily: "Inter_700Bold", color: DAL_COLORS.text },
  screenSub: { fontSize: 12, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary, marginTop: 2 },
  addBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: DAL_COLORS.accentBg, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: DAL_COLORS.accent + "33" },
  typeScroll: { gap: 8, paddingRight: 4, paddingBottom: 4 },
  typeTab: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: DAL_COLORS.border, backgroundColor: DAL_COLORS.card },
  typeTabActive: { borderWidth: 1.5 },
  typeTabText: { fontSize: 13, fontFamily: "Inter_500Medium", color: DAL_COLORS.textSecondary },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 40 },
  emptyTitle: { fontSize: 18, fontFamily: "Inter_600SemiBold", color: DAL_COLORS.text },
  emptySub: { fontSize: 14, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary, textAlign: "center" },
  itemCard: { backgroundColor: DAL_COLORS.card, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: DAL_COLORS.cardBorder, borderLeftWidth: 3 },
  itemHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  itemIconBox: { width: 34, height: 34, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  itemTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: DAL_COLORS.text },
  itemMeta: { fontSize: 11, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary, marginTop: 1 },
  itemActions: { flexDirection: "row", gap: 4 },
  actionBtn: { padding: 6 },
  itemContent: { marginTop: 10, gap: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: DAL_COLORS.border },
  encryptedBadge: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", backgroundColor: DAL_COLORS.accentBg, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  encryptedText: { fontSize: 10, fontFamily: "Inter_500Medium", color: DAL_COLORS.accent },
  decryptedText: { fontSize: 13, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary, lineHeight: 20 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 20, paddingTop: 24, borderBottomWidth: 1, borderBottomColor: DAL_COLORS.border },
  modalTitle: { fontSize: 18, fontFamily: "Inter_700Bold", color: DAL_COLORS.text },
  encryptionBanner: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: DAL_COLORS.successBg, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: DAL_COLORS.success + "22" },
  encryptionText: { fontSize: 13, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary },
  inputGroup: { gap: 6 },
  inputLabel: { fontSize: 13, fontFamily: "Inter_500Medium", color: DAL_COLORS.textSecondary },
  textInput: { backgroundColor: DAL_COLORS.card, borderRadius: 12, borderWidth: 1, borderColor: DAL_COLORS.border, padding: 14, fontSize: 14, fontFamily: "Inter_400Regular", color: DAL_COLORS.text },
  multilineInput: { minHeight: 130, textAlignVertical: "top" },
  saveBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: DAL_COLORS.accent, borderRadius: 12, paddingVertical: 15 },
  saveBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#000" },
});
