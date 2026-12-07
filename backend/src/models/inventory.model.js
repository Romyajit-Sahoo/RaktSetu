const mongoose = require('mongoose');
const { BLOOD_GROUPS, COMPONENTS } = require('../utils/constants');

const inventorySchema = new mongoose.Schema(
  {
    bloodBankId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BloodBank',
      required: true,
    },
    bloodGroup: {
      type: String,
      enum: BLOOD_GROUPS,
      required: true,
    },
    component: {
      type: String,
      enum: COMPONENTS,
      required: true,
    },
    unitsAvailable: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    lastUpdated: {
      type: Date,
      required: true,
      default: Date.now,
    },
    isMock: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

inventorySchema.index({ bloodBankId: 1, bloodGroup: 1, component: 1 }, { unique: true });

module.exports = mongoose.model('Inventory', inventorySchema);
