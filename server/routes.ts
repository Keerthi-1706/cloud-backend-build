import type { Express, Request, Response } from "express";
import { createServer, type Server } from "node:http";
import session from "express-session";
import connectPg from "connect-pg-simple";
import bcrypt from "bcryptjs";
import {
  createUser, getUserByEmail, getUserById, updateAliveCheck,
  updateInactivitySettings, saveOtp, verifyOtp,
  getNominees, createNominee, updateNominee, deleteNominee,
  getVaultItems, createVaultItem, updateVaultItem, deleteVaultItem,
  getSecurityModes, updateSecurityModes,
  addActivityLog, getActivityLogs,
  getVaultMedia, getVaultMediaFile, createVaultMedia, deleteVaultMedia,
  getNomineeByEmail, createNomineePortalSession, getNomineePortalSession,
  getNomineeOwnerVaultItems,
} from "./storage";

declare module "express-session" {
  interface SessionData {
    userId?: number;
  }
}

function generateOtp(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function requireAuth(req: Request, res: Response, next: () => void) {
  if (!req.session.userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  next();
}

export async function registerRoutes(app: Express): Promise<Server> {
  const PgSession = connectPg(session);

  app.use(
    session({
      store: new PgSession({ conString: process.env.DATABASE_URL }),
      secret: process.env.SESSION_SECRET || "dal-secret-key-2024",
      resave: false,
      saveUninitialized: false,
      cookie: {
        secure: false,
        httpOnly: true,
        maxAge: 30 * 24 * 60 * 60 * 1000,
        sameSite: "lax",
      },
    })
  );

  // Auth routes
  app.post("/api/auth/register", async (req, res) => {
    try {
      const { email, username, password } = req.body;
      if (!email || !username || !password) {
        return res.status(400).json({ message: "All fields are required" });
      }
      const existing = await getUserByEmail(email);
      if (existing) {
        return res.status(409).json({ message: "Email already registered" });
      }
      const user = await createUser(email, username, password);
      req.session.userId = user.id;
      await addActivityLog(user.id, "Account Created", req.headers["user-agent"] || "Unknown", req.ip || "");
      res.status(201).json({ user: { id: user.id, email: user.email, username: user.username, avatarInitials: user.avatarInitials } });
    } catch (err) {
      console.error("Register error:", err);
      res.status(500).json({ message: "Registration failed" });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        return res.status(400).json({ message: "Email and password required" });
      }
      const user = await getUserByEmail(email);
      if (!user) {
        return res.status(401).json({ message: "Invalid credentials" });
      }
      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) {
        return res.status(401).json({ message: "Invalid credentials" });
      }
      req.session.userId = user.id;
      await updateAliveCheck(user.id);
      await addActivityLog(user.id, "Login", req.headers["user-agent"] || "Unknown", req.ip || "");
      res.json({ user: { id: user.id, email: user.email, username: user.username, avatarInitials: user.avatarInitials } });
    } catch (err) {
      console.error("Login error:", err);
      res.status(500).json({ message: "Login failed" });
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy(() => {
      res.json({ message: "Logged out" });
    });
  });

  app.get("/api/auth/me", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    try {
      const user = await getUserById(req.session.userId);
      if (!user) return res.status(404).json({ message: "User not found" });
      res.json({ user });
    } catch (err) {
      res.status(500).json({ message: "Failed to get user" });
    }
  });

  // Alive check
  app.post("/api/alive", requireAuth as any, async (req, res) => {
    try {
      await updateAliveCheck(req.session.userId!);
      await addActivityLog(req.session.userId!, "Alive Check", req.headers["user-agent"] || "Unknown", req.ip || "");
      res.json({ message: "Alive check recorded", timestamp: new Date() });
    } catch (err) {
      res.status(500).json({ message: "Failed to record alive check" });
    }
  });

  // Inactivity settings
  app.put("/api/inactivity", requireAuth as any, async (req, res) => {
    try {
      const { threshold, enabled } = req.body;
      await updateInactivitySettings(req.session.userId!, threshold, enabled);
      res.json({ message: "Updated" });
    } catch (err) {
      res.status(500).json({ message: "Failed to update" });
    }
  });

  // OTP routes
  app.post("/api/otp/send", async (req, res) => {
    try {
      const { email, purpose } = req.body;
      const otp = generateOtp();
      await saveOtp(email, otp, purpose);
      console.log(`OTP for ${email} (${purpose}): ${otp}`);
      res.json({ message: "OTP sent", otp }); // In prod, send via email
    } catch (err) {
      res.status(500).json({ message: "Failed to send OTP" });
    }
  });

  app.post("/api/otp/verify", async (req, res) => {
    try {
      const { email, code, purpose } = req.body;
      const valid = await verifyOtp(email, code, purpose);
      if (!valid) return res.status(400).json({ message: "Invalid or expired OTP" });
      res.json({ message: "OTP verified" });
    } catch (err) {
      res.status(500).json({ message: "Failed to verify OTP" });
    }
  });

  // Nominees
  app.get("/api/nominees", requireAuth as any, async (req, res) => {
    try {
      const nominees = await getNominees(req.session.userId!);
      res.json(nominees);
    } catch (err) {
      res.status(500).json({ message: "Failed to get nominees" });
    }
  });

  app.post("/api/nominees", requireAuth as any, async (req, res) => {
    try {
      const nominee = await createNominee(req.session.userId!, req.body);
      res.status(201).json(nominee);
    } catch (err) {
      res.status(500).json({ message: "Failed to create nominee" });
    }
  });

  app.put("/api/nominees/:id", requireAuth as any, async (req, res) => {
    try {
      await updateNominee(parseInt(req.params.id), req.session.userId!, req.body);
      res.json({ message: "Updated" });
    } catch (err) {
      res.status(500).json({ message: "Failed to update nominee" });
    }
  });

  app.delete("/api/nominees/:id", requireAuth as any, async (req, res) => {
    try {
      await deleteNominee(parseInt(req.params.id), req.session.userId!);
      res.json({ message: "Deleted" });
    } catch (err) {
      res.status(500).json({ message: "Failed to delete nominee" });
    }
  });

  // Vault
  app.get("/api/vault", requireAuth as any, async (req, res) => {
    try {
      const type = req.query.type as string | undefined;
      const items = await getVaultItems(req.session.userId!, type);
      res.json(items);
    } catch (err) {
      res.status(500).json({ message: "Failed to get vault items" });
    }
  });

  app.post("/api/vault", requireAuth as any, async (req, res) => {
    try {
      const { type, title, encryptedData } = req.body;
      const item = await createVaultItem(req.session.userId!, type, title, encryptedData);
      res.status(201).json(item);
    } catch (err) {
      res.status(500).json({ message: "Failed to create vault item" });
    }
  });

  app.put("/api/vault/:id", requireAuth as any, async (req, res) => {
    try {
      const { title, encryptedData } = req.body;
      await updateVaultItem(parseInt(req.params.id), req.session.userId!, title, encryptedData);
      res.json({ message: "Updated" });
    } catch (err) {
      res.status(500).json({ message: "Failed to update vault item" });
    }
  });

  app.delete("/api/vault/:id", requireAuth as any, async (req, res) => {
    try {
      await deleteVaultItem(parseInt(req.params.id), req.session.userId!);
      res.json({ message: "Deleted" });
    } catch (err) {
      res.status(500).json({ message: "Failed to delete vault item" });
    }
  });

  // Security modes
  app.get("/api/security", requireAuth as any, async (req, res) => {
    try {
      const modes = await getSecurityModes(req.session.userId!);
      res.json(modes);
    } catch (err) {
      res.status(500).json({ message: "Failed to get security modes" });
    }
  });

  app.put("/api/security", requireAuth as any, async (req, res) => {
    try {
      await updateSecurityModes(req.session.userId!, req.body);
      res.json({ message: "Updated" });
    } catch (err) {
      res.status(500).json({ message: "Failed to update security modes" });
    }
  });

  // Activity logs
  app.get("/api/activity", requireAuth as any, async (req, res) => {
    try {
      const logs = await getActivityLogs(req.session.userId!);
      res.json(logs);
    } catch (err) {
      res.status(500).json({ message: "Failed to get activity logs" });
    }
  });

  // Vault media — list (no file_data, just metadata + thumbnail)
  app.get("/api/vault/media", requireAuth as any, async (req, res) => {
    try {
      const mediaType = req.query.mediaType as string | undefined;
      const items = await getVaultMedia(req.session.userId!, mediaType);
      res.json(items);
    } catch (err) {
      res.status(500).json({ message: "Failed to get media" });
    }
  });

  // Vault media — upload (base64 body, max ~50 MB JSON payload handled by express.json limit below)
  app.post("/api/vault/media", requireAuth as any, async (req, res) => {
    try {
      const { title, fileName, mimeType, fileSize, mediaType, fileData, thumbnailData } = req.body;
      if (!title || !fileData || !mediaType) {
        return res.status(400).json({ message: "title, fileData and mediaType are required" });
      }
      const item = await createVaultMedia(req.session.userId!, {
        title, fileName: fileName || "file", mimeType: mimeType || "application/octet-stream",
        fileSize: fileSize || 0, mediaType, fileData, thumbnailData,
      });
      res.status(201).json(item);
    } catch (err) {
      console.error("Media upload error:", err);
      res.status(500).json({ message: "Failed to upload media" });
    }
  });

  // Vault media — serve file data (returns base64 string)
  app.get("/api/vault/media/:id/file", requireAuth as any, async (req, res) => {
    try {
      const item = await getVaultMediaFile(parseInt(req.params.id), req.session.userId!);
      if (!item) return res.status(404).json({ message: "Not found" });
      // Send as data URI directly
      res.json({ dataUri: `data:${item.mimeType};base64,${item.fileData}`, mimeType: item.mimeType });
    } catch (err) {
      res.status(500).json({ message: "Failed to fetch file" });
    }
  });

  // Vault media — delete
  app.delete("/api/vault/media/:id", requireAuth as any, async (req, res) => {
    try {
      await deleteVaultMedia(parseInt(req.params.id), req.session.userId!);
      res.json({ message: "Deleted" });
    } catch (err) {
      res.status(500).json({ message: "Failed to delete media" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
