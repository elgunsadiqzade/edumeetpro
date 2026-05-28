import type { Server } from 'socket.io';
import { ChatMessage } from '../models/ChatMessage.js';
import { Meeting } from '../models/Meeting.js';

type JoinPayload = { room: string; userId: string; name: string; role?: string };
type RoomUser = JoinPayload & { socketId: string; muted?: boolean; cameraOff?: boolean };

const users = new Map<string, RoomUser>();

function roomUsers(room: string) {
  return Array.from(users.values()).filter(u => u.room === room);
}

async function emitPermissionState(io: Server, room: string) {
  const meeting = await Meeting.findOne({ code: room }).lean();
  const ownerId = meeting?.owner ? String(meeting.owner) : '';
  const userIds = Array.from(new Set([...(meeting?.allowedDrawUserIds ?? []), ownerId].filter(Boolean)));
  io.to(room).emit('drawing-permission-state', {
    room,
    allAllowed: meeting?.drawingAllowed ?? false,
    userIds
  });
}

export function setupSockets(io: Server) {
  io.on('connection', (socket) => {
    socket.on('join-room', async (payload: JoinPayload) => {
      const room = payload.room.toUpperCase();
      socket.join(room);
      users.set(socket.id, { ...payload, room, socketId: socket.id, muted: false, cameraOff: false });
      await Meeting.updateOne({ code: room }, { $addToSet: { participants: payload.userId }, active: true });
      const meeting = await Meeting.findOne({ code: room }).lean();

      socket.to(room).emit('user-joined', { socketId: socket.id, ...payload, room });
      {
        const ownerId = meeting?.owner ? String(meeting.owner) : '';
        const userIds = Array.from(new Set([...(meeting?.allowedDrawUserIds ?? []), ownerId].filter(Boolean)));
        socket.emit('drawing-permission-state', { room, allAllowed: meeting?.drawingAllowed ?? false, userIds });
      }
      if (meeting?.sharedModel?.path) socket.emit('model-shared', meeting.sharedModel);
      if (meeting?.modelTransform) socket.emit('model-transform-update', { room, transform: meeting.modelTransform });
      io.to(room).emit('participants-update', roomUsers(room));
    });

    socket.on('leave-room', ({ room }) => {
      socket.leave(room);
      socket.to(room).emit('user-left', { socketId: socket.id });
      users.delete(socket.id);
      io.to(room).emit('participants-update', roomUsers(room));
    });

    socket.on('offer', (data) => socket.to(data.to).emit('offer', { ...data, from: socket.id }));
    socket.on('answer', (data) => socket.to(data.to).emit('answer', { ...data, from: socket.id }));
    socket.on('ice-candidate', (data) => socket.to(data.to).emit('ice-candidate', { ...data, from: socket.id }));

    socket.on('chat-message', async (data) => {
      const msg = await ChatMessage.create({ meetingCode: data.room, senderId: data.senderId, senderName: data.senderName, text: String(data.text).slice(0, 1000) });
      io.to(data.room).emit('chat-message', { id: msg.id, senderId: msg.senderId, senderName: msg.senderName, text: msg.text, createdAt: msg.createdAt });
    });

    socket.on('whiteboard-draw', (data) => socket.to(data.room).emit('whiteboard-draw', data));
    socket.on('whiteboard-clear', (data) => socket.to(data.room).emit('whiteboard-clear', data));

    socket.on('model-shared', async (data) => {
      const room = data.room?.toUpperCase();
      const sharedModel = { path: data.path, extension: data.extension, name: data.name };
      await Meeting.updateOne({ code: room }, { sharedModel });
      socket.to(room).emit('model-shared', sharedModel);
    });

    socket.on('model-transform-update', async (data) => {
      const room = data.room?.toUpperCase();
      await Meeting.updateOne({ code: room }, { modelTransform: data.transform });
      socket.to(room).emit('model-transform-update', data);
    });

    socket.on('participant-muted', (data) => {
      const room = data.room?.toUpperCase();
      const current = users.get(socket.id);
      if (current) users.set(socket.id, { ...current, muted: data.muted });
      io.to(room).emit('participants-update', roomUsers(room));
    });

    socket.on('participant-camera', (data) => {
      const room = data.room?.toUpperCase();
      const current = users.get(socket.id);
      if (current) users.set(socket.id, { ...current, cameraOff: data.cameraOff });
      io.to(room).emit('participants-update', roomUsers(room));
    });

    socket.on('drawing-permission-update', async (data) => {
      const room = data.room?.toUpperCase();
      await Meeting.updateOne({ code: room }, { drawingAllowed: Boolean(data.allowed) });
      await emitPermissionState(io, room);
    });

    socket.on('drawing-permission-user-update', async (data) => {
      const room = data.room?.toUpperCase();
      const userId = String(data.userId || '');
      if (!room || !userId) return;
      if (data.allowed) {
        await Meeting.updateOne({ code: room }, { $addToSet: { allowedDrawUserIds: userId } });
      } else {
        await Meeting.updateOne({ code: room }, { $pull: { allowedDrawUserIds: userId } });
      }
      await emitPermissionState(io, room);
    });

    socket.on('media-command', (data) => {
      const room = data.room?.toUpperCase();
      const target = roomUsers(room).find(u => u.userId === data.userId);
      if (target) io.to(target.socketId).emit('media-command', { action: data.action, from: socket.id });
    });

    socket.on('disconnect', () => {
      const user = users.get(socket.id);
      if (user) {
        socket.to(user.room).emit('user-left', { socketId: socket.id });
        users.delete(socket.id);
        io.to(user.room).emit('participants-update', roomUsers(user.room));
      }
    });
  });
}
