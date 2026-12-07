const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { setIO } = require('../config/socket');
const User = require('../models/user.model');
const Donor = require('../models/donor.model');
const BloodRequest = require('../models/bloodRequest.model');
const logger = require('../utils/logger');

function canJoinRoom(socket, room) {
  if (typeof room !== 'string' || !room.includes(':')) {
    return false;
  }

  const colonIndex = room.indexOf(':');
  const prefix = room.slice(0, colonIndex);
  const targetId = room.slice(colonIndex + 1);
  if (!targetId) {
    return false;
  }

  if (socket.data.authType === 'patient') {
    return prefix === 'request' && targetId === socket.data.trackingToken;
  }

  if (socket.data.authType === 'user') {
    const user = socket.data.user;
    if (prefix === 'hospital') {
      return user.role === 'coordinator' && user.hospitalId === targetId;
    }
    if (prefix === 'bloodbank') {
      return user.role === 'bloodbank' && user.bloodBankId === targetId;
    }
    if (prefix === 'donor') {
      return user.role === 'donor' && (user.donorId === targetId || user.id === targetId);
    }
  }

  return false;
}

async function authenticateSocket(socket, next) {
  try {
    const auth = socket.handshake.auth || {};
    const token = typeof auth.token === 'string' ? auth.token.trim() : '';
    const trackingToken = typeof auth.trackingToken === 'string' ? auth.trackingToken.trim() : '';

    if (token) {
      let payload;
      try {
        payload = jwt.verify(token, env.jwtSecret);
      } catch {
        return next(new Error('UNAUTHENTICATED'));
      }

      if (!payload || payload.type !== 'access' || !payload.sub) {
        return next(new Error('UNAUTHENTICATED'));
      }

      const user = await User.findById(payload.sub)
        .select('role status hospitalId bloodBankId')
        .lean();

      if (!user || user.status !== 'approved') {
        return next(new Error('UNAUTHENTICATED'));
      }

      let donorId = null;
      if (user.role === 'donor') {
        const donor = await Donor.findOne({ userId: user._id }).select('_id').lean();
        donorId = donor ? donor._id.toString() : null;
      }

      socket.data.authType = 'user';
      socket.data.user = {
        id: user._id.toString(),
        role: user.role,
        hospitalId: user.hospitalId ? user.hospitalId.toString() : null,
        bloodBankId: user.bloodBankId ? user.bloodBankId.toString() : null,
        donorId,
      };
      return next();
    }

    if (trackingToken && trackingToken.length >= 8) {
      const requestDoc = await BloodRequest.findOne({ trackingToken })
        .select('_id trackingToken')
        .lean();
      if (!requestDoc) {
        return next(new Error('UNAUTHENTICATED'));
      }

      socket.data.authType = 'patient';
      socket.data.trackingToken = requestDoc.trackingToken;
      return next();
    }

    return next(new Error('UNAUTHENTICATED'));
  } catch (err) {
    logger.error({ errMessage: err.message }, 'Socket handshake authentication error');
    return next(new Error('UNAUTHENTICATED'));
  }
}

function joinDefaultRooms(socket) {
  if (socket.data.authType === 'patient') {
    socket.join(`request:${socket.data.trackingToken}`);
    return;
  }

  const user = socket.data.user;
  if (!user) return;

  if (user.role === 'coordinator' && user.hospitalId) {
    socket.join(`hospital:${user.hospitalId}`);
  } else if (user.role === 'bloodbank' && user.bloodBankId) {
    socket.join(`bloodbank:${user.bloodBankId}`);
  } else if (user.role === 'donor' && (user.donorId || user.id)) {
    socket.join(`donor:${user.donorId || user.id}`);
  }
}

function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.allowedOrigins.length === 1 ? env.allowedOrigins[0] : env.allowedOrigins,
      credentials: true,
    },
  });

  io.use(authenticateSocket);

  io.on('connection', (socket) => {
    joinDefaultRooms(socket);

    socket.on('join', (room, ack) => {
      if (canJoinRoom(socket, room)) {
        socket.join(room);
        if (typeof ack === 'function') {
          ack({ ok: true, room });
        }
        return;
      }

      socket.emit('error', {
        code: 'FORBIDDEN',
        message: 'Not authorized to join this room',
      });
      if (typeof ack === 'function') {
        ack({ ok: false, code: 'FORBIDDEN' });
      }
    });
  });

  setIO(io);
  return io;
}

module.exports = {
  initSocket,
  canJoinRoom,
};
