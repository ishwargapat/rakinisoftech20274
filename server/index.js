import "dotenv/config";
import cors from "cors";
import express from "express";
import { createClient } from "@supabase/supabase-js";
import { AccessToken, RoomServiceClient, TrackSource } from "livekit-server-sdk";
import { createHash, createHmac, createSign, randomUUID } from "node:crypto";

const app = express();
const port = Number(process.env.PORT || 8787);
const compilerMaxProjectBytes = Number(process.env.COMPILER_MAX_PROJECT_BYTES || 50 * 1024 * 1024);
if (!Number.isSafeInteger(compilerMaxProjectBytes) || compilerMaxProjectBytes < 1) {
  throw new Error("COMPILER_MAX_PROJECT_BYTES must be a positive safe integer.");
}
const allowedOrigins = (process.env.APP_ORIGIN || "http://localhost:5173,http://127.0.0.1:5173")
  .split(",").map((origin) => origin.trim()).filter(Boolean);

app.disable("x-powered-by");
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed."));
  },
  methods: ["GET", "POST", "PUT", "DELETE"],
  allowedHeaders: ["Authorization", "Content-Type"],
}));
const standardJsonBody = express.json({ limit: "8mb" });
app.use((req, res, next) => (req.path.startsWith("/api/compiler") ? next() : standardJsonBody(req, res, next)));

const requiredSupabaseConfig = [
  "SUPABASE_URL",
  "SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
];
const requiredLiveKitConfig = [
  "LIVEKIT_SERVER_URL",
  "LIVEKIT_PUBLIC_URL",
  "LIVEKIT_API_KEY",
  "LIVEKIT_API_SECRET",
];
const supabaseConfigured = requiredSupabaseConfig.every((key) => process.env[key]);
const integrationConfigured = supabaseConfigured && requiredLiveKitConfig.every((key) => process.env[key]);

