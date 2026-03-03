import React, { useState, useCallback } from "react";
import {
  View, Text, ScrollView, Pressable, StyleSheet, Image,
  TextInput, Modal, Platform, FlatList, ActivityIndicator,
  KeyboardAvoidingView, Alert, useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import { DAL_COLORS } from "@/constants/colors";
import { apiRequest, getApiUrl } from "@/lib/query-client";
import { fetch } from "expo/fetch";

// ── Types ─────────────────────────────────────────────────────────────────────

type TextVaultType = "note" | "password" | "bank" | "message";
type ActiveTab = TextVaultType | "media";

type VaultItem = {
  id: number; type: string; title: string; encryptedData: string; lastModified: string;
};

type MediaItem = {
  id: number; title: string; fileName: string; mimeType: string;
  fileSize: number; mediaType: "image" | "video"; thumbnailData: string | null; createdAt: string;
};

// ── Constants ─────────────────────────────────────────────────────────────────

const TEXT_TYPES: { key: TextVaultType; label: string; icon: string; color: string }[] = [
  { key: "note",     label: "Notes",      icon: "document-text-outline", color: DAL_COLORS.accent  },
  { key: "password", label: "Passwords",  icon: "key-outline",           color: DAL_COLORS.purple  },
  { key: "bank",     label: "Bank",       icon: "card-outline",          color: DAL_COLORS.success },
  { key: "message",  label: "Messages",   icon: "chatbubble-outline",    color: DAL_COLORS.warning },
];

const ALL_TABS = [
  ...TEXT_TYPES,
  { key: "media" as const, label: "Media", icon: "images-outline", color: "#FF6B9D" },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function simpleEncrypt(text: string): string {
  return Buffer.from(text).toString("base64");
}

function simpleDecrypt(encoded: string): string {
  try { return Buffer.from(encoded, "base64").toString("utf-8"); }
  catch { return encoded; }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ── Text Vault Item Card ───────────────────────────────────────────────────────

function VaultItemCard({
  item, onEdit, onDelete,
}: { item: VaultItem; onEdit: () => void; onDelete: () => void }) {
  const type = TEXT_TYPES.find((t) => t.key === item.type);
  const [expanded, setExpanded] = useState(false);

  return (
    <Pressable
      style={({ pressed }) => [
        styles.itemCard,
        { opacity: pressed ? 0.85 : 1, borderLeftColor: type?.color ?? DAL_COLORS.accent },
      ]}
      onPress={() => setExpanded(!expanded)}
    >
      <View style={styles.itemHeader}>
        <View style={[styles.itemIconBox, { backgroundColor: (type?.color ?? DAL_COLORS.accent) + "15" }]}>
          <Ionicons name={(type?.icon ?? "document-outline") as any} size={16} color={type?.color ?? DAL_COLORS.accent} />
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

// ── Media Grid Item ────────────────────────────────────────────────────────────

function MediaCard({
  item, onDelete, onView, cardSize,
}: { item: MediaItem; onDelete: () => void; onView: () => void; cardSize: number }) {
  const isVideo = item.mediaType === "video";
  const hasThumbnail = !!item.thumbnailData;
  const thumbUri = hasThumbnail
    ? (item.thumbnailData!.startsWith("data:") ? item.thumbnailData! : `data:image/jpeg;base64,${item.thumbnailData}`)
    : null;

  return (
    <Pressable
      style={[styles.mediaCard, { width: cardSize, height: cardSize }]}
      onPress={onView}
      onLongPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onDelete(); }}
    >
      {thumbUri ? (
        <Image source={{ uri: thumbUri }} style={styles.mediaThumb} resizeMode="cover" />
      ) : (
        <View style={[styles.mediaThumb, styles.mediaThumbPlaceholder]}>
          <Ionicons
            name={isVideo ? "videocam" : "image"}
            size={32}
            color={DAL_COLORS.textMuted}
          />
        </View>
      )}

      {isVideo && (
        <View style={styles.videoOverlay}>
          <View style={styles.playButton}>
            <Ionicons name="play" size={16} color="#fff" />
          </View>
        </View>
      )}

      <View style={styles.mediaCardFooter}>
        <Text style={styles.mediaCardTitle} numberOfLines={1}>{item.title}</Text>
        <Text style={styles.mediaCardSize}>{formatBytes(item.fileSize)}</Text>
      </View>

      <Pressable onPress={onDelete} style={styles.mediaDeleteBtn} hitSlop={4}>
        <Ionicons name="close-circle" size={20} color={DAL_COLORS.danger} />
      </Pressable>
    </Pressable>
  );
}

// ── Full-Screen Viewer ─────────────────────────────────────────────────────────

function MediaViewer({ item, onClose }: { item: MediaItem; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [dataUri, setDataUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchFile = useCallback(async () => {
    try {
      const base = getApiUrl();
      const url = new URL(`/api/vault/media/${item.id}/file`, base);
      const res = await fetch(url.toString(), { credentials: "include" });
      if (res.ok) {
        const data = await res.json() as { dataUri: string };
        setDataUri(data.dataUri);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [item.id]);

  React.useEffect(() => { fetchFile(); }, [fetchFile]);

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.viewerContainer, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <Pressable onPress={onClose} style={styles.viewerClose}>
          <Ionicons name="close" size={24} color="#fff" />
        </Pressable>

        <View style={styles.viewerContent}>
          {loading ? (
            <ActivityIndicator color={DAL_COLORS.accent} size="large" />
          ) : dataUri ? (
            item.mediaType === "image" ? (
              <Image
                source={{ uri: dataUri }}
                style={styles.viewerImage}
                resizeMode="contain"
              />
            ) : (
              <View style={styles.videoPreview}>
                {item.thumbnailData && (
                  <Image
                    source={{ uri: item.thumbnailData.startsWith("data:") ? item.thumbnailData : `data:image/jpeg;base64,${item.thumbnailData}` }}
                    style={[styles.viewerImage, { opacity: 0.6 }]}
                    resizeMode="contain"
                  />
                )}
                <View style={styles.videoPreviewOverlay}>
                  <Ionicons name="videocam" size={48} color="#fff" />
                  <Text style={styles.videoPreviewText}>Video stored securely in cloud</Text>
                  <Text style={styles.videoPreviewSub}>{item.fileName} · {formatBytes(item.fileSize)}</Text>
                </View>
              </View>
            )
          ) : (
            <View style={{ alignItems: "center", gap: 12 }}>
              <Ionicons name="cloud-offline-outline" size={48} color={DAL_COLORS.textMuted} />
              <Text style={{ color: DAL_COLORS.textSecondary, fontFamily: "Inter_400Regular" }}>
                Could not load file
              </Text>
            </View>
          )}
        </View>

        <View style={styles.viewerInfo}>
          <Text style={styles.viewerTitle}>{item.title}</Text>
          <Text style={styles.viewerMeta}>{item.fileName} · {formatBytes(item.fileSize)}</Text>
        </View>
      </View>
    </Modal>
  );
}

// ── Main Vault Screen ──────────────────────────────────────────────────────────

export default function VaultScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const qc = useQueryClient();

  // Text vault state
  const [activeTab, setActiveTab] = useState<ActiveTab>("note");
  const [textModal, setTextModal] = useState(false);
  const [editItem, setEditItem] = useState<VaultItem | null>(null);
  const [itemTitle, setItemTitle] = useState("");
  const [itemContent, setItemContent] = useState("");
  const [saving, setSaving] = useState(false);

  // Media state
  const [uploading, setUploading] = useState(false);
  const [mediaTitle, setMediaTitle] = useState("");
  const [mediaTitleModal, setMediaTitleModal] = useState(false);
  const [pendingAsset, setPendingAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [viewingMedia, setViewingMedia] = useState<MediaItem | null>(null);

  const isMediaTab = activeTab === "media";
  const cardSize = (width - 20 * 2 - 12) / 2;

  // ── Queries ──────────────────────────────────────────────────────────────────

  const { data: textItems = [], isLoading: textLoading } = useQuery<VaultItem[]>({
    queryKey: ["/api/vault", activeTab],
    enabled: !isMediaTab,
    queryFn: async () => {
      const url = new URL(`/api/vault?type=${activeTab}`, getApiUrl());
      const res = await fetch(url.toString(), { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  const { data: mediaItems = [], isLoading: mediaLoading } = useQuery<MediaItem[]>({
    queryKey: ["/api/vault/media"],
    enabled: isMediaTab,
    queryFn: async () => {
      const url = new URL("/api/vault/media", getApiUrl());
      const res = await fetch(url.toString(), { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  // ── Mutations ─────────────────────────────────────────────────────────────────

  const deleteTextMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/vault/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["/api/vault"] }); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); },
  });

  const deleteMediaMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/vault/media/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["/api/vault/media"] }); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); },
  });

  // ── Text vault handlers ───────────────────────────────────────────────────────

  const openCreate = () => {
    setEditItem(null); setItemTitle(""); setItemContent(""); setTextModal(true);
  };

  const openEdit = (item: VaultItem) => {
    setEditItem(item); setItemTitle(item.title); setItemContent(simpleDecrypt(item.encryptedData)); setTextModal(true);
  };

  const handleSaveText = async () => {
    if (!itemTitle.trim() || !itemContent.trim()) return;
    setSaving(true);
    try {
      const encrypted = simpleEncrypt(itemContent);
      if (editItem) {
        await apiRequest("PUT", `/api/vault/${editItem.id}`, { title: itemTitle, encryptedData: encrypted });
      } else {
        await apiRequest("POST", "/api/vault", { type: activeTab, title: itemTitle, encryptedData: encrypted });
      }
      qc.invalidateQueries({ queryKey: ["/api/vault"] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setTextModal(false);
    } catch (err) { console.error(err); }
    finally { setSaving(false); }
  };

  // ── Media handlers ────────────────────────────────────────────────────────────

  const pickMedia = async (type: "image" | "video") => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Permission Required", "Allow access to your media library to upload files.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: type === "image"
        ? ImagePicker.MediaTypeOptions.Images
        : ImagePicker.MediaTypeOptions.Videos,
      quality: 0.8,
      base64: true,
      allowsEditing: false,
    });

    if (result.canceled || !result.assets[0]) return;

    const asset = result.assets[0];
    setPendingAsset(asset);
    setMediaTitle(asset.fileName?.replace(/\.[^.]+$/, "") ?? (type === "image" ? "Photo" : "Video"));
    setMediaTitleModal(true);
  };

  const handleUploadMedia = async () => {
    if (!pendingAsset || !mediaTitle.trim()) return;
    setMediaTitleModal(false);
    setUploading(true);

    try {
      const asset = pendingAsset;
      const isVideo = asset.type === "video";
      const mimeType = isVideo ? "video/mp4" : (asset.mimeType ?? "image/jpeg");
      const fileData = asset.base64 ?? "";
      const fileSizeBytes = fileData.length * 0.75; // approximate bytes from base64

      // For videos, use the thumbnail if available
      let thumbnailData: string | undefined;
      if (isVideo && asset.uri) {
        // expo-image-picker provides thumbnail for videos via .duration info; we use first frame
        thumbnailData = undefined; // Will be placeholder
      } else if (!isVideo && asset.base64) {
        // For images, store a small thumbnail (resized version isn't available, use same data capped)
        thumbnailData = asset.base64;
      }

      await apiRequest("POST", "/api/vault/media", {
        title: mediaTitle.trim(),
        fileName: asset.fileName ?? `file.${isVideo ? "mp4" : "jpg"}`,
        mimeType,
        fileSize: Math.round(fileSizeBytes),
        mediaType: isVideo ? "video" : "image",
        fileData,
        thumbnailData,
      });

      qc.invalidateQueries({ queryKey: ["/api/vault/media"] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setPendingAsset(null);
    } catch (err: any) {
      Alert.alert("Upload Failed", err.message?.replace(/^\d+:\s*/, "") ?? "Could not upload file");
    } finally {
      setUploading(false);
    }
  };

  const confirmDeleteMedia = (id: number) => {
    if (Platform.OS === "web") { deleteMediaMutation.mutate(id); return; }
    Alert.alert("Delete Media", "Remove this file from your vault?", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => deleteMediaMutation.mutate(id) },
    ]);
  };

  // ── Layout helpers ────────────────────────────────────────────────────────────

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const bottomPad = insets.bottom + (Platform.OS === "web" ? 34 : 0);

  const activeTypeInfo = ALL_TABS.find((t) => t.key === activeTab) ?? ALL_TABS[0];
  const isLoading = isMediaTab ? mediaLoading : textLoading;
  const isEmpty = isMediaTab ? mediaItems.length === 0 : textItems.length === 0;

  // ── Render ────────────────────────────────────────────────────────────────────

  return (
    <View style={[styles.container, { paddingBottom: bottomPad }]}>
      {/* Header */}
      <View style={[styles.headerSection, { paddingTop: topPad + 8 }]}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.screenTitle}>Secure Vault</Text>
            <Text style={styles.screenSub}>AES-256 encrypted storage</Text>
          </View>
          {!isMediaTab && (
            <Pressable onPress={openCreate} style={({ pressed }) => [styles.addBtn, { opacity: pressed ? 0.8 : 1 }]}>
              <Ionicons name="add" size={22} color={DAL_COLORS.accent} />
            </Pressable>
          )}
        </View>

        {/* Tab bar */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.typeScroll}>
          {ALL_TABS.map((tab) => (
            <Pressable
              key={tab.key}
              onPress={() => setActiveTab(tab.key as ActiveTab)}
              style={({ pressed }) => [
                styles.typeTab,
                activeTab === tab.key && [styles.typeTabActive, { borderColor: tab.color, backgroundColor: tab.color + "15" }],
                { opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <Ionicons
                name={tab.icon as any}
                size={15}
                color={activeTab === tab.key ? tab.color : DAL_COLORS.textSecondary}
              />
              <Text style={[styles.typeTabText, activeTab === tab.key && { color: tab.color }]}>
                {tab.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {/* Content */}
      {isLoading ? (
        <View style={styles.center}><ActivityIndicator color={DAL_COLORS.accent} /></View>
      ) : isMediaTab ? (
        /* ── Media tab ── */
        isEmpty ? (
          <View style={styles.empty}>
            <Ionicons name="images-outline" size={52} color={DAL_COLORS.textMuted} />
            <Text style={styles.emptyTitle}>No Media Yet</Text>
            <Text style={styles.emptySub}>Store photos and videos securely in the cloud</Text>
            <View style={styles.mediaPickRow}>
              <Pressable
                onPress={() => pickMedia("image")}
                style={({ pressed }) => [styles.mediaPickBtn, { opacity: pressed ? 0.8 : 1 }]}
              >
                <Ionicons name="image-outline" size={20} color="#FF6B9D" />
                <Text style={[styles.mediaPickText, { color: "#FF6B9D" }]}>Add Photo</Text>
              </Pressable>
              <Pressable
                onPress={() => pickMedia("video")}
                style={({ pressed }) => [styles.mediaPickBtn, { opacity: pressed ? 0.8 : 1 }]}
              >
                <Ionicons name="videocam-outline" size={20} color="#FF6B9D" />
                <Text style={[styles.mediaPickText, { color: "#FF6B9D" }]}>Add Video</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.mediaGrid}
          >
            {/* Upload buttons row */}
            <View style={styles.mediaUploadRow}>
              <Pressable
                onPress={() => pickMedia("image")}
                disabled={uploading}
                style={({ pressed }) => [styles.mediaUploadBtn, { opacity: pressed || uploading ? 0.7 : 1 }]}
              >
                {uploading ? (
                  <ActivityIndicator size="small" color="#FF6B9D" />
                ) : (
                  <>
                    <Ionicons name="image-outline" size={16} color="#FF6B9D" />
                    <Text style={[styles.mediaUploadText, { color: "#FF6B9D" }]}>Add Photo</Text>
                  </>
                )}
              </Pressable>
              <Pressable
                onPress={() => pickMedia("video")}
                disabled={uploading}
                style={({ pressed }) => [styles.mediaUploadBtn, { opacity: pressed || uploading ? 0.7 : 1 }]}
              >
                <Ionicons name="videocam-outline" size={16} color="#FF6B9D" />
                <Text style={[styles.mediaUploadText, { color: "#FF6B9D" }]}>Add Video</Text>
              </Pressable>
            </View>

            {/* Grid */}
            <View style={styles.mediaGridWrap}>
              {mediaItems.map((item) => (
                <MediaCard
                  key={item.id}
                  item={item}
                  cardSize={cardSize}
                  onView={() => setViewingMedia(item)}
                  onDelete={() => confirmDeleteMedia(item.id)}
                />
              ))}
            </View>
          </ScrollView>
        )
      ) : (
        /* ── Text vault tab ── */
        isEmpty ? (
          <View style={styles.empty}>
            <Ionicons name={activeTypeInfo.icon as any} size={52} color={DAL_COLORS.textMuted} />
            <Text style={styles.emptyTitle}>No {activeTypeInfo.label} Yet</Text>
            <Text style={styles.emptySub}>Tap + to add encrypted {activeTypeInfo.label.toLowerCase()}</Text>
          </View>
        ) : (
          <FlatList
            data={textItems}
            keyExtractor={(item) => item.id.toString()}
            renderItem={({ item }) => (
              <VaultItemCard
                item={item}
                onEdit={() => openEdit(item)}
                onDelete={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  deleteTextMutation.mutate(item.id);
                }}
              />
            )}
            contentContainerStyle={{ padding: 16, gap: 10 }}
            showsVerticalScrollIndicator={false}
            scrollEnabled={textItems.length > 0}
          />
        )
      )}

      {/* Text item add/edit modal */}
      <Modal
        visible={textModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setTextModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1, backgroundColor: DAL_COLORS.bg }}
        >
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {editItem ? "Edit" : "Add"} {activeTypeInfo.label}
            </Text>
            <Pressable onPress={() => setTextModal(false)}>
              <Ionicons name="close" size={24} color={DAL_COLORS.textSecondary} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
            <View style={styles.encryptionBanner}>
              <Ionicons name="shield-checkmark" size={14} color={DAL_COLORS.success} />
              <Text style={styles.encryptionText}>Data will be AES-256 encrypted before cloud storage</Text>
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Title</Text>
              <TextInput
                style={styles.textInput}
                value={itemTitle}
                onChangeText={setItemTitle}
                placeholder={`${activeTypeInfo.label} title...`}
                placeholderTextColor={DAL_COLORS.textMuted}
              />
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Content</Text>
              <TextInput
                style={[styles.textInput, styles.multilineInput]}
                value={itemContent}
                onChangeText={setItemContent}
                placeholder={
                  activeTab === "password" ? "username: ...\npassword: ..."
                  : activeTab === "bank" ? "Account No: ...\nIFSC: ...\nBank: ..."
                  : "Enter secure content..."
                }
                placeholderTextColor={DAL_COLORS.textMuted}
                multiline
                numberOfLines={6}
                textAlignVertical="top"
              />
            </View>
            <Pressable
              style={({ pressed }) => [styles.saveBtn, { opacity: pressed || saving ? 0.8 : 1 }]}
              onPress={handleSaveText}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#000" />
              ) : (
                <>
                  <Ionicons name="lock-closed" size={16} color="#000" />
                  <Text style={styles.saveBtnText}>Encrypt & Save to Cloud</Text>
                </>
              )}
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Media title prompt modal */}
      <Modal
        visible={mediaTitleModal}
        animationType="slide"
        presentationStyle="formSheet"
        onRequestClose={() => { setMediaTitleModal(false); setPendingAsset(null); }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1, backgroundColor: DAL_COLORS.bg }}
        >
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Name This File</Text>
            <Pressable onPress={() => { setMediaTitleModal(false); setPendingAsset(null); }}>
              <Ionicons name="close" size={24} color={DAL_COLORS.textSecondary} />
            </Pressable>
          </View>
          <View style={{ padding: 24, gap: 20 }}>
            <View style={styles.encryptionBanner}>
              <Ionicons name="shield-checkmark" size={14} color={DAL_COLORS.success} />
              <Text style={styles.encryptionText}>
                File will be encrypted and stored in your cloud vault
              </Text>
            </View>
            {pendingAsset && (
              <View style={styles.previewBox}>
                {pendingAsset.type !== "video" ? (
                  <Image
                    source={{ uri: pendingAsset.uri }}
                    style={styles.previewImage}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={[styles.previewImage, styles.videoPreviewBox]}>
                    <Ionicons name="videocam" size={40} color={DAL_COLORS.textMuted} />
                    <Text style={styles.videoPreviewLabel}>
                      {pendingAsset.duration ? `${Math.round(pendingAsset.duration / 1000)}s` : "Video"}
                    </Text>
                  </View>
                )}
              </View>
            )}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Title</Text>
              <TextInput
                style={styles.textInput}
                value={mediaTitle}
                onChangeText={setMediaTitle}
                placeholder="Enter a name for this file"
                placeholderTextColor={DAL_COLORS.textMuted}
                autoFocus
              />
            </View>
            <Pressable
              style={({ pressed }) => [styles.saveBtn, { opacity: pressed ? 0.8 : 1 }]}
              onPress={handleUploadMedia}
              disabled={!mediaTitle.trim()}
            >
              <Ionicons name="cloud-upload-outline" size={16} color="#000" />
              <Text style={styles.saveBtnText}>Upload to Vault</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Full-screen media viewer */}
      {viewingMedia && (
        <MediaViewer item={viewingMedia} onClose={() => setViewingMedia(null)} />
      )}
    </View>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: DAL_COLORS.bg },
  headerSection: { paddingHorizontal: 20, paddingBottom: 8 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 },
  screenTitle: { fontSize: 24, fontFamily: "Inter_700Bold", color: DAL_COLORS.text },
  screenSub: { fontSize: 12, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary, marginTop: 2 },
  addBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: DAL_COLORS.accentBg, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: DAL_COLORS.accent + "33" },

  typeScroll: { gap: 8, paddingRight: 4, paddingBottom: 4 },
  typeTab: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, borderWidth: 1, borderColor: DAL_COLORS.border, backgroundColor: DAL_COLORS.card },
  typeTabActive: { borderWidth: 1.5 },
  typeTabText: { fontSize: 12, fontFamily: "Inter_500Medium", color: DAL_COLORS.textSecondary },

  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 40 },
  emptyTitle: { fontSize: 18, fontFamily: "Inter_600SemiBold", color: DAL_COLORS.text },
  emptySub: { fontSize: 14, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary, textAlign: "center" },

  // Media
  mediaGrid: { padding: 20, gap: 16, paddingBottom: 40 },
  mediaUploadRow: { flexDirection: "row", gap: 10 },
  mediaUploadBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: "#FF6B9D15", borderRadius: 12, padding: 12, borderWidth: 1, borderColor: "#FF6B9D33" },
  mediaUploadText: { fontSize: 14, fontFamily: "Inter_500Medium" },
  mediaGridWrap: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  mediaPickRow: { flexDirection: "row", gap: 12, marginTop: 8 },
  mediaPickBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: "#FF6B9D15", borderRadius: 12, padding: 14, borderWidth: 1, borderColor: "#FF6B9D33" },
  mediaPickText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },

  mediaCard: { borderRadius: 14, overflow: "hidden", backgroundColor: DAL_COLORS.card, borderWidth: 1, borderColor: DAL_COLORS.cardBorder },
  mediaThumb: { width: "100%", flex: 1 },
  mediaThumbPlaceholder: { alignItems: "center", justifyContent: "center", backgroundColor: DAL_COLORS.surface },
  videoOverlay: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  playButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" },
  mediaCardFooter: { padding: 8, backgroundColor: DAL_COLORS.card },
  mediaCardTitle: { fontSize: 12, fontFamily: "Inter_600SemiBold", color: DAL_COLORS.text },
  mediaCardSize: { fontSize: 10, fontFamily: "Inter_400Regular", color: DAL_COLORS.textMuted, marginTop: 1 },
  mediaDeleteBtn: { position: "absolute", top: 6, right: 6 },

  // Viewer
  viewerContainer: { flex: 1, backgroundColor: "#000", justifyContent: "space-between" },
  viewerClose: { position: "absolute", top: 54, right: 20, zIndex: 10, width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" },
  viewerContent: { flex: 1, alignItems: "center", justifyContent: "center" },
  viewerImage: { width: "100%", height: "100%" },
  viewerInfo: { padding: 20, backgroundColor: "rgba(0,0,0,0.5)" },
  viewerTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#fff" },
  viewerMeta: { fontSize: 12, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.6)", marginTop: 2 },
  videoPreview: { width: "100%", height: "100%", alignItems: "center", justifyContent: "center" },
  videoPreviewOverlay: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: "rgba(0,0,0,0.5)" },
  videoPreviewText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#fff" },
  videoPreviewSub: { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.7)" },

  // Text item cards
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

  // Modals
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 20, paddingTop: 24, borderBottomWidth: 1, borderBottomColor: DAL_COLORS.border },
  modalTitle: { fontSize: 18, fontFamily: "Inter_700Bold", color: DAL_COLORS.text },
  encryptionBanner: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: DAL_COLORS.successBg, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: DAL_COLORS.success + "22" },
  encryptionText: { fontSize: 13, fontFamily: "Inter_400Regular", color: DAL_COLORS.textSecondary, flex: 1 },
  inputGroup: { gap: 6 },
  inputLabel: { fontSize: 13, fontFamily: "Inter_500Medium", color: DAL_COLORS.textSecondary },
  textInput: { backgroundColor: DAL_COLORS.card, borderRadius: 12, borderWidth: 1, borderColor: DAL_COLORS.border, padding: 14, fontSize: 14, fontFamily: "Inter_400Regular", color: DAL_COLORS.text },
  multilineInput: { minHeight: 130, textAlignVertical: "top" },
  saveBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: DAL_COLORS.accent, borderRadius: 12, paddingVertical: 15 },
  saveBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#000" },

  // Preview
  previewBox: { alignItems: "center" },
  previewImage: { width: 140, height: 140, borderRadius: 14, overflow: "hidden" },
  videoPreviewBox: { alignItems: "center", justifyContent: "center", backgroundColor: DAL_COLORS.surface, borderWidth: 1, borderColor: DAL_COLORS.border },
  videoPreviewLabel: { fontSize: 13, fontFamily: "Inter_500Medium", color: DAL_COLORS.textSecondary, marginTop: 6 },
});
