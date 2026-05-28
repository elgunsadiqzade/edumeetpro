import { FormEvent, RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Box,
  Camera,
  CameraOff,
  Copy,
  LayoutGrid,
  MessageCircle,
  Mic,
  MicOff,
  MonitorUp,
  PencilRuler,
  PhoneOff,
  ShieldCheck,
  UploadCloud,
  UserCheck,
  Users,
  Video
} from 'lucide-react';
import { socket } from '../../services/socket';
import { api } from '../../services/api';
import { useAuth } from '../../store/auth';
import { ChatPanel } from '../chat/ChatPanel';
import { ModelViewer } from '../models/ModelViewer';
import { Whiteboard } from '../whiteboard/Whiteboard';
import type { Meeting } from '../../types';

type Participant = {
  socketId: string;
  userId: string;
  name: string;
  role?: string;
  room: string;
  muted?: boolean;
  cameraOff?: boolean;
};

type SharedModel = { path: string; extension: string; name: string; kind?: 'model' | 'image3d' };
type PermissionState = { allAllowed: boolean; userIds: string[] };
type LocalMediaState = 'loading' | 'ready' | 'audio-only' | 'blocked' | 'unsupported';
type WorkspaceTab = 'board' | 'model' | 'chat' | 'people';

type TileData = {
  id: string;
  participant: Participant;
  stream?: MediaStream;
  local?: boolean;
};

const rtcConfig: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' }
  ]
};

function isLocalhostHost(hostname: string) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

function isTeacherRole(role?: string) {
  return role === 'teacher' || role === 'admin' || role === 'müəllim' || role === 'muellim';
}

function getOwnerId(owner: any) {
  if (!owner) return '';
  if (typeof owner === 'string') return owner;
  return String(owner._id || owner.id || '');
}