let authClient;
let database;
let roomService;
if (supabaseConfigured) {
  authClient = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  database = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
if (integrationConfigured) {
  roomService = new RoomServiceClient(
    process.env.LIVEKIT_SERVER_URL,
    process.env.LIVEKIT_API_KEY,
    process.env.LIVEKIT_API_SECRET,
  );
}

function requireIntegration(_req, res, next) {
  if (!integrationConfigured) return res.status(503).json({ error: "LiveKit and Supabase server settings are incomplete." });
  return next();
}

function requireSupabaseIntegration(_req, res, next) {
  if (!supabaseConfigured) return res.status(503).json({ error: "Supabase server settings are incomplete." });
  return next();
}

async function authenticate(req, res, next) {
  const match = req.get("authorization")?.match(/^Bearer\s+(.+)$/i);
  if (!match) return res.status(401).json({ error: "Sign in to continue." });
  try {
    const { data, error } = await authClient.auth.getUser(match[1]);
    if (error || !data.user) return res.status(401).json({ error: "Your session is invalid or expired. Sign in again." });
    req.user = data.user;
    return next();
  } catch (error) {
    console.error("Supabase token verification failed.", error);
    return res.status(503).json({ error: "Authentication could not be verified right now." });
  }
}

function userRole(user) {
  const role = user.app_metadata?.role;
  return typeof role === "string" ? role.toLowerCase() : "";
}

function userClassIds(user) {
  const ids = user.app_metadata?.class_ids;
  return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
}

const compilerLanguages = new Set([
  "javascript", "typescript", "python", "cpp", "c", "java", "php", "go", "rust",
  "ruby", "kotlin", "swift", "csharp", "r", "dart", "sql", "html", "css", "bash", "assembly",
]);

function normalizeCompilerProject(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const { name, language, className = "", subject = "", files, status = "in_progress" } = body;
  if (typeof name !== "string" || !name.trim() || name.trim().length > 160) return null;
  if (typeof language !== "string" || !compilerLanguages.has(language)) return null;
  if (typeof className !== "string" || className.length > 120 || typeof subject !== "string" || subject.length > 120) return null;
  if (!["in_progress", "completed"].includes(status) || !Array.isArray(files) || files.length < 1 || files.length > 10_000) return null;
  const ids = new Set();
  const names = new Set();
  for (const file of files) {
    if (!file || typeof file.id !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(file.id) || ids.has(file.id)) return null;
    if (typeof file.name !== "string" || !file.name.trim() || file.name.length > 500 || file.name.includes("/") || file.name.includes("\\")
      || file.name === "." || file.name === "..") return null;
    if (typeof file.content !== "string" || (file.folder != null && typeof file.folder !== "string")
      || (file.folder || "").includes("\\")) return null;
    const path = file.folder ? `${file.folder}/${file.name}` : file.name;
    if (path.split("/").some((part) => !part || part === "." || part === "..") || names.has(path)) return null;
    ids.add(file.id);
    names.add(path);
  }
  const byteSize = Buffer.byteLength(JSON.stringify(files), "utf8");
  if (!Number.isSafeInteger(compilerMaxProjectBytes) || compilerMaxProjectBytes < 1 || byteSize > compilerMaxProjectBytes) return null;
  return { name: name.trim(), language, className: className.trim(), subject: subject.trim(), files, status, byteSize };
}

function compilerProjectTooLarge(body) {
  return Array.isArray(body?.files)
    && Buffer.byteLength(JSON.stringify(body.files), "utf8") > compilerMaxProjectBytes;
}

function compilerProjectResponse(project) {
  return {
    id: project.id,
    name: project.name,
    language: project.language,
    className: project.class_name,
    subject: project.subject,
    files: project.files,
    status: project.status,
    revision: project.current_revision,
    size: project.byte_size,
    createdAt: project.created_at,
    updatedAt: project.updated_at,
  };
}

function mayAccessSession(user, meeting) {
  const role = userRole(user);
  return (role === "teacher" && meeting.host_user_id === user.id)
    || (role === "student" && userClassIds(user).includes(meeting.class_id));
}

function meetingResponse(row, user) {
  return {
    id: row.id,
    hostIdentity: row.host_user_id,
    classId: row.class_id,
    className: row.class_name,
    subject: row.subject,
    status: row.status,
    scheduledAt: row.scheduled_at,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    createdAt: row.created_at,
    provider: "livekit",
    isHost: row.host_user_id === user?.id,
  };
}

async function loadMeeting(id) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return null;
  const { data, error } = await database
    .from("classroom_sessions")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function provisionRoom(meeting) {
  const rooms = await roomService.listRooms([meeting.livekit_room_name]);
  if (rooms.some((room) => room.name === meeting.livekit_room_name)) return;
  await roomService.createRoom({
    name: meeting.livekit_room_name,
    emptyTimeout: 300,
    maxParticipants: 101,
    metadata: JSON.stringify({ classroomId: meeting.id, classId: meeting.class_id }),
  });
}

async function setParticipantMicrophone(meetingId, roomName, identity, enabled) {
  const participant = await roomService.getParticipant(roomName, identity);
  const { data: cameraPermission, error: cameraPermissionError } = await database
    .from("classroom_camera_permissions")
    .select("camera_enabled")
    .eq("meeting_id", meetingId)
    .eq("student_user_id", identity)
    .maybeSingle();
  if (cameraPermissionError) throw cameraPermissionError;
  const cameraEnabled = cameraPermission?.camera_enabled !== false;
  const sources = cameraEnabled ? [TrackSource.CAMERA] : [];
  if (enabled) sources.push(TrackSource.MICROPHONE);
  await roomService.updateParticipant(roomName, identity, {
    permission: {
      canSubscribe: true,
      canPublish: true,
      canPublishData: true,
      canPublishSources: sources,
    },
  });
  const microphoneTracks = participant.tracks.filter((track) => track.source === TrackSource.MICROPHONE);
  const cameraTracks = cameraEnabled ? [] : participant.tracks.filter((track) => track.source === TrackSource.CAMERA);
  await Promise.all([...microphoneTracks.map((track) => roomService.mutePublishedTrack(
    roomName,
    identity,
    track.sid,
    !enabled,
  )), ...cameraTracks.map((track) => roomService.mutePublishedTrack(
    roomName,
    identity,
    track.sid,
    true,
  ))]);
}

async function setParticipantCamera(meetingId, roomName, identity, enabled) {
  const participant = await roomService.getParticipant(roomName, identity);
  const { data: speakerState, error: speakerStateError } = await database
    .from("classroom_speaker_state")
    .select("active_student_id")
    .eq("meeting_id", meetingId)
    .maybeSingle();
  if (speakerStateError) throw speakerStateError;
  const sources = enabled ? [TrackSource.CAMERA] : [];
  if (speakerState?.active_student_id === identity) sources.push(TrackSource.MICROPHONE);
  await roomService.updateParticipant(roomName, identity, {
    permission: {
      canSubscribe: true,
      canPublish: true,
      canPublishData: true,
      canPublishSources: sources,
    },
  });
  const cameraTracks = participant.tracks.filter((track) => track.source === TrackSource.CAMERA);
  await Promise.all(cameraTracks.map((track) => roomService.mutePublishedTrack(
    roomName,
    identity,
    track.sid,
    !enabled,
  )));
}

async function validateStudentInClass(identity, classId) {
  const targetUser = await database.auth.admin.getUserById(identity);
  return !targetUser.error
    && targetUser.data.user
    && userRole(targetUser.data.user) === "student"
    && userClassIds(targetUser.data.user).includes(classId);
}

async function participantIsConnected(roomName, identity) {
  const participants = await roomService.listParticipants(roomName);
  return participants.some((participant) => participant.identity === identity);
}

function validDocument(document) {
  if (document == null) return true;
  if (typeof document !== "object" || Array.isArray(document) || typeof document.pages !== "object" || Array.isArray(document.pages)) return false;
  if (!Number.isInteger(document.pageCount) || document.pageCount < 1 || document.pageCount > 200) return false;
  return Object.values(document.pages).every((page) => page === ""
    || (typeof page === "string" && page.length <= 6_000_000 && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(page)));
}

function documentHasContent(document) {
  return Boolean(document && Object.values(document.pages || {}).some((page) => page.length > 100));
}

function normalizeQuestions(questions) {
  if (!Array.isArray(questions) || questions.length < 1 || questions.length > 30) return null;
  const ids = new Set();
  const normalized = [];
  for (const question of questions) {
    if (!question || typeof question.id !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(question.id) || ids.has(question.id)) return null;
    if (typeof question.text !== "string" || question.text.length > 12000 || !validDocument(question.promptDocument)) return null;
    const maxPoints = Number(question.maxPoints);
    if (!Number.isFinite(maxPoints) || maxPoints < 0 || maxPoints > 10000) return null;
    if (!question.text.trim() && !documentHasContent(question.promptDocument)) return null;
    ids.add(question.id);
    normalized.push({
      id: question.id,
      text: question.text.trim(),
      recognizedText: typeof question.recognizedText === "string" ? question.recognizedText.slice(0, 12000) : "",
      maxPoints,
      promptDocument: question.promptDocument || null,
    });
  }
  return normalized;
}

let googleOcrToken;
let googleOcrTokenExpiresAt = 0;
const assignmentOcrRequests = new Map();

  function allowAssignmentOcrRequest(userId) {
    const now = Date.now();
    const recent = (assignmentOcrRequests.get(userId) || []).filter((time) => now - time < 60_000);
    if (recent.length >= 30) {
      assignmentOcrRequests.set(userId, recent);
      return false;
    }
    recent.push(now);
    assignmentOcrRequests.set(userId, recent);
    return true;
  }

  function ocrTextFromGoogleResponse(result) {
    const text = result?.responses?.[0]?.fullTextAnnotation?.text
      || result?.responses?.[0]?.textAnnotations?.[0]?.description
      || "";
    return typeof text === "string" ? text.trim() : "";
  }

  async function googleOcrText(image) {
    let credentials;
    try {
      credentials = JSON.parse(process.env.ASSIGNMENT_OCR_GOOGLE_SERVICE_ACCOUNT_JSON || "");
    } catch {
      throw new Error("Google OCR credentials are not valid JSON.");
    }
    if (!credentials.client_email || !credentials.private_key) {
      throw new Error("Google OCR service-account credentials are incomplete.");
    }

    if (!googleOcrToken || googleOcrTokenExpiresAt < Date.now() + 60_000) {
      const issuedAt = Math.floor(Date.now() / 1000);
      const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
      const unsignedToken = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
        iss: credentials.client_email,
        scope: "https://www.googleapis.com/auth/cloud-platform",
        aud: "https://oauth2.googleapis.com/token",
        iat: issuedAt,
        exp: issuedAt + 3600,
      })}`;
      const signature = createSign("RSA-SHA256").update(unsignedToken).sign(credentials.private_key, "base64url");
      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
          assertion: `${unsignedToken}.${signature}`,
        }),
        signal: AbortSignal.timeout(15_000),
      });
      const tokenResult = await tokenResponse.json();
      if (!tokenResponse.ok || typeof tokenResult.access_token !== "string") {
        throw new Error("Google OCR could not authenticate with the configured service account.");
      }
      googleOcrToken = tokenResult.access_token;
      googleOcrTokenExpiresAt = Date.now() + Number(tokenResult.expires_in || 3600) * 1000;
    }

    const response = await fetch("https://vision.googleapis.com/v1/images:annotate", {
      method: "POST",
      headers: { authorization: `Bearer ${googleOcrToken}`, "content-type": "application/json" },
      body: JSON.stringify({
        requests: [{
          image: { content: image },
          features: [{ type: "DOCUMENT_TEXT_DETECTION" }],
        }],
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const result = await response.json();
    if (!response.ok || result?.responses?.[0]?.error) {
      throw new Error(result?.responses?.[0]?.error?.message || "Google OCR could not recognize this handwriting.");
    }
    return ocrTextFromGoogleResponse(result);
  }

  function awsSigningKey(secret, date, region) {
    const dateKey = createHmac("sha256", `AWS4${secret}`).update(date).digest();
    const regionKey = createHmac("sha256", dateKey).update(region).digest();
    const serviceKey = createHmac("sha256", regionKey).update("textract").digest();
    return createHmac("sha256", serviceKey).update("aws4_request").digest();
  }

  async function awsOcrText(image) {
    const accessKey = process.env.ASSIGNMENT_OCR_AWS_ACCESS_KEY_ID;
    const secretKey = process.env.ASSIGNMENT_OCR_AWS_SECRET_ACCESS_KEY;
    const region = process.env.ASSIGNMENT_OCR_AWS_REGION;
    if (!accessKey || !secretKey || !region) {
      throw new Error("AWS OCR credentials and region are not configured.");
    }
    const host = `textract.${region}.amazonaws.com`;
    const target = "Textract.DetectDocumentText";
    const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
    const date = amzDate.slice(0, 8);
    const sessionToken = process.env.ASSIGNMENT_OCR_AWS_SESSION_TOKEN;
    const body = JSON.stringify({ Document: { Bytes: image } });
    const headers = {
      "content-type": "application/x-amz-json-1.1",
      host,
      "x-amz-date": amzDate,
      "x-amz-target": target,
      ...(sessionToken ? { "x-amz-security-token": sessionToken } : {}),
    };
    const signedHeaders = Object.keys(headers).sort();
    const canonicalHeaders = signedHeaders.map((key) => `${key}:${headers[key].trim()}`).join("\n");
    const payloadHash = createHash("sha256").update(body).digest("hex");
    const canonicalRequest = [
      "POST", "/", "", canonicalHeaders, signedHeaders.join(";"), payloadHash,
    ].join("\n");
    const scope = `${date}/${region}/textract/aws4_request`;
    const stringToSign = [
      "AWS4-HMAC-SHA256", amzDate, scope,
      createHash("sha256").update(canonicalRequest).digest("hex"),
    ].join("\n");
    const signature = createHmac("sha256", awsSigningKey(secretKey, date, region))
      .update(stringToSign).digest("hex");
    headers.authorization = `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signedHeaders.join(";")}, Signature=${signature}`;

    const response = await fetch(`https://${host}/`, {
      method: "POST",
      headers,
      body,
      signal: AbortSignal.timeout(20_000),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result?.Message || "AWS Textract could not recognize this handwriting.");
    }
    return (result.Blocks || [])
      .filter((block) => block.BlockType === "LINE" && typeof block.Text === "string")
      .map((block) => block.Text)
      .join("\n");
  }

