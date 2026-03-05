import { Pool } from "pg";
import bcrypt from "bcryptjs";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export type User = {
  id: number;
  email: string;
  username: string;
  avatarInitials: string;
  isVerified: boolean;
  lastAliveCheck: Date;
  inactivityThreshold: string;
  inactivityEnabled: boolean;
  createdAt: Date;
};

export type Nominee = {
  id: number;
  userId: number;
  name: string;
  email: string;
  phone: string;
  relationship: string;
  emergencyContact: boolean;
  isVerified: boolean;
  createdAt: Date;
};

export type VaultItem = {
  id: number;
  userId: number;
  type: string;
  title: string;
  encryptedData: string;
  lastModified: Date;
  createdAt: Date;
};

export type SecurityModes = {
  theftDetection: boolean;
  forgottenPinRecovery: boolean;
  distressMode: boolean;
  twoFactorEnabled: boolean;
};

export type ActivityLog = {
  id: number;
  userId: number;
  action: string;
  device: string;
  ipAddress: string;
  createdAt: Date;
};

function mapUser(row: Record<string, unknown>): User {
  return {
    id: row.id as number,
    email: row.email as string,
    username: row.username as string,
    avatarInitials: row.avatar_initials as string,
    isVerified: row.is_verified as boolean,
    lastAliveCheck: row.last_alive_check as Date,
    inactivityThreshold: row.inactivity_threshold as string,
    inactivityEnabled: row.inactivity_enabled as boolean,
    createdAt: row.created_at as Date,
  };
}

export async function createUser(
  email: string,
  username: string,
  password: string
): Promise<User> {
  const passwordHash = await bcrypt.hash(password, 12);
  const initials = username
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const result = await pool.query(
    `INSERT INTO users (email, username, password_hash, avatar_initials, is_verified)
     VALUES ($1, $2, $3, $4, true) RETURNING *`,
    [email, username, passwordHash, initials]
  );

  await pool.query(
    `INSERT INTO security_modes (user_id) VALUES ($1) ON CONFLICT DO NOTHING`,
    [result.rows[0].id]
  );

  return mapUser(result.rows[0]);
}

export async function getUserByEmail(
  email: string
): Promise<(User & { passwordHash: string }) | null> {
  const result = await pool.query(`SELECT * FROM users WHERE email = $1`, [email]);
  if (!result.rows[0]) return null;
  return { ...mapUser(result.rows[0]), passwordHash: result.rows[0].password_hash };
}

export async function getUserById(id: number): Promise<User | null> {
  const result = await pool.query(`SELECT * FROM users WHERE id = $1`, [id]);
  if (!result.rows[0]) return null;
  return mapUser(result.rows[0]);
}

export async function updateAliveCheck(userId: number): Promise<void> {
  await pool.query(`UPDATE users SET last_alive_check = NOW() WHERE id = $1`, [userId]);
}

export async function updateInactivitySettings(
  userId: number,
  threshold: string,
  enabled: boolean
): Promise<void> {
  await pool.query(
    `UPDATE users SET inactivity_threshold = $1, inactivity_enabled = $2, updated_at = NOW() WHERE id = $3`,
    [threshold, enabled, userId]
  );
}

export async function saveOtp(email: string, code: string, purpose: string): Promise<void> {
  await pool.query(`DELETE FROM otp_codes WHERE email = $1 AND purpose = $2`, [email, purpose]);
  await pool.query(
    `INSERT INTO otp_codes (email, code, purpose, expires_at) VALUES ($1, $2, $3, NOW() + INTERVAL '10 minutes')`,
    [email, code, purpose]
  );
}

export async function verifyOtp(
  email: string,
  code: string,
  purpose: string
): Promise<boolean> {
  const result = await pool.query(
    `SELECT * FROM otp_codes WHERE email=$1 AND code=$2 AND purpose=$3 AND expires_at>NOW() AND used=false`,
    [email, code, purpose]
  );
  if (!result.rows[0]) return false;
  await pool.query(`UPDATE otp_codes SET used=true WHERE id=$1`, [result.rows[0].id]);
  return true;
}

export async function getNominees(userId: number): Promise<Nominee[]> {
  const result = await pool.query(
    `SELECT * FROM nominees WHERE user_id=$1 ORDER BY created_at DESC`,
    [userId]
  );
  return result.rows.map((r) => ({
    id: r.id, userId: r.user_id, name: r.name, email: r.email,
    phone: r.phone || "", relationship: r.relationship,
    emergencyContact: r.emergency_contact, isVerified: r.is_verified, createdAt: r.created_at,
  }));
}