export function MeetingRoom() {
  const { code = '' } = useParams();
  const room = code.toUpperCase();
  const { user } = useAuth();
  const navigate = useNavigate();
  const localVideo = useRef<HTMLVideoElement>(null);
  const peers = useRef<Record<string, RTCPeerConnection>>({});
  const pendingIce = useRef<Record<string, RTCIceCandidateInit[]>>({});
  const negotiating = useRef<Record<string, boolean>>({});
  const localStream = useRef<MediaStream | null>(null);
  const ownerIdRef = useRef('');
  const [localDisplayStream, setLocalDisplayStream] = useState<MediaStream | null>(null);
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [mediaState, setMediaState] = useState<LocalMediaState>('loading');
  const [error, setError] = useState('');
  const [model, setModel] = useState<SharedModel | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [permissionState, setPermissionState] = useState<PermissionState>({ allAllowed: false, userIds: [] });
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('board');

  const isOwner = Boolean(user?.id && meeting && getOwnerId(meeting.owner) === user.id);
  const teacher = Boolean(isTeacherRole(user?.role) || isOwner);
  const myCanDraw = Boolean(teacher || permissionState.allAllowed || (user?.id && permissionState.userIds.includes(user.id)));

  function attachLocalStream(stream: MediaStream | null) {
    localStream.current = stream;
    setLocalDisplayStream(stream ? new MediaStream(stream.getTracks()) : null);
    if (localVideo.current) localVideo.current.srcObject = stream;
  }

  async function requestMedia(preferVideo = true) {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaState('unsupported');
      setError('Bu brauzer kamera/mikrofonu dəstəkləmir. Chrome və ya Edge istifadə edin.');
      return null;
    }

    const secureEnough = window.isSecureContext || isLocalhostHost(window.location.hostname);
    if (!secureEnough) {
      setMediaState('blocked');
      setError('HTTP LAN ünvanında kamera bloklanır. npm run dev:https işlədin və telefonda https://LAPTOP_IP:5173 açın.');
      return null;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: preferVideo ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } : false,
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      attachLocalStream(stream);
      const hasVideo = stream.getVideoTracks().length > 0;
      setMediaState(hasVideo ? 'ready' : 'audio-only');
      setMic(stream.getAudioTracks().some(track => track.enabled));
      setCam(hasVideo && stream.getVideoTracks().some(track => track.enabled));
      setError('');
      return stream;
    } catch {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: false, audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        attachLocalStream(stream);
        setMediaState('audio-only');
        setMic(true);
        setCam(false);
        setError('Kamera icazəsi verilmədi, amma mikrofon işləyir. Brauzerdə Camera üçün Allow seçin.');
        return stream;
      } catch {
        attachLocalStream(null);
        setMediaState('blocked');
        setMic(false);
        setCam(false);
        setError('Kamera/mikrofon bloklanıb. Site settings bölməsində Camera və Microphone üçün Allow seçin. Telefonda HTTPS istifadə edin.');
        return null;
      }
    }
  }

  async function renegotiatePeer(target: string) {
    const pc = peers.current[target];
    if (!pc || negotiating.current[target] || pc.signalingState !== 'stable') return;
    try {
      negotiating.current[target] = true;
      const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
      await pc.setLocalDescription(offer);
      socket.emit('offer', { to: target, offer });
    } catch (err) {
      console.error('Renegotiation error', err);
    } finally {
      negotiating.current[target] = false;
    }
  }

  async function renegotiateAll() {
    await Promise.all(Object.keys(peers.current).map(id => renegotiatePeer(id)));
  }

  function getOrCreatePeer(target: string) {
    if (peers.current[target]) return peers.current[target];
    const pc = new RTCPeerConnection(rtcConfig);
    localStream.current?.getTracks().forEach(track => pc.addTrack(track, localStream.current!));

    pc.onnegotiationneeded = () => window.setTimeout(() => renegotiatePeer(target), 120);
    pc.onicecandidate = event => {
      if (event.candidate) socket.emit('ice-candidate', { to: target, candidate: event.candidate });
    };
    pc.ontrack = event => {
      const stream = event.streams[0];
      if (stream) setRemoteStreams(prev => ({ ...prev, [target]: stream }));
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') pc.restartIce?.();
    };

    peers.current[target] = pc;
    return pc;
  }

  async function flushIce(from: string) {
    const pc = peers.current[from];
    if (!pc?.remoteDescription) return;
    const items = pendingIce.current[from] || [];
    pendingIce.current[from] = [];
    for (const candidate of items) {
      try { await pc.addIceCandidate(candidate); } catch {}
    }
  }

  useEffect(() => {
    if (!user) return;
    const currentUser = user;
    let alive = true;

    async function start() {
      try {
        const { data } = await api.get(`/meetings/${room}`);
        if (!alive) return;
        setMeeting(data);
        const ownerId = getOwnerId(data.owner);
        ownerIdRef.current = ownerId;
        const allowedIds = Array.from(new Set([...(data.allowedDrawUserIds ?? []), ownerId].filter(Boolean)));
        setPermissionState({ allAllowed: data.drawingAllowed ?? false, userIds: allowedIds });
      } catch (err: any) {
        setError(err?.friendlyMessage || 'Görüş tapılmadı və ya server cavab vermir. Backend terminalında Server ready yazısını yoxlayın.');
      }

      const stream = await requestMedia(true);
      if (!alive) return;
      socket.connect();
      socket.emit('join-room', { room, userId: currentUser.id, name: currentUser.name, role: currentUser.role });
      socket.emit('participant-camera', { room, userId: currentUser.id, cameraOff: !stream?.getVideoTracks().some(track => track.enabled) });
      socket.emit('participant-muted', { room, userId: currentUser.id, muted: !stream?.getAudioTracks().some(track => track.enabled) });
    }

    start();

    const onParticipants = (list: Participant[]) => setParticipants(list);
    const onJoined = async (participant: Participant) => {
      if (participant.socketId === socket.id) return;
      const pc = getOrCreatePeer(participant.socketId);
      try {
        const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
        await pc.setLocalDescription(offer);
        socket.emit('offer', { to: participant.socketId, offer });
      } catch (err) { console.error('Offer error', err); }
    };
    const onOffer = async (data: { from: string; offer: RTCSessionDescriptionInit }) => {
      const pc = getOrCreatePeer(data.from);
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
        await flushIce(data.from);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('answer', { to: data.from, answer });
      } catch (err) { console.error('Answer error', err); }
    };
    const onAnswer = async (data: { from: string; answer: RTCSessionDescriptionInit }) => {
      const pc = peers.current[data.from];
      if (!pc) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
        await flushIce(data.from);
      } catch (err) { console.error('Remote answer error', err); }
    };
    const onIce = async (data: { from: string; candidate: RTCIceCandidateInit }) => {
      const pc = peers.current[data.from];
      if (!pc || !pc.remoteDescription) {
        pendingIce.current[data.from] = [...(pendingIce.current[data.from] || []), data.candidate];
        return;
      }
      try { await pc.addIceCandidate(new RTCIceCandidate(data.candidate)); } catch {}
    };
    const onLeft = ({ socketId }: { socketId: string }) => {
      peers.current[socketId]?.close();
      delete peers.current[socketId];
      delete pendingIce.current[socketId];
      delete negotiating.current[socketId];
      setRemoteStreams(streams => {
        const copy = { ...streams };
        delete copy[socketId];
        return copy;
      });
    };
    const onModel = (shared: SharedModel) => setModel(shared);
    const onPermissions = (data: { allAllowed: boolean; userIds: string[] }) => {
      const ownerId = ownerIdRef.current || getOwnerId(meeting?.owner);
      const allowedIds = Array.from(new Set([...(data.userIds || []), ownerId].filter(Boolean)));
      setPermissionState({ allAllowed: Boolean(data.allAllowed), userIds: allowedIds });
    };
    const onMediaCommand = (data: { action: string }) => {
      if (data.action === 'mute-mic') setMicEnabled(false);
      if (data.action === 'mic-on') setMicEnabled(true);
      if (data.action === 'camera-off') setCamEnabled(false);
      if (data.action === 'camera-on') setCamEnabled(true);
    };

    socket.on('participants-update', onParticipants);
    socket.on('user-joined', onJoined);
    socket.on('offer', onOffer);
    socket.on('answer', onAnswer);
    socket.on('ice-candidate', onIce);
    socket.on('user-left', onLeft);
    socket.on('model-shared', onModel);
    socket.on('drawing-permission-state', onPermissions);
    socket.on('media-command', onMediaCommand);

    return () => {
      alive = false;
      socket.emit('leave-room', { room });
      socket.off('participants-update', onParticipants);
      socket.off('user-joined', onJoined);
      socket.off('offer', onOffer);
      socket.off('answer', onAnswer);
      socket.off('ice-candidate', onIce);
      socket.off('user-left', onLeft);
      socket.off('model-shared', onModel);
      socket.off('drawing-permission-state', onPermissions);
      socket.off('media-command', onMediaCommand);
      Object.values(peers.current).forEach(peer => peer.close());
      peers.current = {};
      pendingIce.current = {};
      negotiating.current = {};
      localStream.current?.getTracks().forEach(track => track.stop());
      attachLocalStream(null);
      socket.disconnect();
    };
  }, [room, user?.id]);

  async function replaceTrack(kind: 'audio' | 'video', track: MediaStreamTrack | null) {
    let addedNewSender = false;
    await Promise.all(Object.entries(peers.current).map(async ([peerId, pc]) => {
      const sender = pc.getSenders().find(s => s.track?.kind === kind);
      if (sender) await sender.replaceTrack(track);
      else if (track && localStream.current) {
        pc.addTrack(track, localStream.current);
        addedNewSender = true;
        window.setTimeout(() => renegotiatePeer(peerId), 150);
      }
    }));
    if (addedNewSender) window.setTimeout(() => renegotiateAll(), 250);
  }

  async function setMicEnabled(enabled: boolean) {
    if (enabled && !localStream.current?.getAudioTracks().length) {
      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({ video: false, audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        const audioTrack = audioOnly.getAudioTracks()[0];
        if (audioTrack) {
          if (!localStream.current) attachLocalStream(new MediaStream([audioTrack]));
          else localStream.current.addTrack(audioTrack);
          await replaceTrack('audio', audioTrack);
        }
      } catch {
        setError('Mikrofon açıla bilmədi. Brauzerdə Microphone permission Allow seçilməlidir.');
        return;
      }
    }
    localStream.current?.getAudioTracks().forEach(track => { track.enabled = enabled; });
    setMic(enabled);
    socket.emit('participant-muted', { room, userId: user?.id, muted: !enabled });
  }

  async function setCamEnabled(enabled: boolean) {
    if (enabled && !localStream.current?.getVideoTracks().length) {
      try {
        const videoOnly = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }, audio: false });
        const videoTrack = videoOnly.getVideoTracks()[0];
        if (videoTrack) {
          if (!localStream.current) attachLocalStream(new MediaStream([videoTrack]));
          else localStream.current.addTrack(videoTrack);
          setLocalDisplayStream(localStream.current ? new MediaStream(localStream.current.getTracks()) : videoOnly);
          await replaceTrack('video', videoTrack);
          setCam(true);
          socket.emit('participant-camera', { room, userId: user?.id, cameraOff: false });
          setError('');
        }
      } catch {
        setError('Kamera açıla bilmədi. Telefonda HTTPS, brauzerdə Camera permission Allow olmalıdır.');
        setCam(false);
        socket.emit('participant-camera', { room, userId: user?.id, cameraOff: true });
      }
      return;
    }

    localStream.current?.getVideoTracks().forEach(track => { track.enabled = enabled; });
    setCam(enabled);
    setLocalDisplayStream(localStream.current ? new MediaStream(localStream.current.getTracks()) : null);
    socket.emit('participant-camera', { room, userId: user?.id, cameraOff: !enabled });
  }

  async function shareScreen() {
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const screenTrack = screen.getVideoTracks()[0];
      await replaceTrack('video', screenTrack);
      screenTrack.onended = async () => {
        const cameraTrack = localStream.current?.getVideoTracks()[0] || null;
        await replaceTrack('video', cameraTrack);
      };
    } catch {}
  }

  async function uploadModel(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    const form = new FormData();
    form.append('model', file);
    form.append('room', room);
    const { data } = await api.post('/uploads/model', form);
    const shared = { path: data.path, extension: data.extension, name: data.originalName, kind: data.kind };
    setModel(shared);
    socket.emit('model-shared', { room, ...shared });
  }

  function toggleAllDrawing(allowed: boolean) {
    socket.emit('drawing-permission-update', { room, allowed });
  }

  function toggleUserDrawing(userId: string, allowed: boolean) {
    socket.emit('drawing-permission-user-update', { room, userId, allowed });
  }

  function sendMediaCommand(userId: string, action: string) {
    socket.emit('media-command', { room, userId, action });
  }

  const inviteUrl = `${window.location.origin}/meeting/${room}`;
  const selfParticipant: Participant | undefined = user ? {
    socketId: socket.id || 'local',
    userId: user.id,
    name: user.name,
    role: user.role,
    room,
    muted: !mic,
    cameraOff: !cam
  } : undefined;

  const tiles = useMemo<TileData[]>(() => {
    const list: TileData[] = [];
    if (selfParticipant) list.push({ id: 'self', participant: selfParticipant, stream: localDisplayStream || undefined, local: true });
    participants
      .filter(p => p.socketId !== socket.id)
      .forEach(p => list.push({ id: p.socketId, participant: p, stream: remoteStreams[p.socketId] }));
    return list.sort((a, b) => Number(isTeacherRole(b.participant.role)) - Number(isTeacherRole(a.participant.role)));
  }, [participants, remoteStreams, localDisplayStream, mic, cam, user?.id]);

  const videoGridClass = tiles.length <= 1 ? 'meet-grid-one' : tiles.length === 2 ? 'meet-grid-two' : tiles.length <= 4 ? 'meet-grid-four' : 'meet-grid-many';

  return (
    <main className="meet-page">
      <div className="meet-topbar">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-black text-white sm:text-2xl">{meeting?.title || 'Yeni dərs'}</h1>
          <p className="truncate text-xs text-slate-300 sm:text-sm">Kod: <b className="text-white">{room}</b> • {tiles.length} iştirakçı • Yazı: {permissionState.allAllowed ? 'hamıya açıq' : 'seçilən tələbələr'}</p>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2">
          <button className="meet-pill bg-white text-slate-950" onClick={() => navigator.clipboard.writeText(inviteUrl)}><Copy size={17}/>Link</button>
          {mediaState === 'blocked' && <span className="hidden rounded-full bg-yellow-400/20 px-3 py-2 text-xs font-bold text-yellow-100 md:inline">HTTPS lazımdır</span>}
        </div>
      </div>

      {error && <div className="meet-alert">{error}</div>}

      <div className="meet-main-grid">
        <section className="meet-video-panel">
          <div className="mb-3 flex items-center justify-between gap-2 text-slate-300">
            <span className="flex items-center gap-2 text-sm font-bold"><Video size={17}/>Canlı görüntü</span>
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold">Google Meet düzülüşü</span>
          </div>
          <div className={`meet-video-grid ${videoGridClass}`}>
            {tiles.map(tile => <VideoTile key={tile.id} participant={tile.participant} stream={tile.stream} local={tile.local} videoRef={tile.local ? localVideo : undefined} />)}
            {!tiles.length && <div className="flex min-h-[320px] items-center justify-center rounded-[1.5rem] bg-slate-900 text-slate-300">Kamera hazırlanır...</div>}
          </div>
          <div className="meet-controls">
            <button className={`meet-control ${mic ? '' : 'meet-control-danger'}`} onClick={() => setMicEnabled(!mic)}>{mic ? <Mic size={20}/> : <MicOff size={20}/>}<span>{mic ? 'Mikrofon' : 'Mic bağlı'}</span></button>
            <button className={`meet-control ${cam ? '' : 'meet-control-danger'}`} onClick={() => setCamEnabled(!cam)}>{cam ? <Camera size={20}/> : <CameraOff size={20}/>}<span>{cam ? 'Kamera' : 'Kamera bağlı'}</span></button>
            <button className="meet-control" onClick={shareScreen}><MonitorUp size={20}/><span>Ekran</span></button>
            <button className="meet-leave" onClick={() => navigate('/dashboard')}><PhoneOff size={20}/>Çıx</button>
          </div>
        </section>

        <aside className="meet-workspace">
          <div className="workspace-tabs">
            <TabButton active={activeTab === 'board'} onClick={() => setActiveTab('board')} icon={<PencilRuler size={17}/>} label="Lövhə" />
            <TabButton active={activeTab === 'model'} onClick={() => setActiveTab('model')} icon={<Box size={17}/>} label="3D" />
            <TabButton active={activeTab === 'chat'} onClick={() => setActiveTab('chat')} icon={<MessageCircle size={17}/>} label="Chat" />
            {teacher && <TabButton active={activeTab === 'people'} onClick={() => setActiveTab('people')} icon={<Users size={17}/>} label="İdarə" />}
          </div>

          <div className="workspace-content">
            {activeTab === 'board' && <Whiteboard room={room} canDraw={myCanDraw} teacher={teacher} drawingAllowed={permissionState.allAllowed} onToggleStudentDrawing={toggleAllDrawing} compact />}
            {activeTab === 'model' && <div className="rounded-[1.5rem] bg-white p-3 text-slate-950 sm:p-4">
              <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <div><h2 className="text-lg font-black sm:text-xl">3D dərs modeli</h2><p className="text-xs text-slate-500 sm:text-sm">Model və ya şəkil paylaş, hamı real-time görsün.</p></div>
                {model?.name && <span className="max-w-full truncate rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">{model.name}</span>}
              </div>
              {teacher && <form onSubmit={uploadModel} className="mb-3 flex flex-col gap-2 rounded-3xl bg-slate-50 p-2 sm:flex-row"><input type="file" accept=".glb,.gltf,.obj,.stl,.png,.jpg,.jpeg,.webp" onChange={e => setFile(e.target.files?.[0] || null)} className="min-w-0 flex-1 rounded-2xl bg-white px-3 py-2 text-sm"/><button className="btn-primary whitespace-nowrap"><UploadCloud size={18}/>3D paylaş</button></form>}
              <ModelViewer room={room} filePath={model?.path} extension={model?.extension} canControl={teacher}/>
            </div>}
            {activeTab === 'chat' && <div className="h-full min-h-[520px] overflow-hidden rounded-[1.5rem]"><ChatPanel room={room} user={user!} /></div>}
            {activeTab === 'people' && teacher && <TeacherPanel participants={participants} permissionState={permissionState} onToggleAll={toggleAllDrawing} onToggleUser={toggleUserDrawing} onMediaCommand={sendMediaCommand} />}
          </div>
        </aside>
      </div>
    </main>
  );
}

function TabButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: JSX.Element; label: string }) {
  return <button onClick={onClick} className={`workspace-tab ${active ? 'workspace-tab-active' : ''}`}>{icon}<span>{label}</span></button>;
}

function VideoTile({ participant, stream, local = false, videoRef }: { participant: Participant; stream?: MediaStream; local?: boolean; videoRef?: RefObject<HTMLVideoElement> }) {
  const ref = useRef<HTMLVideoElement>(null);
  const targetRef = videoRef || ref;

  useEffect(() => {
    if (targetRef.current) targetRef.current.srcObject = stream || null;
  }, [stream, targetRef]);

  const hasLiveVideo = Boolean(stream?.getVideoTracks().some(track => track.enabled && track.readyState === 'live'));
  const cameraOff = participant.cameraOff || !hasLiveVideo;
  const muted = participant.muted;
  const teacher = isTeacherRole(participant.role);
  const initial = participant.name?.trim()?.[0]?.toUpperCase() || '?';

  return (
    <div className={`video-tile ${teacher ? 'video-tile-teacher' : ''}`}>
      {stream && !cameraOff ? (
        <video ref={targetRef} autoPlay muted={local} playsInline className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#202124] to-[#111827] text-slate-200">
          <div className={`mb-3 flex h-20 w-20 items-center justify-center rounded-full text-4xl font-black ${teacher ? 'bg-emerald-700/80' : 'bg-brand-700/80'}`}>{initial}</div>
          <div className="flex items-center gap-2 text-sm"><CameraOff size={18}/>Kamera bağlıdır</div>
        </div>
      )}
      <div className="absolute right-3 top-3 rounded-full bg-black/45 p-2 text-white backdrop-blur">{muted ? <MicOff size={17}/> : <Mic size={17}/>}</div>
      <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 rounded-2xl bg-black/55 px-3 py-2 text-sm font-bold text-white backdrop-blur">
        <span className="truncate">{participant.name}{local ? ' • mən' : ''}{teacher ? ' • müəllim' : ''}</span>
        <span className="flex shrink-0 items-center gap-1">{cameraOff ? <CameraOff size={15}/> : <Camera size={15}/>}</span>
      </div>
    </div>
  );
}