async function recognizeAssignmentHandwriting(image) {
  const provider = process.env.ASSIGNMENT_OCR_PROVIDER?.toLowerCase();
  if (provider === "google") return googleOcrText(image);
  if (provider === "aws") return awsOcrText(image);
  throw new Error("Cloud OCR is not configured. Set ASSIGNMENT_OCR_PROVIDER to google or aws.");
}

function studentDisplayName(user) {
  return user.user_metadata?.display_name || user.user_metadata?.full_name || user.email || "Student";
}

async function ensureAssignmentSubmission(assignment, user) {
  const { error } = await database.from("assignment_submissions").upsert({
    assignment_id: assignment.id,
    student_user_id: user.id,
    student_display_name: studentDisplayName(user),
  }, {
    onConflict: "assignment_id,student_user_id",
    ignoreDuplicates: true,
  });
  if (error) throw error;
}

async function createStudentAssignmentCopies(assignment) {
  const rows = [];
  const pageSize = 1000;
  for (let page = 1; ; page += 1) {
    const { data, error } = await database.auth.admin.listUsers({ page, perPage: pageSize });
    if (error) throw error;
    const users = data.users || [];
    rows.push(...users
      .filter((user) => userRole(user) === "student" && userClassIds(user).includes(assignment.class_id))
      .map((user) => ({
        assignment_id: assignment.id,
        student_user_id: user.id,
        student_display_name: studentDisplayName(user),
      })));
    if (users.length < pageSize) break;
  }
  for (let start = 0; start < rows.length; start += 250) {
    const { error } = await database.from("assignment_submissions").upsert(rows.slice(start, start + 250), {
      onConflict: "assignment_id,student_user_id",
      ignoreDuplicates: true,
    });
    if (error) throw error;
  }
}

function studentSubmissionResponse(submission) {
  if (!submission) return null;
  const visibleResults = submission.results_published;
  return {
    id: submission.id,
    status: submission.status,
    answers: submission.answers || {},
    submittedAt: submission.submitted_at,
    resultsPublished: visibleResults,
    score: visibleResults ? submission.score : null,
    grades: visibleResults ? submission.grades || {} : {},
    teacherFeedback: visibleResults ? submission.teacher_feedback : "",
    updatedAt: submission.updated_at,
  };
}

async function loadAccessibleAssignment(id, user) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return null;
  const { data: assignment, error } = await database.from("assignments")
    .select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!assignment) return null;
  const role = userRole(user);
  if (role === "teacher" && assignment.teacher_user_id === user.id) return assignment;
  if (role === "student"
    && assignment.status === "published"
    && userClassIds(user).includes(assignment.class_id)) return assignment;
  return null;
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, liveClassroomConfigured: integrationConfigured });
});

app.use(
  "/api/compiler",
  express.json({ limit: process.env.COMPILER_MAX_REQUEST_SIZE || "52mb" }),
  requireSupabaseIntegration,
  authenticate,
);

