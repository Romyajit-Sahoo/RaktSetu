import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useTranslation } from 'react-i18next';

const bankPinIcon = L.divIcon({
  className: 'raktasetu-map-pin',
  html: '<span style="font-size:28px;line-height:1;">🏥</span>',
  iconSize: [32, 32],
  iconAnchor: [16, 28],
});

/**
 * Lazy-loaded OpenStreetMap view of nearby blood banks.
 */
export function BloodBankMap({ banks = [], centerLat = 20.2588, centerLng = 85.8256 }) {
  const { t } = useTranslation();

  const mappable = banks.filter((b) => {
    const lat = b.directions?.lat ?? b.location?.coordinates?.[1];
    const lng = b.directions?.lng ?? b.location?.coordinates?.[0];
    return typeof lat === 'number' && typeof lng === 'number';
  });

  const firstLat = mappable[0]
    ? (mappable[0].directions?.lat ?? mappable[0].location?.coordinates?.[1])
    : centerLat;
  const firstLng = mappable[0]
    ? (mappable[0].directions?.lng ?? mappable[0].location?.coordinates?.[0])
    : centerLng;

  return (
    <div className="rounded-btn overflow-hidden border border-ink/20 h-[320px] w-full">
      <MapContainer
        center={[firstLat, firstLng]}
        zoom={12}
        scrollWheelZoom={false}
        className="h-full w-full"
      >
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {mappable.map((bank) => {
          const lat = bank.directions?.lat ?? bank.location?.coordinates?.[1];
          const lng = bank.directions?.lng ?? bank.location?.coordinates?.[0];
          return (
            <Marker key={bank.bloodBankId || bank.name} position={[lat, lng]} icon={bankPinIcon}>
              <Popup>
                <div className="space-y-1 text-base">
                  <p className="font-bold">{bank.name}</p>
                  {typeof bank.distanceKm === 'number' && (
                    <p>{t('banks.distanceKm', { distance: bank.distanceKm.toFixed(1) })}</p>
                  )}
                  {bank.phone && (
                    <a
                      href={`tel:${bank.phone}`}
                      className="text-status-info underline font-semibold"
                    >
                      {t('banks.callBank')} ({bank.phone})
                    </a>
                  )}
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}

export default BloodBankMap;
