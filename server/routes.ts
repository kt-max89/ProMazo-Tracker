import type { Express } from "express";
import { createServer, type Server } from "http";
import passport from "passport";
import bcrypt from "bcrypt";
import multer from "multer";
import { storage } from "./storage";
import { registerLive, removeSessionPresence, liveCoordinator } from "./live";
import { setupAuth, requireAuth, requireAdmin } from "./auth";
import { clearSessionCookie } from "./sessionPolicy";
import { registerSprintPlanRoutes } from "./sprintPlanRoutes";
import { registerAgentInstructionsRoutes } from "./agentInstructionsRoutes";
import { registerMcp } from "./mcp/routes";
import { registerPasswordRoutes } from "./passwordRoutes";
import { changeUserAccess, listManagedUsers, UserAccessError } from "./userAccessService";
import { validateRegistrationCode } from "./registrationCode";
import { userAccessActionSchema } from "@shared/schema";
import { registerSchema, loginSchema, insertTaskSchema, updateTaskSchema, insertProjectSchema, updateProjectSchema, insertMilestoneSchema, updateMilestoneSchema, insertTaskCommentSchema, insertTeamPostSchema, insertSprintReflectionSchema } from "@shared/schema";
import { listTasks, getTask, createTask, updateTaskWithTransition, archiveTask, restoreTask } from "./taskService";
import { listCommentsByTaskId, createComment } from "./commentService";
import { listTaskActivity } from "./taskActivityService";
import { createTeamPost, deleteOwnTeamPost, listTeamPosts, toggleTeamPostPin } from "./teamPostService";
import { listProjects, getProject, createProject, updateProject } from "./projectService";
import { insertTeamSchema, teamMembershipSchema, updateTeamSchema } from "@shared/schema";
import { listTeams, getTeam, createTeam, switchTeam, updateTeam, updateTeamMascot, changeProjectLink } from "./teamService";
import { listMilestones, listMilestonesByProject, getMilestone, createMilestone, updateMilestone, deleteMilestone } from "./milestoneService";
import { createNextSprint, getTrackerSettings, listSprints, setCurrentSprint } from "./sprintService";
import { appendReflection, createReflection, getReflection, listReflections, reflectionAccess, ReflectionError } from "./reflectionService";
import { chunkText, hashChunk, getEmbedding, getEmbeddings } from "./openai";
import { handleChatMessage } from "./chatOrchestrator";
import { getChatModelCatalog, resolveChatModel } from "./chatModelCatalog";
import { ChatConfigurationError } from "./claudeProvider";
import { formatQuestionResponse, questionResponseSchema, skippedQuestions, type QuestionResponse } from "@shared/clarifyingQuestion";
import { reviewedProposalSchema } from "./proposalSchema";
import { approveTaskEdit } from "./taskEditService";
import { ProposalAssignmentError, resolveProposalAssignments } from "../shared/proposalAssignments";
import { listDriveFiles, listDriveFolders, listFilesInFolder, getFilePermissions, getDriveFileContent } from "./google-drive";
import { canCustomizeMascot, updateTeamMascotSchema } from "@shared/mascots";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  setupAuth(app);
  registerPasswordRoutes(app);
  await registerLive(app, httpServer);
  registerSprintPlanRoutes(app);
  registerAgentInstructionsRoutes(app);
  registerMcp(app);

  app.get("/api/admin/users", requireAdmin, async (_req, res) => {
    try {
      return res.json(await listManagedUsers());
    } catch {
      return res.status(500).json({ message: "Could not load users" });
    }
  });

  app.patch("/api/admin/users/:id", requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const parsed = userAccessActionSchema.safeParse(req.body);
    if (!Number.isSafeInteger(id) || id <= 0 || !parsed.success) {
      return res.status(400).json({ message: "A valid user and access action are required" });
    }
    try {
      const updated = await changeUserAccess(req.user!.id, id, parsed.data.action);
      await liveCoordinator.publish("users");
      await liveCoordinator.publish("presence");
      return res.json(updated);
    } catch (error) {
      return res.status(error instanceof UserAccessError ? error.status : 500)
        .json({ message: error instanceof UserAccessError ? error.message : "Could not update user access" });
    }
  });

  app.get("/api/teams", requireAuth, async (_req, res) => {
    try { return res.json(await listTeams()); }
    catch (err: any) { return res.status(500).json({ message: err.message }); }
  });

  app.post("/api/teams", requireAuth, async (req, res) => {
    const parsed = insertTeamSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.errors[0].message });
    try {
      return res.json(await createTeam(req.user!.id, parsed.data.name, parsed.data.projectIds));
    } catch (err: any) {
      return res.status(400).json({ message: err.message });
    }
  });

  app.patch("/api/teams/membership", requireAuth, async (req, res) => {
    const parsed = teamMembershipSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.errors[0].message });
    try {
      await switchTeam(req.user!.id, parsed.data.teamId, parsed.data.action);
      const user = await storage.getUser(req.user!.id);
      const { passwordHash: _, authVersion: _version, ...safeUser } = user!;
      return res.json(safeUser);
    } catch (err: any) { return res.status(400).json({ message: err.message }); }
  });

  app.get("/api/teams/:id", requireAuth, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid team id" });
    try {
      const team = await getTeam(id);
      return team ? res.json(team) : res.status(404).json({ message: "Team not found" });
    } catch { return res.status(500).json({ message: "Could not load team" }); }
  });
  app.patch("/api/teams/:id", requireAuth, async (req, res) => {
    const id = Number(req.params.id);
    const parsed = updateTeamSchema.safeParse(req.body);
    if (!Number.isSafeInteger(id) || id <= 0 || !parsed.success) return res.status(400).json({ message: "A valid team and Social Contract are required" });
    try { return res.json(await updateTeam(id, parsed.data.socialContract)); }
    catch (err: any) { return res.status(err.message === "Team not found" ? 404 : 500).json({ message: err.message === "Team not found" ? err.message : "Could not save Social Contract" }); }
  });
  app.patch("/api/teams/:id/mascot", requireAuth, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid team id" });
    if (!canCustomizeMascot(id, req.user)) return res.status(403).json({ message: "Join this team to customize its mascot" });
    const parsed = updateTeamMascotSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "A valid mascot is required" });
    try {
      return res.json(await updateTeamMascot(id, parsed.data.mascot));
    } catch (err: any) {
      return res.status(err.message === "Team not found" ? 404 : 500).json({ message: err.message === "Team not found" ? err.message : "Could not save mascot" });
    }
  });
  for (const method of ["put", "delete"] as const) {
    app[method]("/api/teams/:id/projects/:projectId", requireAuth, async (req, res) => {
      const id = Number(req.params.id), projectId = Number(req.params.projectId);
      if (![id, projectId].every(value => Number.isSafeInteger(value) && value > 0)) return res.status(400).json({ message: "Invalid team or project id" });
      try { return res.json(await changeProjectLink(id, projectId, method === "put")); }
      catch (err: any) { return res.status(/not found/.test(err.message) ? 404 : 500).json({ message: /not found/.test(err.message) ? err.message : "Could not update project link" }); }
    });
  }

  // Auth routes
  app.post("/api/auth/register", async (req, res) => {
    try {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0].message });
      }
      const { email, password, displayName, registrationCode } = parsed.data;
      const codeResult = validateRegistrationCode(registrationCode);
      if (codeResult === "unconfigured") {
        return res.status(503).json({ message: "Registration is unavailable because its access code is not configured. Contact an admin." });
      }
      if (codeResult !== "valid") {
        return res.status(403).json({ message: "Invalid registration code" });
      }
      const existing = await storage.getUserByEmail(email);
      if (existing) {
        return res.status(409).json({ message: "Email already registered" });
      }
      const passwordHash = await bcrypt.hash(password, 12);
      const user = await storage.createUser({ email, passwordHash, displayName, role: "user" });
      req.login(user, (err) => {
        if (err) return res.status(500).json({ message: "Login failed after registration" });
        const { passwordHash: _, authVersion: _version, ...safeUser } = user;
        return res.json(safeUser);
      });
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/auth/login", (req, res, next) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.errors[0].message });
    }
    passport.authenticate("local", (err: any, user: any, info: any) => {
      if (err) return next(err);
      if (!user) return res.status(401).json({ message: info?.message || "Invalid credentials" });
      req.login(user, (err) => {
        if (err) return next(err);
        const { passwordHash: _, authVersion: _version, ...safeUser } = user;
        return res.json(safeUser);
      });
    })(req, res, next);
  });

  app.post("/api/auth/logout", (req, res) => {
    const sessionId = req.sessionID;
    req.logout((err) => {
      if (err) return res.status(500).json({ message: "Logout failed" });
      req.session.destroy(async error => {
        if (error) return res.status(500).json({ message: "Logout failed" });
        try { await removeSessionPresence(sessionId); } catch { /* leases expire; session is already revoked */ }
        clearSessionCookie(req, res);
        res.json({ message: "Logged out" });
      });
    });
  });

  app.get("/api/auth/me", (req, res) => {
    if (!req.isAuthenticated()) return res.status(401).json({ message: "Not authenticated" });
    const { passwordHash: _, authVersion: _version, ...safeUser } = req.user!;
    res.json(safeUser);
  });

  // Document management (admin only)
  app.get("/api/documents", requireAuth, async (req, res) => {
    try {
      const docs = await storage.getAllDocuments();
      if (req.user!.role === "admin") {
        return res.json(docs);
      }
      const accessibleIds = await storage.getAccessibleDocumentIds(req.user! as any);
      return res.json(docs.filter(d => accessibleIds.includes(d.id)));
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/documents", requireAdmin, upload.single("file"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      const title = req.body.title || req.file.originalname;
      const adminOnly = req.body.adminOnly === "true";
      const allowedUsers = req.body.allowedUsers ? JSON.parse(req.body.allowedUsers) : [];
      const allowedDomain = req.body.allowedDomain || null;

      let text = "";
      if (req.file.mimetype === "application/pdf") {
        const { PDFParse } = await import("pdf-parse");
        const parser = new PDFParse({ data: new Uint8Array(req.file.buffer) });
        await parser.load();
        const pdfResult = await parser.getText();
        text = pdfResult.text;
      } else {
        text = req.file.buffer.toString("utf-8");
      }

      if (!text || text.trim().length < 50) {
        return res.status(400).json({ 
          message: "Extracted text is too short or empty. The file may be image-based or corrupted." 
        });
      }

      const textChunks = chunkText(text);
      const hashes = textChunks.map(hashChunk);
      const embeddings = await getEmbeddings(textChunks);

      const doc = await storage.createDocument({
        title,
        filename: req.file.originalname,
        adminOnly,
        allowedUsers,
        allowedDomain,
        chunkCount: textChunks.length,
        uploadedBy: req.user!.id,
        uploadedAt: new Date().toISOString(),
      });

      const chunkData = textChunks.map((ct, i) => ({
        documentId: doc.id,
        chunkIndex: i,
        chunkText: ct,
        chunkHash: hashes[i],
        embedding: embeddings[i],
      }));

      await storage.insertChunks(chunkData);
      return res.json(doc);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/documents/:id/reindex", requireAdmin, async (req, res) => {
    try {
      const docId = parseInt(req.params.id);
      const doc = await storage.getDocument(docId);
      if (!doc) return res.status(404).json({ message: "Document not found" });

      const existingChunks = await storage.getChunksByDocumentId(docId);
      const existingHashes = new Map(existingChunks.map(c => [c.chunkHash, c]));

      const chunksToEmbed: { index: number; text: string }[] = [];
      const keptChunks: typeof existingChunks = [];

      for (const chunk of existingChunks) {
        const newHash = hashChunk(chunk.chunkText);
        if (newHash === chunk.chunkHash && chunk.embedding) {
          keptChunks.push(chunk);
        } else {
          chunksToEmbed.push({ index: chunk.chunkIndex, text: chunk.chunkText });
        }
      }

      if (chunksToEmbed.length === 0) {
        return res.json({ message: "No changes detected, skipping re-embedding", doc });
      }

      const embeddings = await getEmbeddings(chunksToEmbed.map(c => c.text));
      await storage.deleteChunksByDocumentId(docId);

      const allChunks = [
        ...keptChunks.map(c => ({
          documentId: c.documentId,
          chunkIndex: c.chunkIndex,
          chunkText: c.chunkText,
          chunkHash: c.chunkHash,
          embedding: c.embedding,
        })),
        ...chunksToEmbed.map((c, i) => ({
          documentId: docId,
          chunkIndex: c.index,
          chunkText: c.text,
          chunkHash: hashChunk(c.text),
          embedding: embeddings[i],
        })),
      ];

      await storage.insertChunks(allChunks);
      await storage.updateDocument(docId, { chunkCount: allChunks.length });
      return res.json({ message: `Re-indexed ${chunksToEmbed.length} chunks`, doc });
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.patch("/api/documents/:id", requireAdmin, async (req, res) => {
    try {
      const docId = parseInt(req.params.id);
      const { title, adminOnly, allowedUsers, allowedDomain } = req.body;
      const updates: any = {};
      if (title !== undefined) updates.title = title;
      if (adminOnly !== undefined) updates.adminOnly = adminOnly;
      if (allowedUsers !== undefined) updates.allowedUsers = allowedUsers;
      if (allowedDomain !== undefined) updates.allowedDomain = allowedDomain;
      
      const doc = await storage.updateDocument(docId, updates);
      if (!doc) return res.status(404).json({ message: "Document not found" });
      return res.json(doc);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.delete("/api/documents/:id", requireAdmin, async (req, res) => {
    try {
      const docId = parseInt(req.params.id);
      await storage.deleteCitationsByDocumentId(docId);
      await storage.deleteDocument(docId);
      return res.json({ message: "Deleted" });
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  // Google Drive integration routes
  app.get("/api/drive/files", requireAdmin, async (req, res) => {
    try {
      const query = req.query.q as string | undefined;
      const pageToken = req.query.pageToken as string | undefined;
      const result = await listDriveFiles(query, pageToken);
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/drive/import", requireAdmin, async (req, res) => {
    try {
      const { fileId, mimeType, adminOnly, allowedDomain, allowedUsers } = req.body;
      if (!fileId || !mimeType) {
        return res.status(400).json({ message: "fileId and mimeType are required" });
      }

      const { text, name } = await getDriveFileContent(fileId, mimeType);

      if (!text || text.trim().length < 50) {
        return res.status(400).json({
          message: "Extracted text is too short or empty. The file may be image-based or corrupted."
        });
      }

      const textChunks = chunkText(text);
      const hashes = textChunks.map(hashChunk);
      const embeddings = await getEmbeddings(textChunks);

      const doc = await storage.createDocument({
        title: name,
        filename: name,
        adminOnly: adminOnly || false,
        allowedUsers: allowedUsers || [],
        allowedDomain: allowedDomain || null,
        chunkCount: textChunks.length,
        uploadedBy: req.user!.id,
        uploadedAt: new Date().toISOString(),
      });

      const chunkData = textChunks.map((ct, i) => ({
        documentId: doc.id,
        chunkIndex: i,
        chunkText: ct,
        chunkHash: hashes[i],
        embedding: embeddings[i],
      }));

      await storage.insertChunks(chunkData);
      return res.json(doc);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/drive/folders", requireAdmin, async (req, res) => {
    try {
      const query = req.query.q as string | undefined;
      const pageToken = req.query.pageToken as string | undefined;
      const result = await listDriveFolders(query, pageToken);
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/drive/import-folder", requireAdmin, async (req, res) => {
    try {
      const { folderId } = req.body;
      if (!folderId) {
        return res.status(400).json({ message: "folderId is required" });
      }

      const files = await listFilesInFolder(folderId);
      if (files.length === 0) {
        return res.status(400).json({ message: "No compatible files found in this folder" });
      }

      const results: { name: string; status: string; error?: string }[] = [];

      for (const file of files) {
        try {
          const { text, name } = await getDriveFileContent(file.id, file.mimeType);

          if (!text || text.trim().length < 50) {
            results.push({ name: file.name, status: "skipped", error: "Text too short or empty" });
            continue;
          }

          const perms = await getFilePermissions(file.id);

          const textChunks = chunkText(text);
          const hashes = textChunks.map(hashChunk);
          const embeddings = await getEmbeddings(textChunks);

          let docAdminOnly = false;
          let docAllowedUsers: string[] = [];
          let docAllowedDomain: string | null = null;

          if (perms.isPublic) {
            docAdminOnly = false;
            docAllowedUsers = [];
            docAllowedDomain = null;
          } else if (perms.domain) {
            docAllowedDomain = perms.domain;
            docAllowedUsers = perms.userEmails;
          } else if (perms.userEmails.length > 0) {
            docAllowedUsers = perms.userEmails;
          } else {
            docAdminOnly = true;
          }

          const doc = await storage.createDocument({
            title: name,
            filename: name,
            adminOnly: docAdminOnly,
            allowedUsers: docAllowedUsers,
            allowedDomain: docAllowedDomain,
            chunkCount: textChunks.length,
            uploadedBy: req.user!.id,
            uploadedAt: new Date().toISOString(),
          });

          const chunkData = textChunks.map((ct, i) => ({
            documentId: doc.id,
            chunkIndex: i,
            chunkText: ct,
            chunkHash: hashes[i],
            embedding: embeddings[i],
          }));

          await storage.insertChunks(chunkData);
          results.push({ name: file.name, status: "imported" });
        } catch (err: any) {
          results.push({ name: file.name, status: "failed", error: err.message });
        }
      }

      const imported = results.filter(r => r.status === "imported").length;
      const skipped = results.filter(r => r.status === "skipped").length;
      const failed = results.filter(r => r.status === "failed").length;

      return res.json({ imported, skipped, failed, total: files.length, results });
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  // Chat / Q&A endpoint with streaming
  app.get("/api/chat-models", requireAuth, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(await getChatModelCatalog());
  });
  app.post("/api/chat", requireAuth, async (req, res) => {
    try {
      const { query, sessionId, questionResponse: rawQuestionResponse } = req.body;
      // A reply to the agent's clarifying questions arrives structured, so the
      // server (not typed text) decides which questions were skipped.
      let questionResponse: QuestionResponse | null = null;
      if (rawQuestionResponse !== undefined) {
        const parsedResponse = questionResponseSchema.safeParse(rawQuestionResponse);
        if (!parsedResponse.success) {
          return res.status(400).json({ message: "Invalid answers to clarifying questions" });
        }
        questionResponse = parsedResponse.data;
      } else if (!query || typeof query !== "string" || query.trim().length === 0) {
        return res.status(400).json({ message: "Query is required" });
      }

      const user = req.user! as any;
      const message = questionResponse ? formatQuestionResponse(questionResponse) : query.trim();
      const model = await resolveChatModel(req.body.modelId);

      const activeSessionId = sessionId == null ? null : Number(sessionId);
      if (sessionId != null) {
        if (!Number.isSafeInteger(activeSessionId) || activeSessionId! <= 0) {
          return res.status(400).json({ message: "Invalid conversation. Choose a saved conversation or start a new chat." });
        }
        const session = await storage.getChatSession(activeSessionId!);
        if (!session || session.userId !== user.id) {
          return res.status(404).json({ message: "This conversation is missing or inaccessible. Retry or start a new chat." });
        }
      }

      if (activeSessionId) {
        await storage.addChatMessage({ sessionId: activeSessionId, role: "user", content: message });
        await storage.updateChatSessionTimestamp(activeSessionId);
      }

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      for await (const event of handleChatMessage({
        message, user, storage, sessionId: activeSessionId, model,
        skippedQuestions: questionResponse ? skippedQuestions(questionResponse) : undefined,
        skippedAllQuestions: questionResponse?.answers.every(entry => entry.answer === null),
      })) {
        if (event.type === "route") {
          res.write(`data: ${JSON.stringify({ type: "route", data: event.data })}\n\n`);
        } else if (event.type === "citations") {
          const citationData = event.data.map((c) => ({
            documentId: c.documentId,
            documentTitle: c.documentTitle,
            chunkId: c.chunkId,
            chunkText: c.chunkText.slice(0, 200),
            similarity: c.similarity,
          }));
          res.write(`data: ${JSON.stringify({ type: "citations", data: citationData })}\n\n`);
        } else if (event.type === "token") {
          res.write(`data: ${JSON.stringify({ type: "token", data: event.data })}\n\n`);
        } else if (event.type === "done") {
          res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
        } else if (event.type === "task_proposal") {
          res.write(`data: ${JSON.stringify({ type: "task_proposal", data: event.data })}\n\n`);
        } else if (event.type === "task_edit_proposal") {
          res.write(`data: ${JSON.stringify({ type: "task_edit_proposal", data: event.data })}\n\n`);
        } else if (event.type === "questions") {
          res.write(`data: ${JSON.stringify({ type: "questions", data: event.data })}\n\n`);
        } else if (event.type === "error") {
          res.write(`data: ${JSON.stringify({ type: "error", data: event.data })}\n\n`);
        }
      }
      res.end();
    } catch (err: any) {
      if (!res.headersSent) {
        return res.status(err instanceof ChatConfigurationError ? 422 : 500).json({ message: err instanceof ChatConfigurationError ? err.message : "Chat could not finish. Please retry." });
      }
      res.write(`data: ${JSON.stringify({ type: "error", data: err instanceof ChatConfigurationError ? err.message : "Chat could not finish. Please retry." })}\n\n`);
      res.end();
    }
  });

  // Chat sessions
  app.get("/api/chat-sessions", requireAuth, async (req, res) => {
    try {
      const sessions = await storage.getChatSessionsByUserId(req.user!.id);
      return res.json(sessions);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/chat-sessions", requireAuth, async (req, res) => {
    try {
      const { title } = req.body;
      const session = await storage.createChatSession({
        userId: req.user!.id,
        title: title || "New Chat",
      });
      return res.json(session);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/chat-sessions/:id", requireAuth, async (req, res) => {
    try {
      const sessionId = parseInt(req.params.id);
      const session = await storage.getChatSession(sessionId);
      if (!session) return res.status(404).json({ message: "Session not found" });
      if (session.userId !== req.user!.id) return res.status(403).json({ message: "Access denied" });
      const messages = await storage.getChatMessagesBySessionId(sessionId);
      return res.json({ session, messages });
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.delete("/api/chat-sessions/:id", requireAuth, async (req, res) => {
    try {
      const sessionId = parseInt(req.params.id);
      const session = await storage.getChatSession(sessionId);
      if (!session) return res.status(404).json({ message: "Session not found" });
      if (session.userId !== req.user!.id) return res.status(403).json({ message: "Access denied" });
      await storage.deleteChatSession(sessionId);
      return res.json({ message: "Deleted" });
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  // Citation history
  app.get("/api/citations", requireAuth, async (req, res) => {
    try {
      const cits = await storage.getCitationsByUserId(req.user!.id);
      return res.json(cits);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  // Users list (for assignee dropdowns)
  app.get("/api/users", requireAuth, async (req, res) => {
    try {
      const allUsers = await storage.getAllUsers();
      return res.json(allUsers.map(({ passwordHash: _, authVersion: _version, ...u }) => u));
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  // Task proposal approval — re-validates server-side, creates tasks through taskService only
  app.post("/api/task-edit-proposals/approve", requireAuth, async (req, res) => {
    try {
      return res.json(await approveTaskEdit(req.body, req.user!.id, storage));
    } catch (error) {
      return res.status(400).json({ message: error instanceof Error ? error.message : "Could not save task edit. Please try again." });
    }
  });

  app.post("/api/task-proposals/approve", requireAuth, async (req, res) => {
    try {
      const { tasks: rawTasks } = req.body;
      if (!Array.isArray(rawTasks)) {
        return res.status(400).json({ message: "tasks must be an array" });
      }
      const parsed = reviewedProposalSchema.safeParse({ tasks: rawTasks });
      if (!parsed.success) {
        return res.status(400).json({ message: `Review all tasks before approval: ${parsed.error.errors[0].message}` });
      }
      const proposal = parsed.data;

      const allUsers = await storage.getAllUsers();
      const assignments = resolveProposalAssignments(proposal.tasks, allUsers, req.user!.id);
      const allProjects = await listProjects();

      // Pre-resolve all drafts before creating any task, so a resolution failure
      // doesn't leave a partial set of created tasks.
      type ResolvedDraft = {
        title: string;
        description: string | null;
        assigneeIds: number[];
        projectId: number | undefined;
        milestoneId: number | undefined;
        dueDate: string | null;
        size: import("./proposalSchema").ProposedTaskDraft["size"] | null;
        sprintId: number | null | undefined;
      };

      const resolvedDrafts: ResolvedDraft[] = [];
      for (let index = 0; index < proposal.tasks.length; index++) {
        const draft = proposal.tasks[index];
        const assigneeIds = assignments[index];

        // Resolve project name → projectId (exact match first, then partial)
        let projectId: number | undefined;
        if (draft.projectName) {
          const nameLower = draft.projectName.toLowerCase();
          const matchedProject =
            allProjects.find((p) => p.name.toLowerCase() === nameLower) ??
            allProjects.find((p) => p.name.toLowerCase().includes(nameLower) || nameLower.includes(p.name.toLowerCase()));
          if (matchedProject) projectId = matchedProject.id;
        }

        // Resolve milestone name → milestoneId (only within the resolved project).
        // createTask requires milestoneId when projectId is set, so if we can't
        // find a matching milestone we pick the first one; if the project has none
        // we drop the projectId entirely to avoid a validation error.
        let milestoneId: number | undefined;
        if (projectId != null) {
          const projectMilestones = await listMilestonesByProject(projectId);
          if (projectMilestones.length === 0) {
            // Project has no milestones — can't satisfy the invariant; drop project
            projectId = undefined;
          } else {
            if (draft.milestoneName) {
              const msLower = draft.milestoneName.toLowerCase();
              const matchedMs =
                projectMilestones.find((m) => m.name.toLowerCase() === msLower) ??
                projectMilestones.find((m) => m.name.toLowerCase().includes(msLower) || msLower.includes(m.name.toLowerCase()));
              milestoneId = matchedMs ? matchedMs.id : projectMilestones[0].id;
            } else {
              // No milestone name provided — use the first milestone as a safe default
              milestoneId = projectMilestones[0].id;
            }
          }
        }

        // Validate dueDate: accept only YYYY-MM-DD format; drop otherwise
        let dueDate: string | null = null;
        if (draft.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(draft.dueDate)) {
          dueDate = draft.dueDate;
        }

        const VALID_SIZES = ["XXS", "XS", "S", "M", "L", "XL", "XXL"];
        const size = draft.size && VALID_SIZES.includes(draft.size) ? draft.size : null;
        resolvedDrafts.push({
          title: draft.title,
          description: draft.description ?? null,
          assigneeIds,
          projectId,
          milestoneId,
          dueDate,
          size,
          sprintId: draft.sprintId,
        });
      }

      let created = 0;
      for (const resolved of resolvedDrafts) {
        await createTask({
          title: resolved.title,
          description: resolved.description,
          status: "not_started",
          createdBy: req.user!.id,
          assigneeIds: resolved.assigneeIds,
          projectId: resolved.projectId,
          milestoneId: resolved.milestoneId,
          dueDate: resolved.dueDate,
          size: resolved.size,
          sprintId: resolved.sprintId,
        });
        created++;
      }
      return res.json({ created });
    } catch (err: any) {
      return res.status(err instanceof ProposalAssignmentError ? 400 : 500).json({ message: err.message });
    }
  });

  // Shared team overview feed
  app.get("/api/team-posts", requireAuth, async (req, res) => {
    try {
      const all = req.query.all === "true";
      return res.json(await listTeamPosts(all));
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/team-posts", requireAuth, async (req, res) => {
    try {
      const parsed = insertTeamPostSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0].message });
      }
      return res.json(await createTeamPost({
        authorId: req.user!.id,
        body: parsed.data.body,
      }));
    } catch (err: any) {
      return res.status(400).json({ message: err.message });
    }
  });

  app.post("/api/team-posts/:id/pin", requireAuth, async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ message: "Invalid post id" });
      }
      return res.json(await toggleTeamPostPin(id));
    } catch (err: any) {
      const status = err.message === "Post not found" ? 404 : 400;
      return res.status(status).json({ message: err.message });
    }
  });

  app.delete("/api/team-posts/:id", requireAuth, async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ message: "Invalid post id" });
      }
      await deleteOwnTeamPost(id, req.user!.id);
      return res.json({ message: "Post deleted" });
    } catch (err: any) {
      const status =
        err.message === "Post not found"
          ? 404
          : err.message === "You can only delete your own posts"
            ? 403
            : 500;
      return res.status(status).json({ message: err.message });
    }
  });

  // Sprint reflections
  app.get("/api/reflections/recent", requireAuth, async (req, res) => {
    try {
      return res.json(await listReflections(req.user!, { limit: 10 }));
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/reflections", requireAuth, async (req, res) => {
    try {
      const sprintId = req.query.sprintId == null ? undefined : Number(req.query.sprintId);
      const authorId = req.query.authorId == null ? undefined : Number(req.query.authorId);
      if (sprintId != null && (!Number.isInteger(sprintId) || sprintId < 1)) {
        return res.status(400).json({ message: "Invalid sprint filter" });
      }
      if (authorId != null && (!Number.isInteger(authorId) || authorId < 1)) {
        return res.status(400).json({ message: "Invalid person filter" });
      }
      return res.json(await listReflections(req.user!, { sprintId, authorId }));
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/reflections/access", requireAuth, async (req, res) => {
    try { return res.json(await reflectionAccess(req.user!)); }
    catch { return res.status(500).json({ message: "Could not load reflection access" }); }
  });
  app.get("/api/reflections/:id", requireAuth, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ message: "Invalid reflection" });
    try { return res.json(await getReflection(req.user!, id)); }
    catch (err) {
      return res.status(err instanceof ReflectionError ? err.status : 500).json({ message: err instanceof Error ? err.message : "Could not load reflection" });
    }
  });
  app.post("/api/reflections/:id/additions", requireAuth, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ message: "Invalid reflection" });
    try {
      const detail = await appendReflection(req.user!, id, req.body);
      return res.json(detail);
    } catch (err) {
      return res.status(err instanceof ReflectionError ? err.status : 500).json({ message: err instanceof Error ? err.message : "Could not save additions" });
    }
  });
  app.all(["/api/reflections/:id", "/api/reflections/:id/additions"], requireAuth, (_req, res) =>
    res.status(405).json({ message: "Original reflections and previous additions cannot be changed or deleted" }));

  app.post("/api/reflections", requireAuth, async (req, res) => {
    try {
      const parsed = insertSprintReflectionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0].message });
      }
      return res.json(await createReflection({
        ...parsed.data,
        authorId: req.user!.id,
        authorName: req.user!.displayName,
      }));
    } catch (err: any) {
      const status = err.message === "Sprint not found" ? 404 : 400;
      return res.status(status).json({ message: err.message });
    }
  });

  // Project routes
  app.get("/api/sprints", requireAuth, async (_req, res) => {
    try {
      return res.json(await listSprints());
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/sprints/next", requireAuth, async (_req, res) => {
    try {
      return res.json(await createNextSprint());
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/sprint-settings", requireAuth, async (_req, res) => {
    try {
      return res.json(await getTrackerSettings());
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.patch("/api/sprint-settings/current", requireAuth, async (req, res) => {
    try {
      const sprintId = Number(req.body?.sprintId);
      if (!Number.isInteger(sprintId) || sprintId < 1) {
        return res.status(400).json({ message: "A valid sprint is required" });
      }
      return res.json(await setCurrentSprint(sprintId));
    } catch (err: any) {
      return res.status(400).json({ message: err.message });
    }
  });

  app.get("/api/projects", requireAuth, async (req, res) => {
    try {
      return res.json(await listProjects());
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/projects/:id", requireAuth, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: "Invalid project id" });
    try {
      const project = await getProject(id);
      if (!project) return res.status(404).json({ message: "Project not found" });
      return res.json(project);
    } catch (err: any) { return res.status(500).json({ message: err.message }); }
  });

  app.post("/api/projects", requireAuth, async (req, res) => {
    try {
      const parsed = insertProjectSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ message: parsed.error.errors[0].message });
      const draftsSchema = insertMilestoneSchema.omit({ projectId: true }).array();
      const drafts = draftsSchema.safeParse(req.body.milestones ?? []);
      if (!drafts.success) return res.status(400).json({ message: drafts.error.errors[0].message });
      const project = await createProject(parsed.data, drafts.data);

      return res.json(project);
    } catch (err: any) {
      return res.status(400).json({ message: err.message });
    }
  });

  app.patch("/api/projects/:id", requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ message: "Invalid project id" });
      const parsed = updateProjectSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ message: parsed.error.errors[0].message });
      return res.json(await updateProject(id, parsed.data));
    } catch (err: any) {
      return res.status(400).json({ message: err.message });
    }
  });

  app.get("/api/projects/:id/tasks", requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ message: "Invalid project id" });
      const all = await listTasks({ archived: false });
      return res.json(all.filter(t => t.projectId === id));
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  // Global milestones list (all milestones across projects)
  app.get("/api/milestones", requireAuth, async (_req, res) => {
    try {
      return res.json(await listMilestones());
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  // Milestone routes (scoped to a project)
  app.get("/api/projects/:id/milestones", requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ message: "Invalid project id" });
      return res.json(await listMilestonesByProject(id));
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/projects/:id/milestones", requireAuth, async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) return res.status(400).json({ message: "Invalid project id" });
      const parsed = insertMilestoneSchema.safeParse({ ...req.body, projectId });
      if (!parsed.success) return res.status(400).json({ message: parsed.error.errors[0].message });
      const proj = await getProject(projectId);
      if (!proj) return res.status(404).json({ message: "Project not found" });
      return res.json(await createMilestone(parsed.data));
    } catch (err: any) {
      return res.status(400).json({ message: err.message });
    }
  });

  app.patch("/api/milestones/:id", requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ message: "Invalid milestone id" });
      const parsed = updateMilestoneSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ message: parsed.error.errors[0].message });
      return res.json(await updateMilestone(id, parsed.data));
    } catch (err: any) {
      return res.status(400).json({ message: err.message });
    }
  });

  app.delete("/api/milestones/:id", requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ message: "Invalid milestone id" });
      await deleteMilestone(id);
      return res.json({ ok: true });
    } catch (err: any) {
      return res.status(400).json({ message: err.message });
    }
  });

  // Task routes
  app.get("/api/tasks", requireAuth, async (req, res) => {
    try {
      const taskList = await listTasks({ archived: false });
      return res.json(taskList);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/tasks/archived", requireAuth, async (req, res) => {
    try {
      const taskList = await listTasks({ archived: true });
      return res.json(taskList);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/tasks/:id", requireAuth, async (req, res) => {
    try {
      const id = parseInt(String(req.params.id));
      if (isNaN(id)) return res.status(400).json({ message: "Invalid task id" });
      const task = await getTask(id);
      if (!task) return res.status(404).json({ message: "Task not found" });
      return res.json(task);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/tasks", requireAuth, async (req, res) => {
    try {
      const parsed = insertTaskSchema.safeParse({ ...req.body, createdBy: req.user!.id });
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0].message });
      }
      const task = await createTask(parsed.data);
      return res.json(task);
    } catch (err: any) {
      return res.status(400).json({ message: err.message });
    }
  });

  app.patch("/api/tasks/:id", requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ message: "Invalid task id" });
      const parsed = updateTaskSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0].message });
      }
      const { task, completed } = await updateTaskWithTransition(id, parsed.data, req.user!.id);
      if (completed) res.setHeader("X-Task-Completed", "1");
      return res.json(task);
    } catch (err: any) {
      return res.status(400).json({ message: err.message });
    }
  });

  app.post("/api/tasks/:id/archive", requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ message: "Invalid task id" });
      const task = await archiveTask(id, req.user!.id);
      return res.json(task);
    } catch (err: any) {
      return res.status(400).json({ message: err.message });
    }
  });

  app.post("/api/tasks/:id/restore", requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ message: "Invalid task id" });
      const task = await restoreTask(id, req.user!.id);
      return res.json(task);
    } catch (err: any) {
      return res.status(400).json({ message: err.message });
    }
  });

  // Task comments
  app.get("/api/tasks/:id/activity", requireAuth, async (req, res) => {
    try {
      const id = parseInt(String(req.params.id));
      if (isNaN(id)) return res.status(400).json({ message: "Invalid task id" });
      const activity = await listTaskActivity(id);
      if (!activity) return res.status(404).json({ message: "Task not found" });
      return res.json(activity);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/tasks/:id/comments", requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ message: "Invalid task id" });
      const comments = await listCommentsByTaskId(id);
      return res.json(comments);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/tasks/:id/comments", requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ message: "Invalid task id" });
      const parsed = insertTaskCommentSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0].message });
      }
      const comment = await createComment({
        taskId: id,
        authorId: req.user!.id,
        body: parsed.data.body,
      });
      return res.json(comment);
    } catch (err: any) {
      return res.status(400).json({ message: err.message });
    }
  });

  return httpServer;
}