app.get("/api/compiler/projects", async (req, res, next) => {
  try {
    if (!["student", "teacher"].includes(userRole(req.user))) {
      return res.status(403).json({ error: "Only students and teachers can access compiler projects." });
    }
    const { data, error } = await database.from("compiler_projects")
      .select("id,name,language,class_name,subject,status,current_revision,byte_size,created_at,updated_at")
      .eq("user_id", req.user.id).order("updated_at", { ascending: false });
    if (error) throw error;
    return res.json({ projects: data.map(compilerProjectResponse) });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/compiler/projects", async (req, res, next) => {
  try {
    if (!["student", "teacher"].includes(userRole(req.user))) {
      return res.status(403).json({ error: "Only students and teachers can create compiler projects." });
    }
    if (compilerProjectTooLarge(req.body)) return res.status(413).json({ error: "The project exceeds COMPILER_MAX_PROJECT_BYTES." });
    const project = normalizeCompilerProject(req.body);
    if (!project) return res.status(400).json({ error: "The project is invalid or exceeds the configured project size." });
    const id = typeof req.body?.projectId === "string"
      && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.body.projectId)
      ? req.body.projectId
      : randomUUID();
    const { error } = await database.rpc("create_compiler_project", {
      p_id: id,
      p_user_id: req.user.id,
      p_name: project.name,
      p_language: project.language,
      p_class_name: project.className,
      p_subject: project.subject,
      p_files: project.files,
      p_status: project.status,
      p_byte_size: project.byteSize,
    });
    if (error) {
      const { data: existing, error: loadError } = await database.from("compiler_projects")
        .select("*").eq("id", id).eq("user_id", req.user.id).maybeSingle();
      if (loadError) throw loadError;
      if (!existing) throw error;
      const isSameProject = existing.name === project.name
        && existing.language === project.language
        && existing.class_name === project.className
        && existing.subject === project.subject
        && existing.status === project.status
        && JSON.stringify(existing.files) === JSON.stringify(project.files);
      if (!isSameProject) {
        return res.status(409).json({ error: "This project ID already exists with different content. Your local edits are preserved." });
      }
      return res.status(200).json({ project: compilerProjectResponse(existing) });
    }
    const { data, error: loadError } = await database.from("compiler_projects")
      .select("*").eq("id", id).eq("user_id", req.user.id).single();
    if (loadError) throw loadError;
    return res.status(201).json({ project: compilerProjectResponse(data) });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/compiler/projects/:id", async (req, res, next) => {
  try {
    const { data, error } = await database.from("compiler_projects")
      .select("*").eq("id", req.params.id).eq("user_id", req.user.id).maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: "This project was not found." });
    return res.json({ project: compilerProjectResponse(data) });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/compiler/projects/:id/versions", async (req, res, next) => {
  try {
    const { data: project, error: projectError } = await database.from("compiler_projects")
      .select("id").eq("id", req.params.id).eq("user_id", req.user.id).maybeSingle();
    if (projectError) throw projectError;
    if (!project) return res.status(404).json({ error: "This project was not found." });
    const { data, error } = await database.from("compiler_project_versions")
      .select("revision,byte_size,created_at").eq("project_id", project.id).order("revision", { ascending: false });
    if (error) throw error;
    return res.json({
      versions: data.map((version) => ({
        revision: version.revision,
        size: version.byte_size,
        createdAt: version.created_at,
      })),
    });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/compiler/projects/:id/restore", async (req, res, next) => {
  try {
    const { revision, expectedRevision } = req.body || {};
    if (!Number.isInteger(revision) || revision < 1 || !Number.isInteger(expectedRevision) || expectedRevision < 1) {
      return res.status(400).json({ error: "Choose a valid project version to restore." });
    }
    const { data: ownedProject, error: projectError } = await database.from("compiler_projects")
      .select("id").eq("id", req.params.id).eq("user_id", req.user.id).maybeSingle();
    if (projectError) throw projectError;
    if (!ownedProject) return res.status(404).json({ error: "This project was not found." });
    const { data: version, error: versionError } = await database.from("compiler_project_versions")
      .select("snapshot").eq("project_id", req.params.id).eq("revision", revision).maybeSingle();
    if (versionError) throw versionError;
    if (!version) return res.status(404).json({ error: "This project version was not found." });
    const project = normalizeCompilerProject(version.snapshot);
    if (!project) return res.status(409).json({ error: "This saved version cannot be restored." });
    const { data: saved, error } = await database.rpc("save_compiler_project", {
      p_project_id: req.params.id,
      p_user_id: req.user.id,
      p_expected_revision: expectedRevision,
      p_name: project.name,
      p_language: project.language,
      p_class_name: project.className,
      p_subject: project.subject,
      p_files: project.files,
      p_status: project.status,
      p_byte_size: project.byteSize,
    });
    if (error) throw error;
    if (!saved) return res.status(409).json({ error: "This project changed on another device. Reload it before restoring a version." });
    const { data, error: loadError } = await database.from("compiler_projects")
      .select("*").eq("id", req.params.id).eq("user_id", req.user.id).single();
    if (loadError) throw loadError;
    return res.json({ project: compilerProjectResponse(data) });
  } catch (error) {
    return next(error);
  }
});

app.put("/api/compiler/projects/:id", async (req, res, next) => {
  try {
    if (!["student", "teacher"].includes(userRole(req.user))) {
      return res.status(403).json({ error: "Only students and teachers can update compiler projects." });
    }
    const expectedRevision = req.body?.expectedRevision;
    if (compilerProjectTooLarge(req.body)) return res.status(413).json({ error: "The project exceeds COMPILER_MAX_PROJECT_BYTES." });
    const project = normalizeCompilerProject(req.body);
    if (!project || !Number.isInteger(expectedRevision) || expectedRevision < 1) {
      return res.status(400).json({ error: "The project or expected revision is invalid or exceeds the configured project size." });
    }
    const { data: saved, error } = await database.rpc("save_compiler_project", {
      p_project_id: req.params.id,
      p_user_id: req.user.id,
      p_expected_revision: expectedRevision,
      p_name: project.name,
      p_language: project.language,
      p_class_name: project.className,
      p_subject: project.subject,
      p_files: project.files,
      p_status: project.status,
      p_byte_size: project.byteSize,
    });
    if (error) throw error;
    if (!saved) {
      const { data: current, error: loadError } = await database.from("compiler_projects")
        .select("*").eq("id", req.params.id).eq("user_id", req.user.id).maybeSingle();
      if (loadError) throw loadError;
      if (!current) return res.status(404).json({ error: "This project was not found." });
      return res.status(409).json({ error: "This project changed on another device. Your unsaved edits are preserved locally.", project: compilerProjectResponse(current) });
    }
    const { data, error: loadError } = await database.from("compiler_projects")
      .select("*").eq("id", req.params.id).eq("user_id", req.user.id).single();
    if (loadError) throw loadError;
    return res.json({ project: compilerProjectResponse(data) });
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/compiler/projects/:id", async (req, res, next) => {
  try {
    const { data, error } = await database.from("compiler_projects")
      .delete().eq("id", req.params.id).eq("user_id", req.user.id).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: "This project was not found." });
    return res.json({ deleted: true });
  } catch (error) {
    return next(error);
  }
});

app.use("/api/classrooms", requireIntegration, authenticate);

