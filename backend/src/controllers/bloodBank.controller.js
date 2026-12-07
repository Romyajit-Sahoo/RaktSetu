const bloodBankSearchService = require('../services/bloodBankSearch.service');
const inventoryService = require('../services/inventory.service');

async function search(req, res, next) {
  try {
    const data = await bloodBankSearchService.searchBloodBanks(req.query);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function getMine(req, res, next) {
  try {
    const data = await inventoryService.getMyBloodBankDashboard(req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function updateInventory(req, res, next) {
  try {
    const data = await inventoryService.updateInventoryItem(req.user, req.body);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function confirmForRequest(req, res, next) {
  try {
    const data = await inventoryService.confirmAvailabilityForRequest(
      req.user,
      req.params.requestId,
      req.body
    );
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  search,
  getMine,
  updateInventory,
  confirmForRequest,
};
