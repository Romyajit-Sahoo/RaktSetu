export const ODISHA_DISTRICTS = [
  {
    id: 'khordha',
    labelKey: 'location.districts.khordha',
    point: { type: 'Point', coordinates: [85.8256, 20.2588] },
  },
  {
    id: 'cuttack',
    labelKey: 'location.districts.cuttack',
    point: { type: 'Point', coordinates: [85.8902, 20.4716] },
  },
  {
    id: 'puri',
    labelKey: 'location.districts.puri',
    point: { type: 'Point', coordinates: [85.8312, 19.8135] },
  },
  {
    id: 'balasore',
    labelKey: 'location.districts.balasore',
    point: { type: 'Point', coordinates: [86.9335, 21.4942] },
  },
  {
    id: 'sambalpur',
    labelKey: 'location.districts.sambalpur',
    point: { type: 'Point', coordinates: [83.9701, 21.4669] },
  },
  {
    id: 'ganjam',
    labelKey: 'location.districts.ganjam',
    point: { type: 'Point', coordinates: [84.7941, 19.3149] },
  },
  {
    id: 'sundargarh',
    labelKey: 'location.districts.sundargarh',
    point: { type: 'Point', coordinates: [84.8536, 22.2604] },
  },
];

export const ODISHA_PIN_CODES = {
  751001: {
    label: 'Bhubaneswar (751001)',
    point: { type: 'Point', coordinates: [85.8256, 20.2588] },
  },
  751019: {
    label: 'Patrapada, Bhubaneswar (751019)',
    point: { type: 'Point', coordinates: [85.7745, 20.2323] },
  },
  751024: {
    label: 'Patia, Bhubaneswar (751024)',
    point: { type: 'Point', coordinates: [85.8189, 20.3533] },
  },
  751007: {
    label: 'Saheed Nagar, Bhubaneswar (751007)',
    point: { type: 'Point', coordinates: [85.843, 20.289] },
  },
  752001: { label: 'Puri (752001)', point: { type: 'Point', coordinates: [85.8312, 19.8135] } },
  753001: {
    label: 'Cuttack Central (753001)',
    point: { type: 'Point', coordinates: [85.882, 20.4625] },
  },
  753007: {
    label: 'Mangalabag, Cuttack (753007)',
    point: { type: 'Point', coordinates: [85.8902, 20.4716] },
  },
  753014: {
    label: 'CDA, Cuttack (753014)',
    point: { type: 'Point', coordinates: [85.839, 20.474] },
  },
  756001: { label: 'Balasore (756001)', point: { type: 'Point', coordinates: [86.9335, 21.4942] } },
  768001: {
    label: 'Sambalpur (768001)',
    point: { type: 'Point', coordinates: [83.9701, 21.4669] },
  },
  760001: {
    label: 'Berhampur (760001)',
    point: { type: 'Point', coordinates: [84.7941, 19.3149] },
  },
  769001: { label: 'Rourkela (769001)', point: { type: 'Point', coordinates: [84.8536, 22.2604] } },
};

/**
 * Resolves a 6-digit Odisha PIN code to a GeoJSON Point and display label.
 * Falls back to prefix matching for Odisha 75x/76x PIN ranges if exact PIN is unmapped.
 * @param {string} pinInput
 * @returns {{ label: string, point: { type: 'Point', coordinates: [number, number] } } | null}
 */
export function resolveOdishaPin(pinInput) {
  const clean = String(pinInput || '').trim();
  if (!/^\d{6}$/.test(clean)) {
    return null;
  }
  if (ODISHA_PIN_CODES[clean]) {
    return ODISHA_PIN_CODES[clean];
  }
  if (clean.startsWith('751')) {
    return {
      label: `Bhubaneswar (${clean})`,
      point: { type: 'Point', coordinates: [85.8256, 20.2588] },
    };
  }
  if (clean.startsWith('753')) {
    return {
      label: `Cuttack (${clean})`,
      point: { type: 'Point', coordinates: [85.8902, 20.4716] },
    };
  }
  if (clean.startsWith('752')) {
    return { label: `Puri (${clean})`, point: { type: 'Point', coordinates: [85.8312, 19.8135] } };
  }
  if (clean.startsWith('756')) {
    return {
      label: `Balasore (${clean})`,
      point: { type: 'Point', coordinates: [86.9335, 21.4942] },
    };
  }
  if (clean.startsWith('768')) {
    return {
      label: `Sambalpur (${clean})`,
      point: { type: 'Point', coordinates: [83.9701, 21.4669] },
    };
  }
  if (clean.startsWith('760')) {
    return {
      label: `Berhampur (${clean})`,
      point: { type: 'Point', coordinates: [84.7941, 19.3149] },
    };
  }
  if (clean.startsWith('769')) {
    return {
      label: `Rourkela (${clean})`,
      point: { type: 'Point', coordinates: [84.8536, 22.2604] },
    };
  }
  return null;
}

export const DEFAULT_ODISHA_POINT = {
  type: 'Point',
  coordinates: [85.8256, 20.2588],
};