app.get("/api/classrooms", async (req, res, next) => {
  try {
    const role = userRole(req.user);
    const activeStatus = ["scheduled", "live"];
    if (role === "teacher") {
      const hosted = await database.from("classroom_sessions").select("*")
        .eq("host_user_id", req.user.id).in("status", activeStatus);
      if (hosted.error) throw hosted.error;
      return res.json({ meetings: hosted.data.map((row) => meetingResponse(row, req.user)) });
    }
    if (role !== "student") return res.status(403).json({ error: "Only teachers and enrolled students can access classrooms." });
    const classIds = userClassIds(req.user);
    if (!classIds.length) return res.json({ meetings: [] });
    const { data, error } = await database.from("classroom_sessions").select("*")
      .in("class_id", classIds).in("status", activeStatus).order("created_at", { ascending: false }).limit(25);
    if (error) throw error;
    return res.json({ meetings: data.map((row) => meetingResponse(row, req.user)) });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/classrooms", async (req, res, next) => {
  try {
    const { classId, className, subject, scheduledAt, startNow } = req.body || {};
    if (userRole(req.user) !== "teacher") return res.status(403).json({ error: "Only an authenticated teacher can create a class." });
    if (typeof startNow !== "boolean" || typeof classId !== "string") {
      return res.status(400).json({ error: "Provide a class selection and a valid start or schedule choice." });
    }
    if (!userClassIds(req.user).includes(classId)) return res.status(403).json({ error: "You are not assigned to this class." });
    if (typeof className !== "string" || className.length > 100 || typeof subject !== "string" || subject.trim().length < 1 || subject.length > 120) {
      return res.status(400).json({ error: "Provide a valid class name and subject." });
    }
    let scheduledDate = null;
    if (!startNow) {
      scheduledDate = new Date(scheduledAt);
      if (!scheduledAt || Number.isNaN(scheduledDate.getTime()) || scheduledDate <= new Date()) {
        return res.status(400).json({ error: "Choose a future date and time for the scheduled class." });
      }
    }
    const id = randomUUID();
    const row = {
      id,
      host_user_id: req.user.id,
      class_id: classId,
      class_name: className,
      subject: subject.trim(),
      livekit_room_name: `rakini-${id}`,
      status: startNow ? "live" : "scheduled",
      scheduled_at: scheduledDate?.toISOString() || null,
      started_at: startNow ? new Date().toISOString() : null,
    };
    const { data, error } = await database.from("classroom_sessions").insert(row).select("*").single();
    if (error) throw error;
    if (startNow) {
      try {
        await provisionRoom(data);
      } catch (roomError) {
        const { error: rollbackError } = await database.from("classroom_sessions").delete().eq("id", id);
        if (rollbackError) console.error("Could not remove the failed classroom record.", rollbackError);
        throw roomError;
      }
    }
    return res.status(201).json({ meeting: meetingResponse(data, req.user) });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/classrooms/:id", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom link is not available." });
    if (!mayAccessSession(req.user, meeting)) return res.status(403).json({ error: "You are not enrolled in this class." });
    return res.json({ meeting: meetingResponse(meeting, req.user) });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/classrooms/:id/start", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (userRole(req.user) !== "teacher" || meeting.host_user_id !== req.user.id) {
      return res.status(403).json({ error: "Only the meeting's teacher can start it." });
    }
    if (meeting.status !== "scheduled") return res.status(409).json({ error: "This classroom is not scheduled." });
    await provisionRoom(meeting);
    const { data, error } = await database.from("classroom_sessions")
      .update({ status: "live", started_at: new Date().toISOString() })
      .eq("id", meeting.id).select("*").single();
    if (error) throw error;
    return res.json({ meeting: meetingResponse(data, req.user) });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/classrooms/:id/token", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (!mayAccessSession(req.user, meeting)) return res.status(403).json({ error: "You are not enrolled in this class." });
    if (meeting.status !== "live") return res.status(409).json({ error: "The teacher has not started this class." });
    const teacher = userRole(req.user) === "teacher" && meeting.host_user_id === req.user.id;
    let cameraEnabled = true;
    let microphoneApproved = false;
    if (!teacher) {
      const [cameraResult, speakerResult] = await Promise.all([
        database.from("classroom_camera_permissions")
          .select("camera_enabled")
          .eq("meeting_id", meeting.id)
          .eq("student_user_id", req.user.id)
          .maybeSingle(),
        database.from("classroom_speaker_state")
          .select("active_student_id")
          .eq("meeting_id", meeting.id)
          .maybeSingle(),
      ]);
      if (cameraResult.error) throw cameraResult.error;
      if (speakerResult.error) throw speakerResult.error;
      cameraEnabled = cameraResult.data?.camera_enabled !== false;
      microphoneApproved = speakerResult.data?.active_student_id === req.user.id;
    }
    const displayName = req.user.user_metadata?.display_name || req.user.user_metadata?.full_name || req.user.email || "Class participant";
    const token = new AccessToken(process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET, {
      identity: req.user.id,
      name: displayName,
      ttl: "3h",
      metadata: JSON.stringify({ role: teacher ? "teacher" : "student" }),
    });
    token.addGrant({
      roomJoin: true,
      room: meeting.livekit_room_name,
      canSubscribe: true,
      canPublish: true,
      ...(!teacher ? {
        canPublishSources: [
          ...(cameraEnabled ? [TrackSource.CAMERA] : []),
          ...(microphoneApproved ? [TrackSource.MICROPHONE] : []),
        ],
      } : {}),
      canPublishData: true,
    });
    return res.json({ token: await token.toJwt(), serverUrl: process.env.LIVEKIT_PUBLIC_URL, teacher });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/classrooms/:id/participants/:identity/camera", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (userRole(req.user) !== "teacher" || meeting.host_user_id !== req.user.id) {
      return res.status(403).json({ error: "Only the host can change student camera permissions." });
    }
    if (meeting.status !== "live") return res.status(409).json({ error: "Camera permissions can only be changed during a live class." });
    if (typeof req.body?.enabled !== "boolean") return res.status(400).json({ error: "Camera permission must be enabled or disabled." });
    if (!await validateStudentInClass(req.params.identity, meeting.class_id)) {
      return res.status(404).json({ error: "The participant is not enrolled in this class." });
    }
    const { data: previous, error: readError } = await database.from("classroom_camera_permissions")
      .select("camera_enabled")
      .eq("meeting_id", meeting.id)
      .eq("student_user_id", req.params.identity)
      .maybeSingle();
    if (readError) throw readError;
    const { error: saveError } = await database.from("classroom_camera_permissions").upsert({
      meeting_id: meeting.id,
      student_user_id: req.params.identity,
      camera_enabled: req.body.enabled,
      updated_at: new Date().toISOString(),
    }, { onConflict: "meeting_id,student_user_id" });
    if (saveError) throw saveError;
    let connected = false;
    try {
      connected = await participantIsConnected(meeting.livekit_room_name, req.params.identity);
      if (connected) {
        await setParticipantCamera(meeting.id, meeting.livekit_room_name, req.params.identity, req.body.enabled);
      }
    } catch (permissionError) {
      const rollback = previous
        ? await database.from("classroom_camera_permissions").update({
          camera_enabled: previous.camera_enabled,
          updated_at: new Date().toISOString(),
        }).eq("meeting_id", meeting.id).eq("student_user_id", req.params.identity)
        : await database.from("classroom_camera_permissions").delete()
          .eq("meeting_id", meeting.id).eq("student_user_id", req.params.identity);
      if (rollback.error) console.error("Could not roll back the failed camera permission update.", rollback.error);
      if (connected) {
        try {
          await setParticipantCamera(meeting.id, meeting.livekit_room_name, req.params.identity, previous?.camera_enabled !== false);
        } catch (rollbackError) {
          console.error("Could not restore the participant's LiveKit camera permission.", rollbackError);
        }
      }
      throw permissionError;
    }
    return res.json({ cameraEnabled: req.body.enabled });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/classrooms/:id/participants/mute-all", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (userRole(req.user) !== "teacher" || meeting.host_user_id !== req.user.id) {
      return res.status(403).json({ error: "Only the host can mute students." });
    }
    if (meeting.status !== "live") return res.status(409).json({ error: "Students can only be muted during a live class." });
    const [participants, speakerResult] = await Promise.all([
      roomService.listParticipants(meeting.livekit_room_name),
      database.from("classroom_speaker_state").select("active_student_id").eq("meeting_id", meeting.id).maybeSingle(),
    ]);
    if (speakerResult.error) throw speakerResult.error;
    const students = participants.filter((participant) => participant.identity !== meeting.host_user_id);
    const results = await Promise.allSettled(students.map((participant) => (
      setParticipantMicrophone(meeting.id, meeting.livekit_room_name, participant.identity, false)
    )));
    const failures = results.filter((result) => result.status === "rejected");
    if (failures.length) {
      console.error("Could not mute every student in the classroom.", failures.map((result) => result.reason));
      throw new Error(`Could not mute ${failures.length} of ${students.length} student microphones.`);
    }
    const activeSpeakerId = speakerResult.data?.active_student_id;
    if (activeSpeakerId) {
      const { error: lowerError } = await database.rpc("lower_classroom_hand", {
        p_meeting_id: meeting.id,
        p_student_id: activeSpeakerId,
      });
      if (lowerError) throw lowerError;
    }
    return res.json({ mutedCount: students.length });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/classrooms/:id/hand", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (userRole(req.user) !== "student" || !mayAccessSession(req.user, meeting)) {
      return res.status(403).json({ error: "Only enrolled students can raise a hand." });
    }
    if (meeting.status !== "live") return res.status(409).json({ error: "Hands can only be raised during a live class." });
    await roomService.getParticipant(meeting.livekit_room_name, req.user.id);
    const { data: queueId, error } = await database.rpc("raise_classroom_hand", {
      p_meeting_id: meeting.id,
      p_student_id: req.user.id,
    });
    if (error) throw error;
    return res.status(201).json({ raised: true, queueId });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/classrooms/:id/hand", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (userRole(req.user) !== "student" || !mayAccessSession(req.user, meeting)) {
      return res.status(403).json({ error: "Only enrolled students can view their hand status." });
    }
    const { data, error } = await database.from("classroom_hand_queue")
      .select("id").eq("meeting_id", meeting.id).eq("student_user_id", req.user.id).maybeSingle();
    if (error) throw error;
    return res.json({ raised: Boolean(data) });
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/classrooms/:id/hand", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (userRole(req.user) !== "student" || !mayAccessSession(req.user, meeting)) {
      return res.status(403).json({ error: "Only enrolled students can lower their hand." });
    }
    if (meeting.status !== "live") return res.status(409).json({ error: "Hands can only be lowered during a live class." });
    if (await participantIsConnected(meeting.livekit_room_name, req.user.id)) {
      await setParticipantMicrophone(meeting.id, meeting.livekit_room_name, req.user.id, false);
    }
    const { error } = await database.rpc("lower_classroom_hand", {
      p_meeting_id: meeting.id,
      p_student_id: req.user.id,
    });
    if (error) throw error;
    return res.json({ raised: false });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/classrooms/:id/speaking-queue", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (userRole(req.user) !== "teacher" || meeting.host_user_id !== req.user.id) {
      return res.status(403).json({ error: "Only the host can view the speaking queue." });
    }
    if (meeting.status !== "live") return res.status(409).json({ error: "The speaking queue is only available during a live class." });
    const [queueResult, speakerResult, liveParticipants] = await Promise.all([
      database.from("classroom_hand_queue").select("student_user_id,raised_at,id").eq("meeting_id", meeting.id).order("id"),
      database.from("classroom_speaker_state").select("active_student_id").eq("meeting_id", meeting.id).maybeSingle(),
      roomService.listParticipants(meeting.livekit_room_name),
    ]);
    if (queueResult.error) throw queueResult.error;
    if (speakerResult.error) throw speakerResult.error;
    const connectedIds = new Set(liveParticipants.map((participant) => participant.identity));
    const queued = queueResult.data.filter((entry) => connectedIds.has(entry.student_user_id));
    const staleEntries = queueResult.data.filter((entry) => !connectedIds.has(entry.student_user_id));
    const staleResults = await Promise.all(staleEntries.map((entry) => database.rpc("lower_classroom_hand", {
      p_meeting_id: meeting.id,
      p_student_id: entry.student_user_id,
    })));
    const staleError = staleResults.find((result) => result.error)?.error;
    if (staleError) throw staleError;
    let activeSpeakerId = speakerResult.data?.active_student_id || null;
    if (activeSpeakerId && !connectedIds.has(activeSpeakerId)) {
      const { error } = await database.rpc("lower_classroom_hand", {
        p_meeting_id: meeting.id,
        p_student_id: activeSpeakerId,
      });
      if (error) throw error;
      activeSpeakerId = null;
    }
    return res.json({
      queue: queued.map(({ student_user_id, raised_at }) => ({ studentId: student_user_id, raisedAt: raised_at })),
      activeSpeakerId,
    });
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/classrooms/:id/participants/:identity/hand", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (userRole(req.user) !== "teacher" || meeting.host_user_id !== req.user.id) {
      return res.status(403).json({ error: "Only the host can dismiss a raised hand." });
    }
    if (meeting.status !== "live") return res.status(409).json({ error: "Hands can only be dismissed during a live class." });
    if (!await validateStudentInClass(req.params.identity, meeting.class_id)) {
      return res.status(404).json({ error: "The participant is not enrolled in this class." });
    }
    if (await participantIsConnected(meeting.livekit_room_name, req.params.identity)) {
      await setParticipantMicrophone(meeting.id, meeting.livekit_room_name, req.params.identity, false);
    }
    const { error } = await database.rpc("lower_classroom_hand", {
      p_meeting_id: meeting.id,
      p_student_id: req.params.identity,
    });
    if (error) throw error;
    return res.json({ dismissed: true });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/classrooms/:id/speakers/:identity", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (userRole(req.user) !== "teacher" || meeting.host_user_id !== req.user.id) {
      return res.status(403).json({ error: "Only the host can approve a student to speak." });
    }
    if (meeting.status !== "live") return res.status(409).json({ error: "Speaking permission is only available during a live class." });
    if (!await validateStudentInClass(req.params.identity, meeting.class_id)) {
      return res.status(404).json({ error: "The participant is not enrolled in this class." });
    }
    await roomService.getParticipant(meeting.livekit_room_name, req.params.identity);
    const { error: grantError } = await database.rpc("grant_classroom_speaker", {
      p_meeting_id: meeting.id,
      p_student_id: req.params.identity,
    });
    if (grantError) return res.status(409).json({ error: "Only the first student in the raised-hand queue can speak, and only one student can speak at a time." });
    try {
      await setParticipantMicrophone(meeting.id, meeting.livekit_room_name, req.params.identity, true);
    } catch (permissionError) {
      try {
        await setParticipantMicrophone(meeting.id, meeting.livekit_room_name, req.params.identity, false);
      } catch (revokeError) {
        console.error("Could not revoke microphone access after a failed speaking grant.", revokeError);
      }
      const { error: rollbackError } = await database.rpc("lower_classroom_hand", {
        p_meeting_id: meeting.id,
        p_student_id: req.params.identity,
      });
      if (rollbackError) console.error("Could not release the failed speaking grant.", rollbackError);
      throw permissionError;
    }
    return res.json({ activeSpeakerId: req.params.identity });
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/classrooms/:id/speakers/:identity", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (userRole(req.user) !== "teacher" || meeting.host_user_id !== req.user.id) {
      return res.status(403).json({ error: "Only the host can end a student's speaking turn." });
    }
    const { data: speakerState, error: stateError } = await database.from("classroom_speaker_state")
      .select("active_student_id").eq("meeting_id", meeting.id).maybeSingle();
    if (stateError) throw stateError;
    if (meeting.status !== "live") return res.status(409).json({ error: "This classroom is no longer live." });
    if (speakerState?.active_student_id !== req.params.identity) {
      return res.status(409).json({ error: "This student does not currently have the speaking turn." });
    }
    if (await participantIsConnected(meeting.livekit_room_name, req.params.identity)) {
      await setParticipantMicrophone(meeting.id, meeting.livekit_room_name, req.params.identity, false);
    }
    const { error } = await database.rpc("lower_classroom_hand", {
      p_meeting_id: meeting.id,
      p_student_id: req.params.identity,
    });
    if (error) throw error;
    return res.json({ activeSpeakerId: null });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/classrooms/:id/end", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (userRole(req.user) !== "teacher" || meeting.host_user_id !== req.user.id) {
      return res.status(403).json({ error: "Only the meeting's teacher can end it." });
    }
    const { data, error } = await database.from("classroom_sessions")
      .update({ status: "ended", ended_at: new Date().toISOString() })
      .eq("id", meeting.id).select("*").single();
    if (error) throw error;
    const [queueCleanup, speakerCleanup] = await Promise.all([
      database.from("classroom_hand_queue").delete().eq("meeting_id", meeting.id),
      database.from("classroom_speaker_state").delete().eq("meeting_id", meeting.id),
    ]);
    if (queueCleanup.error) throw queueCleanup.error;
    if (speakerCleanup.error) throw speakerCleanup.error;
    await roomService.deleteRoom(meeting.livekit_room_name);
    return res.json({ meeting: meetingResponse(data, req.user) });
  } catch (error) {
    return next(error);
  }
});

