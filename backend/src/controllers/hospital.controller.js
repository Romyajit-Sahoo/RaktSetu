const hospitalService = require('../services/hospital.service');

async function search(req, res, next) {
  try {
    const data = await hospitalService.searchHospitals(req.query);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function getById(req, res, next) {
  try {
    const data = await hospitalService.getHospitalById(req.params.id);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  search,
  getById,
};
