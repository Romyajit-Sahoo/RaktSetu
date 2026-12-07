const mongoose = require('mongoose');

function isValidLngLat(coords) {
  if (!Array.isArray(coords) || coords.length !== 2) {
    return false;
  }
  const [lng, lat] = coords;
  return (
    typeof lng === 'number' &&
    typeof lat === 'number' &&
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lng >= -180 &&
    lng <= 180 &&
    lat >= -90 &&
    lat <= 90
  );
}

const geoPointSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['Point'],
      required: true,
      default: 'Point',
    },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator: isValidLngLat,
        message: 'Location coordinates must be [longitude, latitude] within [-180..180, -90..90]',
      },
    },
  },
  { _id: false }
);

module.exports = {
  geoPointSchema,
  isValidLngLat,
};