app.use("/api/assignments", requireSupabaseIntegration, authenticate);

app.post("/api/assignments/ocr", async (req, res) => {
  if (userRole(req.user) !== "teacher") return res.status(403).json({ error: "Only teachers can recognize assignment questions." });
  if (!userClassIds(req.user).length) return res.status(403).json({ error: "You are not assigned to a class." });
  const image = req.body?.image;
  if (typeof image !== "string" || image.length > 6_000_000
    || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(image)) {
    return res.status(400).json({ error: "Provide one PNG handwriting page within the 6 MB limit." });
  }
  const provider = process.env.ASSIGNMENT_OCR_PROVIDER?.toLowerCase();
  if (!["google", "aws"].includes(provider)) {
    return res.status(503).json({ error: "Institutional OCR is not configured. Choose Google Cloud Vision or AWS Textract." });
  }
  if (!allowAssignmentOcrRequest(req.user.id)) {
    return res.status(429).json({ error: "OCR request limit reached. Please wait before recognizing more handwriting." });
  }
  try {
    const recognizedText = await recognizeAssignmentHandwriting(image.slice(image.indexOf(",") + 1));
    return res.json({ recognizedText });
  } catch (error) {
    console.error("Assignment handwriting recognition failed.", error);
    return res.status(502).json({ error: error.message || "Handwriting recognition is temporarily unavailable." });
  }
});