function TeacherPanel({ participants, permissionState, onToggleAll, onToggleUser, onMediaCommand }: { participants: Participant[]; permissionState: PermissionState; onToggleAll: (allowed: boolean) => void; onToggleUser: (userId: string, allowed: boolean) => void; onMediaCommand: (userId: string, action: string) => void; }) {
  const students = participants.filter(p => p.role === 'student');
  return (
    <div className="rounded-[1.5rem] bg-white p-4 text-slate-950 shadow-soft">
      <div className="mb-3 flex items-center justify-between"><h2 className="flex items-center gap-2 font-black"><ShieldCheck size={19}/>Müəllim idarəsi</h2><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">{students.length} tələbə</span></div>
      <div className="mb-3 grid grid-cols-2 gap-2">
        <button className="btn-soft !px-2 text-xs" onClick={() => onToggleAll(true)}><Users size={15}/>Hamıya yazı aç</button>
        <button className="btn-soft !px-2 text-xs" onClick={() => onToggleAll(false)}><Users size={15}/>Hamıya yazı bağla</button>
      </div>
      <div className="space-y-2">
        {students.map(student => {
          const allowed = permissionState.allAllowed || permissionState.userIds.includes(student.userId);
          return <div key={student.socketId} className="rounded-2xl border border-slate-200 bg-slate-50 p-2">
            <div className="mb-2 flex items-center justify-between gap-2"><b className="truncate text-sm">{student.name}</b><span className={`rounded-full px-2 py-1 text-[11px] font-bold ${allowed ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>{allowed ? 'Yaza bilər' : 'Yaza bilməz'}</span></div>
            <div className="grid grid-cols-2 gap-1">
              <button className="btn-soft !rounded-xl !px-2 !py-1 text-[11px]" onClick={() => onToggleUser(student.userId, !allowed)}><UserCheck size={13}/>{allowed ? 'Yazını bağla' : 'Yazıya icazə'}</button>
              <button className="btn-soft !rounded-xl !px-2 !py-1 text-[11px]" onClick={() => onMediaCommand(student.userId, student.muted ? 'mic-on' : 'mute-mic')}>{student.muted ? 'Mic aç' : 'Mic bağla'}</button>
              <button className="btn-soft col-span-2 !rounded-xl !px-2 !py-1 text-[11px]" onClick={() => onMediaCommand(student.userId, student.cameraOff ? 'camera-on' : 'camera-off')}>{student.cameraOff ? 'Kamera aç' : 'Kamera bağla'}</button>
            </div>
          </div>;
        })}
        {!students.length && <p className="rounded-2xl bg-slate-50 p-3 text-sm text-slate-500">Tələbə qoşulanda burada görünəcək.</p>}
      </div>
    </div>
  );
}
