const { AppError } = require('./error.middleware');

/**
 * Restricts route access to users whose role is in allowedRoles.
 */
function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'UNAUTHENTICATED', 'Authentication required'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError(403, 'FORBIDDEN', 'Insufficient permissions for this action'));
    }

    return next();
  };
}

module.exports = {
  requireRole,
};