app.get("/api/assignments", async (req, res, next) => {
  try {
    const role = userRole(req.user);
    let query = database.from("assignments")
      .select("id,teacher_user_id,class_id,class_name,subject,title,instructions,due_at,status,question_count,created_at,updated_at");
    if (role === "teacher") {
      query = query.eq("teacher_user_id", req.user.id);
    } else if (role === "student") {
      const classIds = userClassIds(req.user);
      if (!classIds.length) return res.json({ assignments: [] });
      query = query.eq("status", "published").in("class_id", classIds);
    } else {
      return res.status(403).json({ error: "Only teachers and students can access assignments." });
    }
    const { data: assignments, error } = await query.order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    if (!assignments.length) return res.json({ assignments: [] });

    if (role === "student") {
      const { error: copyError } = await database.from("assignment_submissions").upsert(assignments.map((assignment) => ({
        assignment_id: assignment.id,
        student_user_id: req.user.id,
        student_display_name: studentDisplayName(req.user),
      })), {
        onConflict: "assignment_id,student_user_id",
        ignoreDuplicates: true,
      });
      if (copyError) throw copyError;
    }

    let submissionQuery = database.from("assignment_submissions")
      .select("assignment_id,student_user_id,status,score,results_published");
    if (role === "student") submissionQuery = submissionQuery.eq("student_user_id", req.user.id);
    else submissionQuery = submissionQuery.in("assignment_id", assignments.map((assignment) => assignment.id));
    const { data: submissions, error: submissionError } = await submissionQuery;
    if (submissionError) throw submissionError;

    const summaries = new Map();
    for (const submission of submissions) {
      const current = summaries.get(submission.assignment_id) || { submitted: 0, reviewed: 0 };
      if (submission.status !== "draft") current.submitted += 1;
      if (submission.status === "graded") current.reviewed += 1;
      summaries.set(submission.assignment_id, current);
    }
    return res.json({
      assignments: assignments.map((assignment) => ({
        ...assignment,
        questionCount: assignment.question_count,
        ...(role === "student" ? {
          submission: submissions.find((item) => item.assignment_id === assignment.id)
            ? {
              status: submissions.find((item) => item.assignment_id === assignment.id).status,
              score: submissions.find((item) => item.assignment_id === assignment.id).results_published
                ? submissions.find((item) => item.assignment_id === assignment.id).score
                : null,
              resultsPublished: submissions.find((item) => item.assignment_id === assignment.id).results_published,
            }
            : null,
        } : { submissions: summaries.get(assignment.id) || { submitted: 0, reviewed: 0 } }),
      })),
    });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/assignments", async (req, res, next) => {
  try {
    if (userRole(req.user) !== "teacher") return res.status(403).json({ error: "Only teachers can create assignments." });
    const { title, subject, classId, className, instructions = "", dueAt = null, status = "draft" } = req.body || {};
    const questions = normalizeQuestions(req.body?.questions);
    if (!userClassIds(req.user).includes(classId)) return res.status(403).json({ error: "You are not assigned to this class." });
    if (typeof title !== "string" || !title.trim() || title.length > 180) return res.status(400).json({ error: "Add an assignment title of 180 characters or fewer." });
    if (typeof subject !== "string" || !subject.trim() || subject.length > 120) return res.status(400).json({ error: "Add a subject of 120 characters or fewer." });
    if (typeof className !== "string" || !className.trim() || className.length > 120) return res.status(400).json({ error: "Choose a valid class." });
    if (typeof instructions !== "string" || instructions.length > 5000) return res.status(400).json({ error: "Instructions must be 5,000 characters or fewer." });
    if (!questions) return res.status(400).json({ error: "Add 1–30 questions with unique IDs, prompt text or diagrams, and valid point values." });
    if (!["draft", "published"].includes(status)) return res.status(400).json({ error: "Choose draft or published status." });
    const dueDate = dueAt == null || dueAt === "" ? null : new Date(dueAt);
    if (dueDate && Number.isNaN(dueDate.getTime())) return res.status(400).json({ error: "Enter a valid assignment due date." });

    const { data, error } = await database.from("assignments").insert({
      teacher_user_id: req.user.id,
      class_id: classId,
      class_name: className.trim(),
      subject: subject.trim(),
      title: title.trim(),
      instructions: instructions.trim(),
      due_at: dueDate?.toISOString() || null,
      status: status === "published" ? "draft" : status,
      questions,
      question_count: questions.length,
    }).select("*").single();
    if (error) throw error;
    if (status === "published") {
      await createStudentAssignmentCopies(data);
      const { data: published, error: publishError } = await database.from("assignments")
        .update({ status: "published", updated_at: new Date().toISOString() })
        .eq("id", data.id).select("*").single();
      if (publishError) throw publishError;
      return res.status(201).json({ assignment: published });
    }
    return res.status(201).json({ assignment: data });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/assignments/:id/publish", async (req, res, next) => {
  try {
    if (userRole(req.user) !== "teacher") return res.status(403).json({ error: "Only teachers can publish assignments." });
    const assignment = await loadAccessibleAssignment(req.params.id, req.user);
    if (!assignment || assignment.teacher_user_id !== req.user.id) return res.status(404).json({ error: "This assignment was not found." });
    if (assignment.status === "published") return res.json({ assignment });
    await createStudentAssignmentCopies(assignment);
    const { data, error } = await database.from("assignments")
      .update({ status: "published", updated_at: new Date().toISOString() })
      .eq("id", assignment.id).eq("teacher_user_id", req.user.id).select("*").single();
    if (error) throw error;
    return res.json({ assignment: data });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/assignments/:id", async (req, res, next) => {
  try {
    const assignment = await loadAccessibleAssignment(req.params.id, req.user);
    if (!assignment) return res.status(404).json({ error: "This assignment is not available to your account." });
    if (userRole(req.user) !== "student") return res.json({ assignment });
    await ensureAssignmentSubmission(assignment, req.user);
    const { data: submission, error } = await database.from("assignment_submissions")
      .select("*").eq("assignment_id", assignment.id).eq("student_user_id", req.user.id).single();
    if (error) throw error;
    return res.json({ assignment, submission: studentSubmissionResponse(submission) });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/assignments/:id/submissions", async (req, res, next) => {
  try {
    if (userRole(req.user) !== "teacher") return res.status(403).json({ error: "Only teachers can review submissions." });
    const assignment = await loadAccessibleAssignment(req.params.id, req.user);
    if (!assignment || assignment.teacher_user_id !== req.user.id) return res.status(404).json({ error: "This assignment was not found." });
    const { data, error } = await database.from("assignment_submissions")
      .select("*").eq("assignment_id", assignment.id)
      .order("submitted_at", { ascending: false, nullsFirst: false });
    if (error) throw error;
    return res.json({ submissions: data });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/assignments/:id/submission/answer", async (req, res, next) => {
  try {
    if (userRole(req.user) !== "student") return res.status(403).json({ error: "Only students can write assignment answers." });
    const assignment = await loadAccessibleAssignment(req.params.id, req.user);
    if (!assignment) return res.status(404).json({ error: "This assignment is not available to your account." });
    const { questionId, answerText = "", document = null } = req.body || {};
    if (!assignment.questions.some((question) => question.id === questionId)) return res.status(400).json({ error: "This question does not belong to the assignment." });
    if (typeof answerText !== "string" || answerText.length > 50000 || !validDocument(document)) {
      return res.status(400).json({ error: "The answer is invalid or too large to save." });
    }
    await ensureAssignmentSubmission(assignment, req.user);
    const { data: saved, error } = await database.rpc("save_assignment_answer", {
      p_assignment_id: assignment.id,
      p_student_user_id: req.user.id,
      p_question_id: questionId,
      p_answer: { text: answerText, document, updatedAt: new Date().toISOString() },
    });
    if (error) throw error;
    if (!saved) return res.status(409).json({ error: "Submitted assignments can no longer be edited." });
    return res.json({ saved: true });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/assignments/:id/submit", async (req, res, next) => {
  try {
    if (userRole(req.user) !== "student") return res.status(403).json({ error: "Only students can submit assignments." });
    const assignment = await loadAccessibleAssignment(req.params.id, req.user);
    if (!assignment) return res.status(404).json({ error: "This assignment is not available to your account." });
    await ensureAssignmentSubmission(assignment, req.user);
    const { data: submission, error: loadError } = await database.from("assignment_submissions")
      .select("*").eq("assignment_id", assignment.id).eq("student_user_id", req.user.id).single();
    if (loadError) throw loadError;
    if (submission.status !== "draft") return res.status(409).json({ error: "This assignment has already been submitted." });
    const incomplete = assignment.questions.filter((question) => {
      const answer = submission.answers?.[question.id];
      return !answer || (!answer.text?.trim() && !documentHasContent(answer.document));
    });
    if (incomplete.length) return res.status(400).json({ error: `Answer all ${incomplete.length} remaining question${incomplete.length === 1 ? "" : "s"} before submitting.` });
    const submittedAt = new Date().toISOString();
    const { data, error } = await database.from("assignment_submissions")
      .update({
        status: "submitted",
        submitted_at: submittedAt,
        student_display_name: studentDisplayName(req.user),
        updated_at: submittedAt,
      }).eq("id", submission.id).eq("status", "draft").select("*").maybeSingle();
    if (error) throw error;
    if (!data) return res.status(409).json({ error: "This assignment has already been submitted." });
    return res.json({ submission: studentSubmissionResponse(data) });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/assignments/:id/submissions/:submissionId/grade", async (req, res, next) => {
  try {
    if (userRole(req.user) !== "teacher") return res.status(403).json({ error: "Only teachers can grade assignments." });
    const assignment = await loadAccessibleAssignment(req.params.id, req.user);
    if (!assignment || assignment.teacher_user_id !== req.user.id) return res.status(404).json({ error: "This assignment was not found." });
    const { data: submission, error: loadError } = await database.from("assignment_submissions")
      .select("*").eq("id", req.params.submissionId).eq("assignment_id", assignment.id).maybeSingle();
    if (loadError) throw loadError;
    if (!submission) return res.status(404).json({ error: "This student's submission was not found." });
    if (submission.status === "draft") return res.status(409).json({ error: "This student has not submitted the assignment yet." });

    const { grades: requestedGrades, teacherFeedback = "", publishResults = false } = req.body || {};
    if (!requestedGrades || typeof requestedGrades !== "object" || Array.isArray(requestedGrades)) {
      return res.status(400).json({ error: "Provide marks and feedback for the assignment questions." });
    }
    if (typeof teacherFeedback !== "string" || teacherFeedback.length > 10000) return res.status(400).json({ error: "Overall feedback must be 10,000 characters or fewer." });
    if (typeof publishResults !== "boolean") return res.status(400).json({ error: "Result publication must be true or false." });
    const grades = {};
    for (const [questionId, grade] of Object.entries(requestedGrades)) {
      const question = assignment.questions.find((item) => item.id === questionId);
      if (!question || !grade || typeof grade !== "object") return res.status(400).json({ error: "A grade refers to an unknown question." });
      const score = Number(grade.score);
      if (!Number.isFinite(score) || score < 0 || score > question.maxPoints) {
        return res.status(400).json({ error: `Marks for each question must be between 0 and ${question.maxPoints}.` });
      }
      if (typeof (grade.feedback || "") !== "string" || (grade.feedback || "").length > 5000 || !validDocument(grade.correctionDocument)) {
        return res.status(400).json({ error: "Question feedback or correction is invalid." });
      }
      grades[questionId] = {
        score,
        feedback: grade.feedback || "",
        correctionDocument: grade.correctionDocument || null,
      };
    }
    if (publishResults && assignment.questions.some((question) => !grades[question.id])) {
      return res.status(400).json({ error: "Enter a mark for every question before publishing results." });
    }
    const score = Object.values(grades).reduce((total, grade) => total + grade.score, 0);
    const { data, error } = await database.from("assignment_submissions")
      .update({
        grades,
        teacher_feedback: teacherFeedback.trim(),
        score,
        status: publishResults ? "graded" : "submitted",
        graded_at: publishResults ? new Date().toISOString() : submission.graded_at,
        results_published: Boolean(publishResults),
        updated_at: new Date().toISOString(),
      }).eq("id", submission.id).select("*").single();
    if (error) throw error;
    return res.json({ submission: data });
  } catch (error) {
    return next(error);
  }
});

app.use((error, _req, res, _next) => {
  console.error("Classroom API request failed.", error);
  if (res.headersSent) return;
  if (error.type === "entity.too.large") {
    return res.status(413).json({ error: "The request exceeds the configured project upload limit." });
  }
  return res.status(500).json({ error: "The classroom service could not complete this request." });
});

app.listen(port, () => {
  console.log(`Rakini classroom API listening on http://localhost:${port}`);
  if (!integrationConfigured) console.warn("LiveKit API disabled; configure the server environment to enable real classrooms.");
});
