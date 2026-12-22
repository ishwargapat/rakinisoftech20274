import { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Check,
  Code2,
  CircleAlert,
  Hand,
  Headphones,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  PhoneOff,
  Send,
  Shield,
  UsersRound,
  Volume2,
  Wifi,
} from "lucide-react";
import {
  ConnectionState,
  ConnectionQuality,
  Room,
  RoomEvent,
  Track,
  VideoPresets,
} from "livekit-client";
import { liveKitRequest } from "./livekitApi.js";
import OnlineCompiler from "./OnlineCompiler.jsx";

const audioCaptureDefaults = {
  autoGainControl: true,
  echoCancellation: true,
  noiseSuppression: true,
  voiceIsolation: true,
};
const LIVEKIT_SOURCE_CAMERA = 1;
const LIVEKIT_SOURCE_MICROPHONE = 2;
const LIVE_CODE_CHUNK_SIZE = 8 * 1024;
const LIVE_CODE_MAX_BYTES = 52 * 1024 * 1024;

function base64FromBytes(bytes) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x4000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x4000));
  }
  return btoa(binary);
}

function bytesFromBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function MediaElement({ track, kind, label }) {
  const elementRef = useRef(null);
  useEffect(() => {
    if (!track || !elementRef.current) return undefined;
    track.attach(elementRef.current);
    return () => track.detach(elementRef.current);
  }, [track]);

  if (kind === "audio") return <audio ref={elementRef} autoPlay />;
  return <video ref={elementRef} autoPlay playsInline muted={label === "You"} aria-label={`${label} camera`} />;
}

function ParticipantVideo({ participant }) {
  const camera = participant.getTrackPublication(Track.Source.Camera)?.track;
  const screen = participant.getTrackPublication(Track.Source.ScreenShare)?.track;
  const track = screen || camera;
  const label = participant.isLocal ? "You" : participant.name || "Class participant";
  const quality = participant.connectionQuality;
  return (
    <article className={`livekit-video-tile${participant.isSpeaking ? " livekit-speaking" : ""}`}>
      {track ? <MediaElement track={track} kind="video" label={label} /> : <div className="livekit-avatar-placeholder">{(label.match(/\b\w/g) || ["?"]).slice(0, 2).join("").toUpperCase()}</div>}
      <div className="livekit-video-caption"><span>{label}{participant.isLocal ? " · You" : ""}</span><span>{quality && quality !== ConnectionQuality.Unknown ? quality : ""}</span></div>
      {participant.isSpeaking && <i className="livekit-speaking-indicator" aria-label="Speaking" />}
    </article>
  );
}

function connectionLabel(state) {
  if (state === ConnectionState.Connected) return "Connected";
  if (state === ConnectionState.Reconnecting) return "Reconnecting";
  if (state === ConnectionState.Connecting) return "Connecting";
  return "Disconnected";
}

