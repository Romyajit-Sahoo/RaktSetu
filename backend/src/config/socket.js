let ioInstance = null;

function setIO(io) {
  ioInstance = io;
}

function getIO() {
  return ioInstance;
}

/**
 * Emits a Socket.IO event to a specific room.
 * Safely no-ops when Socket.IO is not attached (e.g., HTTP-only unit tests).
 */
function emitToRoom(room, event, payload) {
  if (!ioInstance || !room) {
    return false;
  }
  ioInstance.to(room).emit(event, payload);
  return true;
}

module.exports = {
  setIO,
  getIO,
  emitToRoom,
};
