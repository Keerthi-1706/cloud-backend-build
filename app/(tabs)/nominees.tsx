import React, { useState } from "react";
import {
  View, Text, ScrollView, Pressable, StyleSheet,
  TextInput, Modal, Platform, FlatList, ActivityIndicator,
  Switch, KeyboardAvoidingView,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { DAL_COLORS } from "@/constants/colors";
import { apiRequest } from "@/lib/query-client";

type Nominee = {
  id: number; name: string; email: string; phone: string;
  relationship: string; emergencyContact: boolean; isVerified: boolean; createdAt: string;
};

const RELATIONSHIPS = ["Father", "Mother", "Brother", "Sister", "Husband", "Wife", "Son", "Daughter", "Friend", "Relative", "Other"];

const RELATIONSHIP_COLORS: Record<string, string> = {
  Father: DAL_COLORS.accent, Mother: DAL_COLORS.purple, Brother: DAL_COLORS.success,
  Sister: DAL_COLORS.warning, Husband: DAL_COLORS.accent, Wife: DAL_COLORS.purple,
  Son: DAL_COLORS.success, Daughter: DAL_COLORS.warning, Friend: DAL_COLORS.accent,
  Relative: DAL_COLORS.purple, Other: DAL_COLORS.textSecondary,
};

function NomineeCard({ nominee, onEdit, onDelete }: { nominee: Nominee; onEdit: () => void; onDelete: () => void }) {
  const color = RELATIONSHIP_COLORS[nominee.relationship] || DAL_COLORS.accent;
  const initials = nominee.name.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2);
  return (
    <View style={[styles.nomineeCard, { borderLeftColor: color }]}>
      <View style={styles.nomineeHeader}>
        <View style={[styles.nomineeAvatar, { backgroundColor: color + "20" }]}>
          <Text style={[styles.nomineeInitials, { color }]}>{initials}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.nameRow}>
            <Text style={styles.nomineeName}>{nominee.name}</Text>
            {nominee.emergencyContact && (
              <View style={styles.emergencyBadge}>
                <Ionicons name="alert-circle" size={10} color={DAL_COLORS.danger} />
                <Text style={styles.emergencyText}>Emergency</Text>
              </View>
            )}
          </View>
          <Text style={styles.nomineeRelation}>{nominee.relationship}</Text>
          <Text style={styles.nomineeContact}>{nominee.email}</Text>
          {!!nominee.phone && <Text style={styles.nomineeContact}>{nominee.phone}</Text>}
        </View>
        <View style={styles.nomineeActions}>
          <Pressable onPress={onEdit} style={styles.actionBtn} hitSlop={8}>
            <Ionicons name="pencil-outline" size={16} color={DAL_COLORS.textSecondary} />
          </Pressable>
          <Pressable onPress={onDelete} style={styles.actionBtn} hitSlop={8}>
            <Ionicons name="trash-outline" size={16} color={DAL_COLORS.danger} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

export default function NomineesScreen() {
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const [modalVisible, setModalVisible] = useState(false);
  const [editNominee, setEditNominee] = useState<Nominee | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [relationship, setRelationship] = useState("Father");
  const [emergencyContact, setEmergencyContact] = useState(false);
  const [showRelPicker, setShowRelPicker] = useState(false);
  const [saving, setSaving] = useState(false);

  const { data: nominees = [], isLoading } = useQuery<Nominee[]>({ queryKey: ["/api/nominees"] });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/nominees/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["/api/nominees"] }); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); },
  });

  const openCreate = () => {
    setEditNominee(null); setName(""); setEmail(""); setPhone(""); setRelationship("Father"); setEmergencyContact(false); setModalVisible(true);
  };

  const openEdit = (n: Nominee) => {
    setEditNominee(n); setName(n.name); setEmail(n.email); setPhone(n.phone); setRelationship(n.relationship); setEmergencyContact(n.emergencyContact); setModalVisible(true);
  };

  const handleSave = async () => {
    if (!name.trim() || !email.trim()) return;
    setSaving(true);
    try {
      const data = { name, email, phone, relationship, emergencyContact };
      if (editNominee) {
        await apiRequest("PUT", `/api/nominees/${editNominee.id}`, data);
      } else {
        await apiRequest("POST", "/api/nominees", data);
      }
      qc.invalidateQueries({ queryKey: ["/api/nominees"] });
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

  return (
    <View style={[styles.container, { paddingBottom: bottomPad }]}>
      <View style={[styles.headerSection, { paddingTop: topPad + 8 }]}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.screenTitle}>Nominees</Text>
            <Text style={styles.screenSub}>Trusted vault recipients</Text>
          </View>
          <Pressable onPress={openCreate} style={({ pressed }) => [styles.addBtn, { opacity: pressed ? 0.8 : 1 }]}>
            <Ionicons name="person-add-outline" size={18} color={DAL_COLORS.accent} />
          </Pressable>
        </View>

        <View style={styles.infoCard}>
          <Ionicons name="information-circle-outline" size={14} color={DAL_COLORS.accent} />
          <Text style={styles.infoText}>Nominees will be notified and granted access when the Dead Man Switch triggers</Text>
        </View>
      </View>

      {isLoading ? (
        <View style={styles.center}><ActivityIndicator color={DAL_COLORS.accent} /></View>
      ) : nominees.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="people-outline" size={48} color={DAL_COLORS.textMuted} />
          <Text style={styles.emptyTitle}>No Nominees Added</Text>
          <Text style={styles.emptySub}>Add trusted contacts who will receive your digital legacy</Text>
          <Pressable onPress={openCreate} style={({ pressed }) => [styles.emptyBtn, { opacity: pressed ? 0.8 : 1 }]}>
            <Text style={styles.emptyBtnText}>Add First Nominee</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={nominees}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => (
            <NomineeCard
              nominee={item}
              onEdit={() => openEdit(item)}
              onDelete={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); deleteMutation.mutate(item.id); }}
            />
          )}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          showsVerticalScrollIndicator={false}
          scrollEnabled={!!nominees.length}
        />
      )}

      <Modal visible={modalVisible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: DAL_COLORS.bg }}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{editNominee ? "Edit Nominee" : "Add Nominee"}</Text>
            <Pressable onPress={() => setModalVisible(false)}>
              <Ionicons name="close" size={24} color={DAL_COLORS.textSecondary} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
            {[
              { label: "Full Name", value: name, setter: setName, placeholder: "John Doe", type: "default" as const },
              { label: "Email Address", value: email, setter: setEmail, placeholder: "nominee@email.com", type: "email-address" as const },
              { label: "Phone (Optional)", value: phone, setter: setPhone, placeholder: "+1 234 567 8900", type: "phone-pad" as const },
            ].map((f) => (
              <View key={f.label} style={styles.inputGroup}>
                <Text style={styles.inputLabel}>{f.label}</Text>
                <TextInput
                  style={styles.textInput}
                  value={f.value}
                  onChangeText={f.setter}
                  placeholder={f.placeholder}
                  placeholderTextColor={DAL_COLORS.textMuted}
                  keyboardType={f.type}
                  autoCapitalize={f.type === "email-address" ? "none" : "words"}
                  autoCorrect={false}
                />
              </View>
            ))}

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Relationship</Text>
              <Pressable onPress={() => setShowRelPicker(!showRelPicker)} style={styles.pickerBtn}>
                <Text style={styles.pickerText}>{relationship}</Text>
                <Ionicons name={showRelPicker ? "chevron-up" : "chevron-down"} size={16} color={DAL_COLORS.textSecondary} />
              </Pressable>
              {showRelPicker && (
                <View style={styles.pickerOptions}>
                  {RELATIONSHIPS.map((rel) => (
                    <Pressable
                      key={rel}
                      onPress={() => { setRelationship(rel); setShowRelPicker(false); }}
                      style={[styles.pickerOption, rel === relationship && styles.pickerOptionActive]}
                    >
                      <Text style={[styles.pickerOptionText, rel === relationship && { color: DAL_COLORS.accent }]}>{rel}</Text>
                      {rel === relationship && <Ionicons name="checkmark" size={16} color={DAL_COLORS.accent} />}
                    </Pressable>
                  ))}
                </View>
              )}
            </View>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchLabel}>Emergency Contact</Text>
                <Text style={styles.switchSub}>Alert this nominee in emergencies</Text>
              </View>
              <Switch
                value={emergencyContact}
                onValueChange={setEmergencyContact}
                trackColor={{ false: DAL_COLORS.border, true: DAL_COLORS.accent + "66" }}
                thumbColor={emergencyContact ? DAL_COLORS.accent : DAL_COLORS.textMuted}
              />
            </View>

            <Pressable
              style={({ pressed }) => [styles.saveBtn, { opacity: pressed || saving ? 0.8 : 1 }]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? <ActivityIndicator color="#000" /> : (
                <Text style={styles.saveBtnText}>{editNominee ? "Update Nominee" : "Add Nominee"}</Text>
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
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 },
  screenTitle: { fontSize: 24, fontFamily: "Inter_700Bold", color: DAL_COLORS.text },
  screenSub: { fontSize: 12, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary, marginTop: 2 },
  addBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: DAL_COLORS.accentBg, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: DAL_COLORS.accent + "33" },
  infoCard: { flexDirection: "row", alignItems: "flex-start", gap: 8, backgroundColor: DAL_COLORS.accentBg, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: DAL_COLORS.accent + "22", marginBottom: 4 },
  infoText: { fontSize: 12, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary, flex: 1, lineHeight: 18 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 40 },
  emptyTitle: { fontSize: 18, fontFamily: "Inter_600SemiBold", color: DAL_COLORS.text },
  emptySub: { fontSize: 14, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary, textAlign: "center" },
  emptyBtn: { backgroundColor: DAL_COLORS.accentBg, borderRadius: 12, paddingHorizontal: 24, paddingVertical: 12, borderWidth: 1, borderColor: DAL_COLORS.accent + "44", marginTop: 8 },
  emptyBtnText: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: DAL_COLORS.accent },
  nomineeCard: { backgroundColor: DAL_COLORS.card, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: DAL_COLORS.cardBorder, borderLeftWidth: 3 },
  nomineeHeader: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  nomineeAvatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  nomineeInitials: { fontSize: 16, fontFamily: "Inter_700Bold" },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  nomineeName: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: DAL_COLORS.text },
  emergencyBadge: { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: DAL_COLORS.dangerBg, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  emergencyText: { fontSize: 9, fontFamily: "Inter_600SemiBold", color: DAL_COLORS.danger },
  nomineeRelation: { fontSize: 12, fontFamily: "Inter_500Medium", color: DAL_COLORS.textSecondary, marginTop: 1 },
  nomineeContact: { fontSize: 12, fontFamily: "Inter_400Regular", color: DAL_COLORS.textMuted, marginTop: 1 },
  nomineeActions: { gap: 4 },
  actionBtn: { padding: 6 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 20, paddingTop: 24, borderBottomWidth: 1, borderBottomColor: DAL_COLORS.border },
  modalTitle: { fontSize: 18, fontFamily: "Inter_700Bold", color: DAL_COLORS.text },
  inputGroup: { gap: 6 },
  inputLabel: { fontSize: 13, fontFamily: "Inter_500Medium", color: DAL_COLORS.textSecondary },
  textInput: { backgroundColor: DAL_COLORS.card, borderRadius: 12, borderWidth: 1, borderColor: DAL_COLORS.border, padding: 14, fontSize: 14, fontFamily: "Inter_400Regular", color: DAL_COLORS.text, height: 48 },
  pickerBtn: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: DAL_COLORS.card, borderRadius: 12, borderWidth: 1, borderColor: DAL_COLORS.border, padding: 14, height: 48 },
  pickerText: { fontSize: 14, fontFamily: "Inter_400Regular", color: DAL_COLORS.text },
  pickerOptions: { backgroundColor: DAL_COLORS.surface, borderRadius: 12, borderWidth: 1, borderColor: DAL_COLORS.border, overflow: "hidden" },
  pickerOption: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 14, borderBottomWidth: 1, borderBottomColor: DAL_COLORS.border },
  pickerOptionActive: { backgroundColor: DAL_COLORS.accentBg },
  pickerOptionText: { fontSize: 14, fontFamily: "Inter_400Regular", color: DAL_COLORS.text },
  switchRow: { flexDirection: "row", alignItems: "center", backgroundColor: DAL_COLORS.card, borderRadius: 12, borderWidth: 1, borderColor: DAL_COLORS.border, padding: 14, gap: 12 },
  switchLabel: { fontSize: 14, fontFamily: "Inter_500Medium", color: DAL_COLORS.text },
  switchSub: { fontSize: 12, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary, marginTop: 2 },
  saveBtn: { backgroundColor: DAL_COLORS.accent, borderRadius: 12, paddingVertical: 15, alignItems: "center", marginTop: 8 },
  saveBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#000" },
});
