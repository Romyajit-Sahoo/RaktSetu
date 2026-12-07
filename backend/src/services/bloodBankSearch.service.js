const Inventory = require('../models/inventory.model');
const { findNearbyBloodBanks } = require('../utils/geo');

const FRESH_HOURS = 24;
const STALE_HOURS = 72;

function computeStockBadge({ reportedUnits, lastUpdated, requestedUnits = 1 }) {
  if (!lastUpdated || reportedUnits <= 0) {
    return 'red';
  }
  const ageHours = (Date.now() - new Date(lastUpdated).getTime()) / (1000 * 60 * 60);
  if (ageHours > STALE_HOURS) {
    return 'red';
  }
  if (reportedUnits >= requestedUnits && ageHours <= FRESH_HOURS) {
    return 'green';
  }
  return 'yellow';
}

function summarizeInventoryForBank(records, { bloodGroup, component, requestedUnits }) {
  if (!records || records.length === 0) {
    return {
      reportedUnits: 0,
      lastUpdated: null,
      stockBadge: 'red',
    };
  }

  // Exact match when both bloodGroup and component are known.
  if (bloodGroup !== 'unknown' && component !== 'unknown') {
    const match = records[0];
    const reportedUnits = match.unitsAvailable || 0;
    const lastUpdated = match.lastUpdated || null;
    return {
      reportedUnits,
      lastUpdated: lastUpdated ? new Date(lastUpdated).toISOString() : null,
      stockBadge: computeStockBadge({ reportedUnits, lastUpdated, requestedUnits }),
    };
  }

  // Partial or unknown query: aggregate total units & newest update across matching records.
  let totalUnits = 0;
  let newestTimestamp = 0;
  for (const rec of records) {
    totalUnits += rec.unitsAvailable || 0;
    if (rec.lastUpdated) {
      const ts = new Date(rec.lastUpdated).getTime();
      if (ts > newestTimestamp) {
        newestTimestamp = ts;
      }
    }
  }

  const lastUpdated = newestTimestamp > 0 ? new Date(newestTimestamp) : null;
  let stockBadge = computeStockBadge({ reportedUnits: totalUnits, lastUpdated, requestedUnits });
  // If blood group or component is unknown, cap green -> yellow so families confirm exact type.
  if (stockBadge === 'green') {
    stockBadge = 'yellow';
  }

  return {
    reportedUnits: totalUnits,
    lastUpdated: lastUpdated ? lastUpdated.toISOString() : null,
    stockBadge,
  };
}

/**
 * Searches verified nearby blood banks sorted by distance and enriches them with
 * inventory counts, freshness badge (green/yellow/red), and lastUpdated timestamp.
 */
async function searchBloodBanks({
  bloodGroup = 'unknown',
  component = 'unknown',
  units = 1,
  lat,
  lng,
  radiusKm = 25,
}) {
  const nearbyBanks = await findNearbyBloodBanks({
    lng,
    lat,
    maxDistanceKm: radiusKm,
    limit: 20,
    verifiedOnly: true,
  });

  if (nearbyBanks.length === 0) {
    return [];
  }

  const bankIds = nearbyBanks.map((bank) => bank.bloodBankId);
  const inventoryFilter = { bloodBankId: { $in: bankIds } };
  if (bloodGroup !== 'unknown') {
    inventoryFilter.bloodGroup = bloodGroup;
  }
  if (component !== 'unknown') {
    inventoryFilter.component = component;
  }

  const inventoryRows = await Inventory.find(inventoryFilter).lean();
  const rowsByBank = new Map();
  for (const row of inventoryRows) {
    const key = row.bloodBankId.toString();
    if (!rowsByBank.has(key)) {
      rowsByBank.set(key, []);
    }
    rowsByBank.get(key).push(row);
  }

  return nearbyBanks.map((bank) => {
    const bankKey = bank.bloodBankId.toString();
    const { reportedUnits, lastUpdated, stockBadge } = summarizeInventoryForBank(
      rowsByBank.get(bankKey),
      { bloodGroup, component, requestedUnits: units }
    );

    return {
      bloodBankId: bankKey,
      name: bank.name,
      distanceKm: bank.distanceKm,
      phone: bank.phone,
      reportedUnits,
      stockBadge,
      lastUpdated,
      directions: {
        lat: bank.location.coordinates[1],
        lng: bank.location.coordinates[0],
      },
    };
  });
}

module.exports = {
  searchBloodBanks,
  computeStockBadge,
};
