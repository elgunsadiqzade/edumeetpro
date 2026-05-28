import { io } from 'socket.io-client';
import { API_URL } from './api';

export const socket = io(API_URL || window.location.origin, {
  autoConnect: false,
  transports: ['websocket', 'polling'],
  reconnection: true,
  reconnectionAttempts: 8,
  reconnectionDelay: 700,
  timeout: 20000
});
