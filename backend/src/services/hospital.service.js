const Hospital = require('../models/hospital.model');
const { AppError } = require('../middleware/error.middleware');

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function serializeHospital(doc, distanceKm = undefined) {
  const result = {
    hospitalId: doc._id.toString(),
    name: doc.name,
    address: doc.address,
    city: doc.city,
    phone: doc.phone,
    location: doc.location,
  };
  if (distanceKm !== undefined) {
    result.distanceKm = distanceKm;
  }
  return result;
}

/**
 * Searches verified hospitals by optional query text and/or proximity [lng, lat].
 */
async function searchHospitals({ q = '', lat, lng, limit = 20 }) {
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng);
  const queryFilter = { verified: true };
  const trimmedQuery = String(q || '').trim();

  if (trimmedQuery) {
    const regex = new RegExp(escapeRegex(trimmedQuery), 'i');
    queryFilter.$or = [{ name: regex }, { address: regex }, { city: regex }];
  }

  if (hasCoords) {
    const rows = await Hospital.aggregate([
      {
        $geoNear: {
          near: { type: 'Point', coordinates: [lng, lat] },
          distanceField: 'distanceMeters',
          spherical: true,
          key: 'location',
          query: queryFilter,
        },
      },
      { $limit: limit },
      {
        $project: {
          name: 1,
          address: 1,
          city: 1,
          phone: 1,
          location: 1,
          distanceKm: { $round: [{ $divide: ['$distanceMeters', 1000] }, 2] },
        },
      },
    ]);

    return rows.map((row) => serializeHospital(row, row.distanceKm));
  }

  const docs = await Hospital.find(queryFilter).sort({ name: 1 }).limit(limit).lean();
  return docs.map((doc) => serializeHospital(doc));
}

async function getHospitalById(id) {
  const doc = await Hospital.findById(id).lean();
  if (!doc) {
    throw new AppError(404, 'NOT_FOUND', 'Hospital not found');
  }
  return serializeHospital(doc);
}

module.exports = {
  searchHospitals,
  getHospitalById,
};
