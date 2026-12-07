const BloodBank = require('../models/bloodBank.model');
const { AppError } = require('../middleware/error.middleware');

/**
 * Finds verified (or all) blood banks within maxDistanceKm of [lng, lat],
 * sorted nearest-first using MongoDB 2dsphere $geoNear.
 */
async function findNearbyBloodBanks({
  lng,
  lat,
  maxDistanceKm = 25,
  limit = 20,
  verifiedOnly = true,
}) {
  const numLng = Number(lng);
  const numLat = Number(lat);
  const numMaxKm = Number(maxDistanceKm);
  const numLimit = Number(limit);

  if (
    !Number.isFinite(numLng) ||
    !Number.isFinite(numLat) ||
    numLng < -180 ||
    numLng > 180 ||
    numLat < -90 ||
    numLat > 90
  ) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Valid longitude and latitude are required');
  }

  if (!Number.isFinite(numMaxKm) || numMaxKm <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'maxDistanceKm must be a positive number');
  }

  const safeLimit = Number.isInteger(numLimit) && numLimit > 0 ? numLimit : 20;

  return BloodBank.aggregate([
    {
      $geoNear: {
        near: { type: 'Point', coordinates: [numLng, numLat] },
        distanceField: 'distanceMeters',
        maxDistance: numMaxKm * 1000,
        spherical: true,
        key: 'location',
        ...(verifiedOnly ? { query: { verified: true } } : {}),
      },
    },
    { $limit: safeLimit },
    {
      $project: {
        bloodBankId: '$_id',
        name: 1,
        address: 1,
        city: 1,
        phone: 1,
        location: 1,
        hospitalId: 1,
        verified: 1,
        distanceKm: { $round: [{ $divide: ['$distanceMeters', 1000] }, 2] },
      },
    },
  ]);
}

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Calculates great-circle distance in km between two [lng, lat] coordinate pairs.
 */
function haversineDistanceKm(coordsA, coordsB) {
  if (!Array.isArray(coordsA) || !Array.isArray(coordsB)) return null;
  const [lng1, lat1] = coordsA;
  const [lng2, lat2] = coordsB;
  if (![lng1, lat1, lng2, lat2].every(Number.isFinite)) return null;

  const R = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

module.exports = {
  findNearbyBloodBanks,
  haversineDistanceKm,
};