export async function createNominee(
  userId: number,
  data: { name: string; email: string; phone: string; relationship: string; emergencyContact: boolean }
): Promise<Nominee> {
  const result = await pool.query(
    `INSERT INTO nominees (user_id, name, email, phone, relationship, emergency_contact) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [userId, data.name, data.email, data.phone, data.relationship, data.emergencyContact]
  );
  const r = result.rows[0];
  return {
    id: r.id, userId: r.user_id, name: r.name, email: r.email,
    phone: r.phone || "", relationship: r.relationship,
    emergencyContact: r.emergency_contact, isVerified: r.is_verified, createdAt: r.created_at,
  };
}

export async function updateNominee(
  id: number,
  userId: number,
  data: { name: string; email: string; phone: string; relationship: string; emergencyContact: boolean }
): Promise<void> {
  await pool.query(
    `UPDATE nominees SET name=$1,email=$2,phone=$3,relationship=$4,emergency_contact=$5,updated_at=NOW() WHERE id=$6 AND user_id=$7`,
    [data.name, data.email, data.phone, data.relationship, data.emergencyContact, id, userId]
  );
}

export async function deleteNominee(id: number, userId: number): Promise<void> {
  await pool.query(`DELETE FROM nominees WHERE id=$1 AND user_id=$2`, [id, userId]);
}

export async function getVaultItems(userId: number, type?: string): Promise<VaultItem[]> {
  let query = `SELECT * FROM vault_items WHERE user_id=$1`;
  const params: unknown[] = [userId];
  if (type) { query += ` AND type=$2`; params.push(type); }
  query += ` ORDER BY last_modified DESC`;
  const result = await pool.query(query, params);
  return result.rows.map((r) => ({
    id: r.id, userId: r.user_id, type: r.type,
    title: r.title, encryptedData: r.encrypted_data,
    lastModified: r.last_modified, createdAt: r.created_at,
  }));
}

export async function createVaultItem(
  userId: number, type: string, title: string, encryptedData: string
): Promise<VaultItem> {
  const result = await pool.query(
    `INSERT INTO vault_items (user_id,type,title,encrypted_data) VALUES ($1,$2,$3,$4) RETURNING *`,
    [userId, type, title, encryptedData]
  );
  const r = result.rows[0];
  return { id: r.id, userId: r.user_id, type: r.type, title: r.title, encryptedData: r.encrypted_data, lastModified: r.last_modified, createdAt: r.created_at };
}

export async function updateVaultItem(
  id: number, userId: number, title: string, encryptedData: string
): Promise<void> {
  await pool.query(
    `UPDATE vault_items SET title=$1,encrypted_data=$2,last_modified=NOW() WHERE id=$3 AND user_id=$4`,
    [title, encryptedData, id, userId]
  );
}

export async function deleteVaultItem(id: number, userId: number): Promise<void> {
  await pool.query(`DELETE FROM vault_items WHERE id=$1 AND user_id=$2`, [id, userId]);
}

export async function getSecurityModes(userId: number): Promise<SecurityModes> {
  const result = await pool.query(`SELECT * FROM security_modes WHERE user_id=$1`, [userId]);
  if (!result.rows[0]) {
    await pool.query(`INSERT INTO security_modes (user_id) VALUES ($1)`, [userId]);
    return { theftDetection: false, forgottenPinRecovery: false, distressMode: false, twoFactorEnabled: false };
  }
  const r = result.rows[0];
  return {
    theftDetection: r.theft_detection, forgottenPinRecovery: r.forgotten_pin_recovery,
    distressMode: r.distress_mode, twoFactorEnabled: r.two_factor_enabled,
  };
}

export async function updateSecurityModes(userId: number, modes: Partial<SecurityModes>): Promise<void> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let idx = 1;
  if (modes.theftDetection !== undefined) { fields.push(`theft_detection=$${idx++}`); values.push(modes.theftDetection); }
  if (modes.forgottenPinRecovery !== undefined) { fields.push(`forgotten_pin_recovery=$${idx++}`); values.push(modes.forgottenPinRecovery); }
  if (modes.distressMode !== undefined) { fields.push(`distress_mode=$${idx++}`); values.push(modes.distressMode); }
  if (modes.twoFactorEnabled !== undefined) { fields.push(`two_factor_enabled=$${idx++}`); values.push(modes.twoFactorEnabled); }
  if (fields.length === 0) return;
  fields.push(`updated_at=NOW()`);
  values.push(userId);
  await pool.query(`UPDATE security_modes SET ${fields.join(",")} WHERE user_id=$${idx}`, values);
}

export async function addActivityLog(userId: number, action: string, device: string, ip: string): Promise<void> {
  await pool.query(
    `INSERT INTO activity_logs (user_id,action,device,ip_address) VALUES ($1,$2,$3,$4)`,
    [userId, action, device, ip]
  );
}

export async function getActivityLogs(userId: number): Promise<ActivityLog[]> {
  const result = await pool.query(
    `SELECT * FROM activity_logs WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50`,
    [userId]
  );
  return result.rows.map((r) => ({
    id: r.id, userId: r.user_id, action: r.action,
    device: r.device, ipAddress: r.ip_address, createdAt: r.created_at,
  }));
}

// ── Nominee Portal ────────────────────────────────────────────────────────────

export type NomineePortalSession = {
  token: string;
  nomineeId: number;
  nomineeName: string;
  nomineeEmail: string;
  ownerId: number;
  ownerUsername: string;
  ownerEmail: string;
  ownerLastAliveCheck: Date;
  ownerInactivityThreshold: string;
  ownerInactivityEnabled: boolean;
};

export async function getNomineeByEmail(
  email: string
): Promise<{ nomineeId: number; userId: number; name: string } | null> {
  const result = await pool.query(
    `SELECT id, user_id, name FROM nominees WHERE LOWER(email)=LOWER($1) LIMIT 1`,
    [email]
  );
  if (!result.rows[0]) return null;
  return { nomineeId: result.rows[0].id, userId: result.rows[0].user_id, name: result.rows[0].name };
}

export async function createNomineePortalSession(nomineeId: number): Promise<string> {
  const token = Array.from({ length: 64 }, () =>
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(Math.random() * 62)]
  ).join("");
  await pool.query(`DELETE FROM nominee_portal_sessions WHERE nominee_id=$1`, [nomineeId]);
  await pool.query(
    `INSERT INTO nominee_portal_sessions (nominee_id, token, expires_at) VALUES ($1,$2,NOW()+INTERVAL '24 hours')`,
    [nomineeId, token]
  );
  return token;
}

export async function getNomineePortalSession(token: string): Promise<NomineePortalSession | null> {
  const result = await pool.query(
    `SELECT s.token, s.nominee_id,
            n.name AS nominee_name, n.email AS nominee_email,
            u.id AS owner_id, u.username AS owner_username, u.email AS owner_email,
            u.last_alive_check, u.inactivity_threshold, u.inactivity_enabled
     FROM nominee_portal_sessions s
     JOIN nominees n ON n.id = s.nominee_id
     JOIN users u ON u.id = n.user_id
     WHERE s.token=$1 AND s.expires_at>NOW()`,
    [token]
  );
  if (!result.rows[0]) return null;
  const r = result.rows[0];
  return {
    token: r.token, nomineeId: r.nominee_id,
    nomineeName: r.nominee_name, nomineeEmail: r.nominee_email,
    ownerId: r.owner_id, ownerUsername: r.owner_username, ownerEmail: r.owner_email,
    ownerLastAliveCheck: r.last_alive_check,
    ownerInactivityThreshold: r.inactivity_threshold,
    ownerInactivityEnabled: r.inactivity_enabled,
  };
}

export async function getNomineeOwnerVaultItems(userId: number): Promise<VaultItem[]> {
  const result = await pool.query(
    `SELECT * FROM vault_items WHERE user_id=$1 ORDER BY last_modified DESC`,
    [userId]
  );
  return result.rows.map((r) => ({
    id: r.id, userId: r.user_id, type: r.type, title: r.title,
    encryptedData: r.encrypted_data, lastModified: r.last_modified, createdAt: r.created_at,
  }));
}

// ── Vault Media ──────────────────────────────────────────────────────────────

export type VaultMedia = {
  id: number;
  userId: number;
  title: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  mediaType: "image" | "video";
  fileData: string;
  thumbnailData: string | null;
  createdAt: Date;
};

function mapMedia(r: Record<string, unknown>): VaultMedia {
  return {
    id: r.id as number,
    userId: r.user_id as number,
    title: r.title as string,
    fileName: r.file_name as string,
    mimeType: r.mime_type as string,
    fileSize: r.file_size as number,
    mediaType: r.media_type as "image" | "video",
    fileData: r.file_data as string,
    thumbnailData: r.thumbnail_data as string | null,
    createdAt: r.created_at as Date,
  };
}

export async function getVaultMedia(userId: number, mediaType?: string): Promise<Omit<VaultMedia, "fileData">[]> {
  let query = `SELECT id, user_id, title, file_name, mime_type, file_size, media_type, thumbnail_data, created_at FROM vault_media WHERE user_id=$1`;
  const params: unknown[] = [userId];
  if (mediaType) { query += ` AND media_type=$2`; params.push(mediaType); }
  query += ` ORDER BY created_at DESC`;
  const result = await pool.query(query, params);
  return result.rows.map((r) => ({ ...mapMedia({ ...r, file_data: "" }), fileData: "" }));
}

export async function getVaultMediaFile(id: number, userId: number): Promise<VaultMedia | null> {
  const result = await pool.query(
    `SELECT * FROM vault_media WHERE id=$1 AND user_id=$2`,
    [id, userId]
  );
  if (!result.rows[0]) return null;
  return mapMedia(result.rows[0]);
}

export async function createVaultMedia(
  userId: number,
  data: {
    title: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
    mediaType: string;
    fileData: string;
    thumbnailData?: string;
  }
): Promise<Omit<VaultMedia, "fileData">> {
  const result = await pool.query(
    `INSERT INTO vault_media (user_id, title, file_name, mime_type, file_size, media_type, file_data, thumbnail_data)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id, user_id, title, file_name, mime_type, file_size, media_type, thumbnail_data, created_at`,
    [userId, data.title, data.fileName, data.mimeType, data.fileSize, data.mediaType, data.fileData, data.thumbnailData || null]
  );
  return { ...mapMedia({ ...result.rows[0], file_data: "" }), fileData: "" };
}

export async function deleteVaultMedia(id: number, userId: number): Promise<void> {
  await pool.query(`DELETE FROM vault_media WHERE id=$1 AND user_id=$2`, [id, userId]);
}

