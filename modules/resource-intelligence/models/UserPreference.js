const mongoose = require('mongoose');

const userPreferenceSchema = new mongoose.Schema(
  {
    identifier: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    categories: {
      type: [String],
      default: [],
    },
    locationConsent: {
      type: Boolean,
      default: false,
    },
    preferredLocation: {
      city: { type: String, trim: true, default: null },
      state: { type: String, trim: true, default: null },
      country: { type: String, trim: true, default: 'India' },
    },
  },
  {
    timestamps: true,
    collection: 'user_preferences',
  }
);

module.exports = mongoose.model('UserPreference', userPreferenceSchema);