export default function LiveKitClassroom({ meeting, auth, role, onLeave, onEnd, children }) {
  const [room, setRoom] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [connectionState, setConnectionState] = useState(ConnectionState.Disconnected);
  const [error, setError] = useState("");
  const [controlNotice, setControlNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [micEnabled, setMicEnabled] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [screenEnabled, setScreenEnabled] = useState(false);
  const [audioPlaybackBlocked, setAudioPlaybackBlocked] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [hands, setHands] = useState([]);
  const [activeSpeakerId, setActiveSpeakerId] = useState(null);
  const [speakerBusy, setSpeakerBusy] = useState(false);
  const [muteAllBusy, setMuteAllBusy] = useState(false);
  const [cameraPermissionBusy, setCameraPermissionBusy] = useState("");
  const [cameraPermissions, setCameraPermissions] = useState({});
  const [chatText, setChatText] = useState("");
  const [chat, setChat] = useState([]);
  const [quality, setQuality] = useState(ConnectionQuality.Unknown);
  const [deviceStatus, setDeviceStatus] = useState("");
  const [microphoneLevel, setMicrophoneLevel] = useState(0);
  const [teacherCodingActive, setTeacherCodingActive] = useState(false);
  const [hasLiveCodingStarted, setHasLiveCodingStarted] = useState(false);
  const [teacherLiveProject, setTeacherLiveProject] = useState(null);
  const [liveCodingExpanded, setLiveCodingExpanded] = useState(true);
  const [liveCodingMaximized, setLiveCodingMaximized] = useState(false);
  const [liveCodingStatus, setLiveCodingStatus] = useState("Connected");
  const liveCodeTransfersRef = useRef(new Map());
  const livePublishTimerRef = useRef(0);
  const livePublishRunningRef = useRef(false);
  const latestLiveProjectRef = useRef(null);
  const lastPublishedLiveProjectRef = useRef(null);
  const teacherCodingActiveRef = useRef(teacherCodingActive);
  const teacherLiveProjectRef = useRef(null);
  teacherCodingActiveRef.current = teacherCodingActive;
  const previewRef = useRef(null);
  const previewStreamRef = useRef(null);
  const microphoneContextRef = useRef(null);
  const microphoneFrameRef = useRef(0);
  const audioContextRef = useRef(null);
  const isTeacher = role === "teacher";

  useEffect(() => {
    liveCodeTransfersRef.current.clear();
    latestLiveProjectRef.current = null;
    lastPublishedLiveProjectRef.current = null;
    teacherLiveProjectRef.current = null;
    setCameraPermissions({});
  }, [meeting.id]);

  useEffect(() => {
    if (previewRef.current && previewStreamRef.current) {
      previewRef.current.srcObject = previewStreamRef.current;
    }
  }, [deviceStatus]);

  const allowedSources = useMemo(() => (
    room?.localParticipant.permissions?.canPublishSources || []
  ), [room, participants, connectionState, micEnabled, cameraEnabled]);

  function stopDevicePreview() {
    previewStreamRef.current?.getTracks().forEach((track) => track.stop());
    previewStreamRef.current = null;
    window.cancelAnimationFrame(microphoneFrameRef.current);
    if (microphoneContextRef.current && microphoneContextRef.current.state !== "closed") microphoneContextRef.current.close();
    microphoneContextRef.current = null;
    setMicrophoneLevel(0);
  }

  function refreshParticipants(activeRoom) {
    const allParticipants = [
      activeRoom.localParticipant,
      ...activeRoom.remoteParticipants.values(),
    ];
    setParticipants(allParticipants);
    setMicEnabled(activeRoom.localParticipant.isMicrophoneEnabled);
    setCameraEnabled(activeRoom.localParticipant.isCameraEnabled);
    setScreenEnabled(activeRoom.localParticipant.isScreenShareEnabled);
    setQuality(activeRoom.localParticipant.connectionQuality);
  }

  useEffect(() => () => {
    window.clearTimeout(livePublishTimerRef.current);
    liveCodeTransfersRef.current.clear();
    previewStreamRef.current?.getTracks().forEach((track) => track.stop());
    window.cancelAnimationFrame(microphoneFrameRef.current);
    if (microphoneContextRef.current && microphoneContextRef.current.state !== "closed") microphoneContextRef.current.close();
    if (audioContextRef.current && audioContextRef.current.state !== "closed") audioContextRef.current.close();
    room?.disconnect();
  }, [room]);

  useEffect(() => {
    if (!room) return undefined;
    let active = true;
    async function refreshSpeakingState() {
      try {
        if (isTeacher) {
          const result = await liveKitRequest(`/classrooms/${meeting.id}/speaking-queue`, auth.session);
          if (!active) return;
          setHands(result.queue.map(({ studentId, raisedAt }) => ({
            identity: studentId,
            at: Date.parse(raisedAt),
          })));
          setActiveSpeakerId(result.activeSpeakerId);
        } else {
          const result = await liveKitRequest(`/classrooms/${meeting.id}/hand`, auth.session);
          if (active) setHandRaised(result.raised);
        }
      } catch (queueError) {
        if (!active) return;
        console.error("Could not refresh classroom speaking state.", queueError);
        setError(queueError.message || "The speaking queue could not be refreshed.");
      }
    }

    refreshSpeakingState();
    const timer = isTeacher ? window.setInterval(refreshSpeakingState, 1500) : null;
    return () => {
      active = false;
      if (timer) window.clearInterval(timer);
    };
  }, [room, isTeacher, meeting.id, auth.session]);

  async function testDevices() {
    setError("");
    setDeviceStatus("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera and microphone access requires a secure HTTPS connection or localhost.");
      stopDevicePreview();
      const [audioResult, videoResult] = await Promise.allSettled([
        navigator.mediaDevices.getUserMedia({ audio: audioCaptureDefaults }),
        navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } } }),
      ]);
      const audioStream = audioResult.status === "fulfilled" ? audioResult.value : null;
      const videoStream = videoResult.status === "fulfilled" ? videoResult.value : null;
      if (!audioStream && !videoStream) throw new Error("No microphone or camera could be opened. Check browser permissions and connected devices.");
      const stream = new MediaStream([
        ...(audioStream?.getAudioTracks() || []),
        ...(videoStream?.getVideoTracks() || []),
      ]);
      previewStreamRef.current = stream;
      if (previewRef.current) previewRef.current.srcObject = stream;
      const audioTrack = stream.getAudioTracks()[0];
      const videoTrack = stream.getVideoTracks()[0];
      const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
      if (audioTrack && AudioContextConstructor) {
        const context = new AudioContextConstructor();
        await context.resume();
        const analyser = context.createAnalyser();
        analyser.fftSize = 256;
        context.createMediaStreamSource(stream).connect(analyser);
        microphoneContextRef.current = context;
        const samples = new Uint8Array(analyser.fftSize);
        const measure = () => {
          analyser.getByteTimeDomainData(samples);
          const sum = samples.reduce((total, sample) => total + ((sample - 128) / 128) ** 2, 0);
          setMicrophoneLevel(Math.min(100, Math.round(Math.sqrt(sum / samples.length) * 240)));
          microphoneFrameRef.current = window.requestAnimationFrame(measure);
        };
        measure();
      }
      setDeviceStatus(`${audioTrack ? "Microphone ready" : "No microphone"} · ${videoTrack ? "Camera ready" : "No camera"}`);
      if (!audioTrack || !videoTrack) {
        const missing = audioResult.status === "rejected"
          ? `Microphone unavailable: ${audioResult.reason?.message || audioResult.reason}`
          : videoResult.status === "rejected"
            ? `Camera unavailable: ${videoResult.reason?.message || videoResult.reason}`
            : "A required device is unavailable.";
        setError(missing);
      }
    } catch (deviceError) {
      console.error("Classroom device test failed.", deviceError);
      setError(deviceError.message || "Could not access your microphone or camera.");
    }
  }

  async function testSpeaker() {
    try {
      const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextConstructor) throw new Error("This browser does not support a speaker test.");
      const context = new AudioContextConstructor();
      audioContextRef.current = context;
      await context.resume();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = 440;
      gain.gain.setValueAtTime(0.06, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.6);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.6);
      setDeviceStatus("Speaker test played · check your volume.");
      oscillator.onended = () => context.close();
    } catch (speakerError) {
      console.error("Classroom speaker test failed.", speakerError);
      setError(speakerError.message || "Could not play the speaker test.");
    }
  }

  function receiveLiveCodeChunk(message, participant) {
    if (isTeacher || participant.identity !== meeting.hostIdentity) return;
    if (typeof message.transferId !== "string" || !Number.isInteger(message.part)
      || !Number.isInteger(message.total) || message.total < 1 || message.total > 7000
      || message.part < 0 || message.part >= message.total
      || typeof message.data !== "string" || message.data.length > 11000) return;

    const transfers = liveCodeTransfersRef.current;
    if (message.part === 0) transfers.clear();
    let transfer = transfers.get(message.transferId);
    if (!transfer) {
      if (message.part !== 0) return;
      transfer = { total: message.total, chunks: new Array(message.total), size: 0, count: 0 };
      transfers.set(message.transferId, transfer);
    }
    if (transfer.total !== message.total || transfer.chunks[message.part]) return;
    const chunk = bytesFromBase64(message.data);
    transfer.size += chunk.byteLength;
    if (transfer.size > LIVE_CODE_MAX_BYTES) {
      transfers.clear();
      setLiveCodingStatus("Synchronization error");
      return;
    }
    transfer.chunks[message.part] = chunk;
    transfer.count += 1;
    setLiveCodingStatus("Synchronizing");
    if (transfer.count !== transfer.total) return;

    const bytes = new Uint8Array(transfer.size);
    let offset = 0;
    transfer.chunks.forEach((part) => {
      bytes.set(part, offset);
      offset += part.byteLength;
    });
    transfers.clear();
    const project = JSON.parse(new TextDecoder().decode(bytes));
    if (!project || typeof project.language !== "string" || !Array.isArray(project.files)
      || project.files.some((file) => !file || typeof file.name !== "string" || typeof file.content !== "string")) {
      setLiveCodingStatus("Synchronization error");
      return;
    }
    let sharedProject = project;
    if (project.delta && teacherLiveProjectRef.current) {
      const previous = teacherLiveProjectRef.current;
      const files = new Map(previous.files.map((file) => [file.id, file]));
      (project.removedFileIds || []).forEach((id) => files.delete(id));
      project.files.forEach((file) => files.set(file.id, file));
      sharedProject = { ...previous, ...project, files: [...files.values()] };
      delete sharedProject.delta;
      delete sharedProject.removedFileIds;
    }
    teacherLiveProjectRef.current = sharedProject;
    setTeacherLiveProject(sharedProject);
    setLiveCodingStatus("Teacher Coding Active");
  }

  function broadcastLiveProject(project, destinationIdentity, activeRoom = room) {
    if (!activeRoom || !isTeacher || !teacherCodingActiveRef.current) return;
    teacherLiveProjectRef.current = project;
    latestLiveProjectRef.current = { project, destinationIdentity, activeRoom };
    window.clearTimeout(livePublishTimerRef.current);
    setLiveCodingStatus("Synchronizing");
    livePublishTimerRef.current = window.setTimeout(() => void drainLiveProjectQueue(), 500);
  }

  async function drainLiveProjectQueue() {
    if (livePublishRunningRef.current) return;
    livePublishRunningRef.current = true;
    try {
      while (latestLiveProjectRef.current && teacherCodingActiveRef.current) {
        const { project, destinationIdentity, activeRoom } = latestLiveProjectRef.current;
        latestLiveProjectRef.current = null;
        const previous = destinationIdentity ? null : lastPublishedLiveProjectRef.current;
        const previousFiles = new Map((previous?.files || []).map((file) => [file.id, file]));
        const nextFiles = new Map((project.files || []).map((file) => [file.id, file]));
        const changedFiles = (project.files || []).filter((file) => {
          const old = previousFiles.get(file.id);
          return !old || old.name !== file.name || old.folder !== file.folder || old.content !== file.content;
        });
        const removedFileIds = previous
          ? [...previousFiles.keys()].filter((id) => !nextFiles.has(id))
          : [];
        const delta = Boolean(previous && previous.projectId === project.projectId);
        const payload = delta
          ? { ...project, files: changedFiles, removedFileIds, delta: true }
          : project;
        const bytes = new TextEncoder().encode(JSON.stringify(payload));
        if (bytes.byteLength > LIVE_CODE_MAX_BYTES) {
          setLiveCodingStatus("Synchronization error");
          continue;
        }
        const transferId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
        const total = Math.ceil(bytes.byteLength / LIVE_CODE_CHUNK_SIZE);
        for (let part = 0; part < total; part += 1) {
          if (!teacherCodingActiveRef.current) break;
          const data = base64FromBytes(bytes.subarray(
            part * LIVE_CODE_CHUNK_SIZE,
            Math.min(bytes.length, (part + 1) * LIVE_CODE_CHUNK_SIZE),
          ));
          await activeRoom.localParticipant.publishData(
            new TextEncoder().encode(JSON.stringify({ type: "live-code-chunk", transferId, part, total, data })),
            {
              reliable: true,
              topic: "rakini-live-code",
              ...(destinationIdentity ? { destinationIdentities: [destinationIdentity] } : {}),
            },
          );
        }
        if (!destinationIdentity && teacherCodingActiveRef.current) lastPublishedLiveProjectRef.current = project;
        if (teacherCodingActiveRef.current) setLiveCodingStatus("Teacher Coding Active");
      }
    } catch (syncError) {
      console.error("Could not synchronize live compiler code.", syncError);
      setLiveCodingStatus("Reconnecting");
    } finally {
      livePublishRunningRef.current = false;
      if (latestLiveProjectRef.current && teacherCodingActiveRef.current) {
        livePublishTimerRef.current = window.setTimeout(() => void drainLiveProjectQueue(), 0);
      }
    }
  }

  async function publishLiveCodingState(activeRoom, enabled, destinationIdentity) {
    try {
      await activeRoom.localParticipant.publishData(
        new TextEncoder().encode(JSON.stringify({ type: "live-coding-state", enabled })),
        {
          reliable: true,
          topic: "rakini-classroom",
          ...(destinationIdentity ? { destinationIdentities: [destinationIdentity] } : {}),
        },
      );
      return true;
    } catch (syncError) {
      console.error("Could not update live coding status.", syncError);
      setLiveCodingStatus("Reconnecting");
      return false;
    }
  }

  async function toggleTeacherCoding() {
    if (!isTeacher) return;
    const enabled = !teacherCodingActive;
    const sent = await publishMessage({ type: "live-coding-state", enabled });
    if (!sent) return;
    setTeacherCodingActive(enabled);
    teacherCodingActiveRef.current = enabled;
    if (enabled) setHasLiveCodingStarted(true);
    setLiveCodingStatus(enabled ? "Teacher Coding Active" : "Connected");
    if (!enabled) {
      window.clearTimeout(livePublishTimerRef.current);
      latestLiveProjectRef.current = null;
    }
  }

  async function connectToRoom() {
    setBusy(true);
    setError("");
    try {
      const { token, serverUrl, teacher } = await liveKitRequest(`/classrooms/${meeting.id}/token`, auth.session);
      if (teacher !== isTeacher) throw new Error("Your account role does not match this classroom view.");
      stopDevicePreview();
      const nextRoom = new Room({
        adaptiveStream: true,
        dynacast: true,
        audioCaptureDefaults,
        videoCaptureDefaults: {
          facingMode: "user",
          resolution: VideoPresets.h720.resolution,
        },
      });
      const update = () => refreshParticipants(nextRoom);
      [
        RoomEvent.ParticipantConnected,
        RoomEvent.ParticipantDisconnected,
        RoomEvent.TrackSubscribed,
        RoomEvent.TrackUnsubscribed,
        RoomEvent.TrackPublished,
        RoomEvent.TrackUnpublished,
        RoomEvent.LocalTrackPublished,
        RoomEvent.LocalTrackUnpublished,
        RoomEvent.TrackMuted,
        RoomEvent.TrackUnmuted,
        RoomEvent.ParticipantPermissionsChanged,
        RoomEvent.ConnectionQualityChanged,
      ].forEach((eventName) => nextRoom.on(eventName, update));
      nextRoom.on(RoomEvent.ParticipantConnected, (participant) => {
        if (!isTeacher || !teacherCodingActiveRef.current) return;
        void publishLiveCodingState(nextRoom, true, participant.identity).then((sent) => {
          if (sent && teacherLiveProjectRef.current) {
            broadcastLiveProject(teacherLiveProjectRef.current, participant.identity, nextRoom);
          }
        });
      });
      nextRoom.on(RoomEvent.ConnectionStateChanged, (state) => {
        setConnectionState(state);
        update();
      });
      nextRoom.on(RoomEvent.Reconnecting, () => setConnectionState(ConnectionState.Reconnecting));
      nextRoom.on(RoomEvent.Reconnected, () => {
        setConnectionState(ConnectionState.Connected);
        setError("");
        if (isTeacher && teacherCodingActiveRef.current) {
          lastPublishedLiveProjectRef.current = null;
          void publishLiveCodingState(nextRoom, true).then((sent) => {
            if (sent && teacherLiveProjectRef.current) broadcastLiveProject(teacherLiveProjectRef.current, undefined, nextRoom);
          });
        } else if (!isTeacher && teacherCodingActiveRef.current) {
          setLiveCodingStatus("Synchronizing");
        }
      });
      nextRoom.on(RoomEvent.Disconnected, () => {
        setConnectionState(ConnectionState.Disconnected);
        update();
      });
      nextRoom.on(RoomEvent.DataReceived, async (payload, participant) => {
        if (!participant) return;
        try {
          const message = JSON.parse(new TextDecoder().decode(payload));
          if (message.type === "live-coding-state"
            && !isTeacher
            && participant.identity === meeting.hostIdentity
            && typeof message.enabled === "boolean") {
            setTeacherCodingActive(message.enabled);
            if (message.enabled) setHasLiveCodingStarted(true);
            setLiveCodingStatus(message.enabled ? "Teacher Coding Active" : "Connected");
          } else if (message.type === "live-code-chunk") {
            receiveLiveCodeChunk(message, participant);
          } else if (message.type === "hand") {
            if (!isTeacher && message.target === auth.user.id) {
              setHandRaised(Boolean(message.raised));
            }
          } else if (message.type === "chat" && typeof message.text === "string") {
            setChat((current) => [...current, {
              id: `${Date.now()}-${participant.identity}`,
              identity: participant.identity,
              name: isTeacher || participant.identity === meeting.hostIdentity
                ? participant.name || "Participant"
                : "Student",
              text: message.text.slice(0, 1000),
              at: Date.now(),
            }].slice(-100));
          } else if (
            message.type === "mic-control"
            && !isTeacher
            && message.target === nextRoom.localParticipant.identity
            && typeof message.enabled === "boolean"
            && participant.identity === meeting.hostIdentity
          ) {
            try {
              await nextRoom.localParticipant.setMicrophoneEnabled(message.enabled, audioCaptureDefaults);
              refreshParticipants(nextRoom);
            } catch (mediaError) {
              console.error("Could not apply the teacher's microphone control.", mediaError);
              setError(mediaError.message || "Could not change your microphone state.");
            }
          }
        } catch (parseError) {
          console.error("Could not read a classroom message.", parseError);
        }
      });
      nextRoom.on(RoomEvent.ConnectionQualityChanged, (nextQuality, participant) => {
        if (participant.isLocal) setQuality(nextQuality);
        update();
      });
      await nextRoom.connect(serverUrl, token);
      setRoom(nextRoom);
      setConnectionState(ConnectionState.Connected);
      refreshParticipants(nextRoom);
      try {
        await nextRoom.startAudio();
        setAudioPlaybackBlocked(false);
      } catch {
        setAudioPlaybackBlocked(true);
      }
      if (isTeacher) {
        const mediaErrors = [];
        try {
          await nextRoom.localParticipant.setMicrophoneEnabled(true, audioCaptureDefaults);
        } catch (mediaError) {
          console.error("Could not start the teacher microphone.", mediaError);
          mediaErrors.push(`microphone: ${mediaError.message}`);
        }
        try {
          await nextRoom.localParticipant.setCameraEnabled(true, { facingMode: "user", resolution: VideoPresets.h720.resolution });
        } catch (mediaError) {
          console.error("Could not start the teacher camera.", mediaError);
          mediaErrors.push(`camera: ${mediaError.message}`);
        }
        refreshParticipants(nextRoom);
        if (mediaErrors.length) setError(`Connected, but the ${mediaErrors.join(" and ")} did not start.`);
      }
    } catch (joinError) {
      console.error("Could not join the LiveKit classroom.", joinError);
      setError(joinError.message || "Could not connect to the live classroom.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleMicrophone() {
    if (!room) return;
    try {
      await room.localParticipant.setMicrophoneEnabled(!micEnabled, audioCaptureDefaults);
      refreshParticipants(room);
    } catch (mediaError) {
      console.error("Could not change microphone state.", mediaError);
      setError(mediaError.message || "Could not change microphone state.");
    }
  }

  async function toggleCamera() {
    if (!room) return;
    try {
      await room.localParticipant.setCameraEnabled(!cameraEnabled, { facingMode: "user", resolution: VideoPresets.h720.resolution });
      refreshParticipants(room);
    } catch (mediaError) {
      console.error("Could not change camera state.", mediaError);
      setError(mediaError.message || "Could not change camera state.");
    }
  }

  async function toggleScreenShare() {
    if (!room) return;
    try {
      await room.localParticipant.setScreenShareEnabled(!screenEnabled);
      refreshParticipants(room);
    } catch (shareError) {
      console.error("Could not start screen sharing.", shareError);
      setError(shareError.message || "Screen sharing could not start.");
    }
  }

  async function enableAudioPlayback() {
    try {
      await room?.startAudio();
      setAudioPlaybackBlocked(false);
    } catch (playbackError) {
      console.error("Could not enable classroom audio playback.", playbackError);
      setError("Audio playback is blocked. Allow sound for this site and try again.");
    }
  }

  async function publishMessage(message, destinationIdentity) {
    if (!room) return false;
    try {
      await room.localParticipant.publishData(
        new TextEncoder().encode(JSON.stringify(message)),
        {
          reliable: true,
          topic: "rakini-classroom",
          ...(destinationIdentity ? { destinationIdentities: [destinationIdentity] } : {}),
        },
      );
      if (message.type === "chat") {
        setChat((current) => [...current, {
          id: `${Date.now()}-${room.localParticipant.identity}`,
          identity: room.localParticipant.identity,
          name: room.localParticipant.name || "You",
          text: message.text,
          at: Date.now(),
        }].slice(-100));
      }
      if (message.type === "hand" && !isTeacher) setHandRaised(message.raised);
      return true;
    } catch (publishError) {
      console.error("Could not send this classroom message.", publishError);
      setError("Your message could not be sent. Check your connection.");
      return false;
    }
  }

  async function toggleRaisedHand() {
    try {
      const method = handRaised ? "DELETE" : "POST";
      await liveKitRequest(`/classrooms/${meeting.id}/hand`, auth.session, { method });
      setHandRaised(!handRaised);
      if (handRaised && room?.localParticipant.isMicrophoneEnabled) {
        await room.localParticipant.setMicrophoneEnabled(false, audioCaptureDefaults);
        refreshParticipants(room);
      }
    } catch (handError) {
      console.error("Could not update the raised-hand queue.", handError);
      setError(handError.message || "Your hand status could not be updated.");
    }
  }

  async function respondToHand(hand, allowToSpeak) {
    setSpeakerBusy(true);
    try {
      if (allowToSpeak) {
        await liveKitRequest(`/classrooms/${meeting.id}/speakers/${encodeURIComponent(hand.identity)}`, auth.session, { method: "POST" });
        setActiveSpeakerId(hand.identity);
        setHands((current) => current.filter((item) => item.identity !== hand.identity));
        await publishMessage({ type: "mic-control", enabled: true, target: hand.identity }, hand.identity);
      } else {
        await liveKitRequest(`/classrooms/${meeting.id}/participants/${encodeURIComponent(hand.identity)}/hand`, auth.session, { method: "DELETE" });
        setHands((current) => current.filter((item) => item.identity !== hand.identity));
      }
      await publishMessage({ type: "hand", raised: false, target: hand.identity }, hand.identity);
    } catch (speakerError) {
      console.error("Could not update the student's speaking permission.", speakerError);
      setError(speakerError.message || "The student's speaking permission could not be updated.");
    } finally {
      setSpeakerBusy(false);
    }
  }

  async function stopStudentSpeaking(identity) {
    setSpeakerBusy(true);
    try {
      await liveKitRequest(`/classrooms/${meeting.id}/speakers/${encodeURIComponent(identity)}`, auth.session, { method: "DELETE" });
      setActiveSpeakerId(null);
      await publishMessage({ type: "mic-control", enabled: false, target: identity }, identity);
    } catch (speakerError) {
      console.error("Could not stop the student's speaking turn.", speakerError);
      setError(speakerError.message || "The student's microphone could not be turned off.");
    } finally {
      setSpeakerBusy(false);
    }
  }

  async function muteAllStudents() {
    if (!room) return;
    setMuteAllBusy(true);
    try {
      const result = await liveKitRequest(`/classrooms/${meeting.id}/participants/mute-all`, auth.session, { method: "POST" });
      setActiveSpeakerId(null);
      setControlNotice(`Muted ${result.mutedCount} student microphone${result.mutedCount === 1 ? "" : "s"}.`);
      refreshParticipants(room);
    } catch (muteError) {
      console.error("Could not mute all student microphones.", muteError);
      setError(muteError.message || "Student microphones could not all be muted.");
    } finally {
      setMuteAllBusy(false);
    }
  }

  async function toggleStudentCameraPermission(participant) {
    const currentPermission = cameraPermissions[participant.identity]
      ?? participant.permissions?.canPublishSources?.includes(LIVEKIT_SOURCE_CAMERA)
      ?? true;
    setCameraPermissionBusy(participant.identity);
    try {
      const result = await liveKitRequest(
        `/classrooms/${meeting.id}/participants/${encodeURIComponent(participant.identity)}/camera`,
        auth.session,
        { method: "POST", body: { enabled: !currentPermission } },
      );
      setCameraPermissions((current) => ({ ...current, [participant.identity]: result.cameraEnabled }));
      setControlNotice(`Camera permission ${result.cameraEnabled ? "enabled" : "disabled"} for ${participant.name || "the student"}.`);
      refreshParticipants(room);
    } catch (permissionError) {
      console.error("Could not change the student's camera permission.", permissionError);
      setError(permissionError.message || "The student's camera permission could not be changed.");
    } finally {
      setCameraPermissionBusy("");
    }
  }

  async function sendChat(event) {
    event.preventDefault();
    const text = chatText.trim();
    if (!text) return;
    await publishMessage({ type: "chat", text });
    setChatText("");
  }

  async function leave() {
    try {
      await room?.disconnect();
    } finally {
      if (isTeacher) await onEnd();
      else onLeave();
    }
  }

  if (!room) {
    return (
      <section className="livekit-prejoin panel">
        <div className="livekit-prejoin-copy"><span className="eyebrow">SECURE LIVE CLASSROOM · LIVEKIT</span><h2>Check your devices before joining</h2><p>Audio processing, adaptive video, and secure room access are enabled for live sessions.</p></div>
        <div className="livekit-device-layout">
          <div className="livekit-preview-frame">{deviceStatus.includes("Camera ready") ? <video ref={previewRef} autoPlay playsInline muted /> : <div><Camera size={24} /><span>Camera preview</span></div>}</div>
          <div className="livekit-device-actions">
            <button className="secondary-button" onClick={testDevices}><Camera size={14} />Test microphone &amp; camera</button>
            <button className="secondary-button" onClick={testSpeaker}><Volume2 size={14} />Test speakers</button>
            {deviceStatus && <p className="livekit-device-status"><Check size={13} />{deviceStatus}</p>}
            {deviceStatus.includes("Microphone ready") && <div className="livekit-mic-meter" aria-label="Microphone input level"><span style={{ width: `${microphoneLevel}%` }} /></div>}
            <button className="primary-button" disabled={busy || !auth.session} onClick={connectToRoom}>{busy ? "Connecting…" : "Join classroom"}<Wifi size={14} /></button>
          </div>
        </div>
        {error && <p className="livekit-error" role="alert"><CircleAlert size={14} />{error}</p>}
        <p className="livekit-privacy-note"><Shield size={13} />Your camera stays off until you turn it on. The teacher controls when your microphone is enabled.</p>
      </section>
    );
  }

  const priorityIds = [activeSpeakerId, ...hands.map((hand) => hand.identity)].filter(Boolean);
  const priorityOrder = new Map(priorityIds.map((identity, index) => [identity, index]));
  const visibleParticipants = isTeacher
    ? [...participants].sort((left, right) => (
      (priorityOrder.get(left.identity) ?? Number.MAX_SAFE_INTEGER)
      - (priorityOrder.get(right.identity) ?? Number.MAX_SAFE_INTEGER)
    ))
    : participants.filter((participant) => participant.identity === meeting.hostIdentity);
  const studentCount = participants.filter((participant) => participant.identity !== meeting.hostIdentity).length;
  const videoParticipants = visibleParticipants.filter((participant) => (
    participant.isCameraEnabled
    || participant.isScreenShareEnabled
    || participant.isLocal
    || (!isTeacher && participant.identity === meeting.hostIdentity)
  ));
  const studentCameraAllowed = allowedSources.includes(LIVEKIT_SOURCE_CAMERA);
  const chatEnabled = room.localParticipant.permissions?.canPublishData !== false;
  return (
    <div className="livekit-session">
      {connectionState === ConnectionState.Reconnecting && <div className="livekit-reconnect-banner"><Wifi size={14} />Reconnecting to class… your room will resume automatically when the network returns.</div>}
      {error && <p className="livekit-error" role="alert"><CircleAlert size={14} />{error}</p>}
      {isTeacher && controlNotice && <p className="livekit-control-notice" role="status">{controlNotice}</p>}
      <div className="livekit-session-grid">
        <main className="livekit-call-main">
          <div className="livekit-session-top">
            <span className="live-indicator"><i />{connectionLabel(connectionState)}</span>
            <span className="livekit-quality"><Wifi size={13} />{quality}</span>
            <span>{isTeacher ? `${participants.length} participants` : `${studentCount} students attending`}</span>
            {!isTeacher && <span className="live-coding-status"><Code2 size={13} />{connectionState === ConnectionState.Reconnecting ? "Reconnecting" : connectionState !== ConnectionState.Connected ? "Offline" : ["Synchronizing", "Reconnecting", "Synchronization error"].includes(liveCodingStatus) ? liveCodingStatus : teacherCodingActive ? "Teacher Coding Active · Student Coding Enabled" : "Connected"}</span>}
          </div>
          <div className="livekit-video-grid">{videoParticipants.map((participant) => <ParticipantVideo key={participant.identity} participant={participant} />)}</div>
          <div className="livekit-controls">
            <button className={`meeting-control${!micEnabled ? " meeting-control-muted" : ""}`} onClick={toggleMicrophone} disabled={!isTeacher && !allowedSources.includes(LIVEKIT_SOURCE_MICROPHONE)} aria-label={micEnabled ? "Mute microphone" : "Enable microphone"}>{micEnabled ? <Mic size={16} /> : <MicOff size={16} />}<span>Microphone {micEnabled ? "on" : "off"}</span></button>
            <button className={`meeting-control${!cameraEnabled ? " meeting-control-muted" : ""}`} onClick={toggleCamera} disabled={!isTeacher && !allowedSources.includes(LIVEKIT_SOURCE_CAMERA)} aria-label={cameraEnabled ? "Turn camera off" : "Turn camera on"}>{cameraEnabled ? <Camera size={16} /> : <CameraOff size={16} />}<span>{cameraEnabled ? "Camera off" : "Camera on"}</span></button>
            {isTeacher
              ? <button className={`meeting-control${screenEnabled ? " meeting-control-active" : ""}`} onClick={toggleScreenShare}><MonitorUp size={16} /><span>{screenEnabled ? "Stop sharing" : "Share screen"}</span></button>
              : <button className={`meeting-control${handRaised ? " meeting-control-active" : ""}`} onClick={toggleRaisedHand}><Hand size={16} /><span>{handRaised ? "Lower hand" : "Raise hand"}</span></button>}
            {isTeacher && <button className="meeting-control" onClick={muteAllStudents} disabled={muteAllBusy || speakerBusy || participants.length <= 1} aria-label="Mute all students"><MicOff size={16} /><span>{muteAllBusy ? "Muting students…" : "Mute all students"}</span></button>}
            {audioPlaybackBlocked && <button className="meeting-control" onClick={enableAudioPlayback}><Headphones size={16} /><span>Enable audio</span></button>}
            {isTeacher && <button className={`meeting-control${teacherCodingActive ? " meeting-control-active" : ""}`} onClick={toggleTeacherCoding} disabled={!chatEnabled}><Code2 size={16} /><span>{teacherCodingActive ? "Close live coding" : "Start live coding"}</span></button>}
            <button className="end-class-button" onClick={leave}><PhoneOff size={15} />{isTeacher ? "End class" : "Leave class"}</button>
          </div>
          {!isTeacher && <p className="livekit-permission-note"><Shield size={13} />{allowedSources.includes(LIVEKIT_SOURCE_MICROPHONE) ? "Your microphone is approved. Use the microphone button to turn it on or off." : handRaised ? "Your hand is in the teacher's speaking queue. Wait for approval before speaking." : "Raise your hand to request microphone access."} {studentCameraAllowed ? "Your teacher allows camera use; you control when it is on." : "Your teacher has disabled your camera."}</p>}
        </main>
        <aside className="livekit-side-panel">
          <section className="livekit-participants-panel">
            <div className="livekit-panel-title"><h2><UsersRound size={15} />{isTeacher ? "Participants" : "Teacher"}</h2><span>{isTeacher ? participants.length : `${studentCount} students`}</span></div>
            {visibleParticipants.map((participant) => {
              const handIndex = hands.findIndex((hand) => hand.identity === participant.identity);
              return (
                <div className="livekit-participant" key={participant.identity}>
                  <span className="livekit-participant-avatar">{(participant.name || participant.identity).slice(0, 1).toUpperCase()}</span>
                  <span className="livekit-participant-name"><strong>{participant.name || participant.identity}{participant.isLocal ? " (you)" : ""}</strong><small>{participant.isLocal && isTeacher ? "Teacher · Host" : participant.identity === activeSpeakerId ? "Speaking · approved by host" : participant.connectionQuality}</small></span>
                  <span className="livekit-participant-status" aria-label={`Microphone ${participant.isMicrophoneEnabled ? "on" : "off"}, camera ${participant.isCameraEnabled ? "on" : "off"}`} title={`Microphone ${participant.isMicrophoneEnabled ? "on" : "off"} · Camera ${participant.isCameraEnabled ? "on" : "off"}`}>{participant.isMicrophoneEnabled ? <Mic size={13} /> : <MicOff size={13} />}{participant.isCameraEnabled ? <Camera size={13} /> : <CameraOff size={13} />}</span>
                  {isTeacher && !participant.isLocal && (() => {
                    const cameraAllowed = cameraPermissions[participant.identity]
                      ?? participant.permissions?.canPublishSources?.includes(LIVEKIT_SOURCE_CAMERA)
                      ?? true;
                    return <div className="livekit-permission-buttons"><button disabled={cameraPermissionBusy === participant.identity} onClick={() => toggleStudentCameraPermission(participant)}>{cameraPermissionBusy === participant.identity ? "Updating…" : cameraAllowed ? "Disable camera" : "Allow camera"}</button></div>;
                  })()}
                  {isTeacher && handIndex >= 0 && <span className="host-pill">HAND {handIndex + 1}</span>}
                  {isTeacher && participant.identity === activeSpeakerId && <div className="livekit-permission-buttons">
                    <button disabled={speakerBusy} onClick={() => stopStudentSpeaking(participant.identity)}>Stop speaking</button>
                  </div>}
                </div>
              );
            })}
            {isTeacher && <div className="livekit-raised-hands"><h3><Hand size={14} />Speaking queue</h3>{hands.length > 0 ? hands.map((hand, index) => {
              const queuedParticipant = participants.find((participant) => participant.identity === hand.identity);
              return <div key={hand.identity}><span>{index + 1}. {queuedParticipant?.name || "Student"}</span><span><button disabled={speakerBusy || Boolean(activeSpeakerId) || index !== 0} onClick={() => respondToHand(hand, true)}>{activeSpeakerId ? "Wait" : index === 0 ? "Allow to speak" : "In queue"}</button><button disabled={speakerBusy} onClick={() => respondToHand(hand, false)}>Dismiss</button></span></div>;
            }) : <p>No raised hands.</p>}</div>}
          </section>
          <section className="livekit-chat-panel">
            <div className="livekit-panel-title"><h2><MessageCircle size={15} />Class chat</h2></div>
            <div className="livekit-chat-messages">{chat.map((item) => <p key={item.id}><strong>{item.name}</strong><span>{item.text}</span></p>)}</div>
            <form onSubmit={sendChat}><input value={chatText} onChange={(event) => setChatText(event.target.value)} placeholder="Message the class…" aria-label="Message the class" maxLength={1000} disabled={!chatEnabled} /><button aria-label="Send message" disabled={!chatEnabled || !chatText.trim()}><Send size={14} /></button></form>
          </section>
        </aside>
        {children && <section className="livekit-board-section">{children}</section>}
      </div>
      {(teacherCodingActive || hasLiveCodingStarted) && <section hidden={!teacherCodingActive} className={`live-coding-workspace${liveCodingExpanded ? " live-coding-expanded" : ""}${liveCodingMaximized ? " live-coding-maximized" : ""}`}>
        <header>
          <span><Code2 size={15} /><strong>{isTeacher ? "Live coding workspace" : "Live coding with your teacher"}</strong><small className="live-coding-status"><i />{liveCodingStatus}</small></span>
          <div>{isTeacher && <button onClick={() => setLiveCodingMaximized((value) => !value)} aria-label={liveCodingMaximized ? "Restore coding workspace size" : "Maximize coding workspace"}>{liveCodingMaximized ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</button>}<button onClick={() => setLiveCodingExpanded((value) => !value)} aria-label={liveCodingExpanded ? "Minimize coding workspace" : "Expand coding workspace"}>{liveCodingExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</button></div>
        </header>
        <div hidden={!liveCodingExpanded} className="live-coding-content"><OnlineCompiler
            role={isTeacher ? "teacher" : "student"}
            auth={auth}
            classes={[meeting.className]}
            subjects={[{ subjects: [meeting.subject] }]}
            liveMode={teacherCodingActive}
            sharedLiveProject={!isTeacher ? teacherLiveProject : null}
            onLiveProjectChange={isTeacher ? broadcastLiveProject : undefined}
          /></div>
      </section>}
      <div className="livekit-audio-renderer">{participants.flatMap((participant) => (
        participant.audioTrackPublications ? [...participant.audioTrackPublications.values()] : []
      )).filter((publication) => publication.track && !publication.track.isLocal).map((publication) => (
        <MediaElement key={publication.trackSid} track={publication.track} kind="audio" label="" />
      ))}</div>
      <p className="livekit-privacy-note"><Headphones size={13} />Live audio uses Opus through LiveKit, with browser echo cancellation, noise suppression, and automatic gain control.</p>
    </div>
  );
}
