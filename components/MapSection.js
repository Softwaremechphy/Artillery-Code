"use client";

import { useEffect, useRef, useState, useMemo } from "react";
import L from "leaflet";

export default function MapSection({ soldiers: rawSoldiers = [], selectedSoldierId }) {
  const [soldiers, setSoldiers] = useState([]);
  const mapRef = useRef(null);
  const markersRef = useRef({});
  const outOfBoundsMarkersRef = useRef({});
  const distanceLinesRef = useRef({});
  const distanceLabelsRef = useRef({});
  const mapInitializedRef = useRef(false);
  const mbTilesLayerRef = useRef(null);
  const mapContainerRef = useRef(null);

  const [trailsData, setTrailsData] = useState({});
  const [colorMap, setColorMap] = useState({});
  const [loader, setLoader] = useState("");
  const [progress, setProgress] = useState(0);
  const [mapBounds, setMapBounds] = useState(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [defaultZoomLevel, setDefaultZoomLevel] = useState(15);
  const [showControls, setShowControls] = useState(true);
  const [mapMetadataBounds, setMapMetadataBounds] = useState(null);
  const [outOfBoundsSoldiers, setOutOfBoundsSoldiers] = useState({});
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showPathTracking, setShowPathTracking] = useState(true);

  // 3D Override Modal
  const [overrideModal, setOverrideModal] = useState(null);
  const [overrideCoords, setOverrideCoords] = useState({ x: "", y: "", z: "" });
  const [overrideStatus, setOverrideStatus] = useState("");

  /* --------------------------------------------------------------- */
  /* ----------------------- COLOUR PALETTE ------------------------ */
  /* --------------------------------------------------------------- */
  const soldierColors = [
    "#00FF00", "#0000FF", "#FFFF00", "#FF00FF", "#00FFFF",
    "#FFA500", "#800080", "#FFFFFF", "#000000"
  ];

  /* --------------------------------------------------------------- */
  /* ----------------------- DATA NORMALIZATION -------------------- */
  /* --------------------------------------------------------------- */
  useEffect(() => {
    const normalized = rawSoldiers
      .map((s) => {
        if (s.gps && s.imu) return s;

        const soldierId = String(s.soldier_id ?? s.id ?? "unknown");
        const lat = Number(s.lat ?? s.latitude ?? s.gps?.latitude);
        const lon = Number(s.lon ?? s.lng ?? s.longitude ?? s.gps?.longitude);
        const heading = Number(s.heading ?? 0);
        const yaw_adjust = Number(s.yaw ?? 0);
        const roll = Number(s.roll ?? 0);
        const pitch = Number(s.pitch ?? 0);
        const hit_status = s.status === 1 || s.hit_status === true;

        if (isNaN(lat) || isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
          console.warn(`Invalid coordinates for soldier ${soldierId}:`, s);
          return null;
        }

        return {
          soldier_id: soldierId,
          gps: { latitude: lat, longitude: lon },
          imu: { yaw: yaw_adjust, roll, pitch },
          heading,
          hit_status,
          ...s,
        };
      })
      .filter(Boolean);

    setSoldiers(normalized);
  }, [rawSoldiers]);

  /* --------------------------------------------------------------- */
  /* ------------------- STABLE SEQUENTIAL COLOUR MAP -------------- */
  /* --------------------------------------------------------------- */
  const stableColorMap = useMemo(() => {
    const map = {};
    const sorted = [...soldiers]
      .map(s => ({ ...s, soldier_id: String(s.soldier_id ?? "") }))
      .sort((a, b) => String(a.soldier_id).localeCompare(String(b.soldier_id), undefined, { numeric: true, sensitivity: 'base' }));

    sorted.forEach((s, idx) => {
      const id = String(s.soldier_id);
      if (id && id !== "unknown") {
        map[id] = soldierColors[idx % soldierColors.length];
      }
    });

    return map;
  }, [soldiers]);

  useEffect(() => setColorMap(stableColorMap), [stableColorMap]);

  /* --------------------------------------------------------------- */
  /* --------------------------- DISTANCE -------------------------- */
  /* --------------------------------------------------------------- */
  function calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371e3;
    const φ1 = (lat1 * Math.PI) / 180;
    const φ2 = (lat2 * Math.PI) / 180;
    const Δφ = ((lat2 - lat1) * Math.PI) / 180;
    const Δλ = ((lon2 - lon1) * Math.PI) / 180;

    const a = Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  /* --------------------------------------------------------------- */
  /* --------------------------- BOUNDS ---------------------------- */
  /* --------------------------------------------------------------- */
  function isWithinBounds(lat, lng, bounds) {
    if (!bounds) return true;
    return lat >= bounds.south && lat <= bounds.north && lng >= bounds.west && lng <= bounds.east;
  }

  function parseBounds(boundsString) {
    if (!boundsString) return null;
    const coords = boundsString.split(",").map(Number);
    if (coords.length === 4) {
      return { west: coords[0], south: coords[1], east: coords[2], north: coords[3] };
    }
    return null;
  }

  /* --------------------------------------------------------------- */
  /* -------------------------- FULLSCREEN ------------------------ */
  /* --------------------------------------------------------------- */
  const toggleFullscreen = () => {
    const mapContainer = document.querySelector('.map-container');
    if (!document.fullscreenElement) {
      mapContainer?.requestFullscreen().then(() => {
        setIsFullscreen(true);
        setTimeout(() => mapRef.current?.invalidateSize(), 100);
      });
    } else {
      document.exitFullscreen().then(() => {
        setIsFullscreen(false);
        setTimeout(() => mapRef.current?.invalidateSize(), 100);
      });
    }
  };

  const togglePathTracking = () => setShowPathTracking(!showPathTracking);

  /* --------------------------------------------------------------- */
  /* --------------------- 3D OVERRIDE HANDLER --------------------- */
  /* --------------------------------------------------------------- */
  const sendOverride = async () => {
    if (!overrideModal || !overrideCoords.x || !overrideCoords.y || !overrideCoords.z) {
      setOverrideStatus("All fields required");
      return;
    }

    const x = parseFloat(overrideCoords.x);
    const y = parseFloat(overrideCoords.y);
    const z = parseFloat(overrideCoords.z);

    if (isNaN(x) || isNaN(y) || isNaN(z)) {
      setOverrideStatus("Invalid coordinate values");
      return;
    }

    const payload = {
      corrections: [
        {
          gun_id: parseInt(overrideModal.id),
          x,
          y,
          z
        }
      ]
    };

    setOverrideStatus("Sending...");

    try {
      const res = await fetch("http://localhost:8001/api/zigbee-override", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      let data;
      try {
        data = await res.json();
      } catch {
        data = { error: "Unknown response format" };
      }

      if (res.ok) {
        setOverrideStatus("Sent to Zigbee");
        setTimeout(() => setOverrideModal(null), 1500);
      } else {
        setOverrideStatus(data.error || "Failed to send");
      }
    } catch (err) {
      console.error("Override error:", err);
      setOverrideStatus("Network error: " + err.message);
    }
  };

  /* --------------------------------------------------------------- */
  /* --------------------------- MAP INIT ------------------------- */
  /* --------------------------------------------------------------- */
  useEffect(() => {
    const timer = setTimeout(() => {
      const container = document.getElementById("mapid");
      if (!container || mapInitializedRef.current || mapRef.current) return;

      mapContainerRef.current = container;

      if (!document.getElementById("leaflet-css")) {
        const link = document.createElement("link");
        link.id = "leaflet-css";
        link.rel = "stylesheet";
        link.href = "/leaflet.css";
        document.head.appendChild(link);
      }

      setLoader("Initializing map…");

      try {
        mapRef.current = L.map(container, {
          center: [28.5471399, 77.1945754],
          zoom: 15,
          minZoom: 10,
          maxZoom: 21,
          preferCanvas: true,
          zoomControl: true,
          attributionControl: false,
        });

        class MBTilesLayer extends L.TileLayer {
          _db = null;

          loadMBTilesFromArrayBuffer = (buf) => {
            try {
              this._db = new window.SQL.Database(new Uint8Array(buf));
              this._getMetadata();
              setLoader("");
              setProgress(100);
              setMapLoaded(true);
              setShowControls(false);
              this.redraw();
            } catch (e) {
              setLoader(`Error loading MBTiles: ${e.message}`);
              setProgress(0);
            }
          };

          _getMetadata = () => {
            if (!this._db) return;
            try {
              const metaStmt = this._db.prepare("SELECT name, value FROM metadata");
              const metadata = {};
              while (metaStmt.step()) {
                const row = metaStmt.getAsObject();
                metadata[row.name] = row.value;
              }
              metaStmt.free();

              if (metadata.bounds) {
                const bounds = parseBounds(metadata.bounds);
                setMapMetadataBounds(bounds);
              }

              const zoomStmt = this._db.prepare("SELECT DISTINCT zoom_level FROM tiles ORDER BY zoom_level");
              const zooms = [];
              while (zoomStmt.step()) zooms.push(zoomStmt.getAsObject().zoom_level);
              zoomStmt.free();

              const minZoom = Math.min(...zooms);
              const maxZoom = Math.max(...zooms);

              this.options.minZoom = minZoom;
              this.options.maxZoom = Math.min(maxZoom, 21);
              mapRef.current.setMinZoom(minZoom);
              mapRef.current.setMaxZoom(Math.min(maxZoom, 21));

              if (metadata.bounds) {
                const [w, s, e, n] = metadata.bounds.split(",").map(Number);
                const sw = [s, w], ne = [n, e];
                const leafletBounds = L.latLngBounds(sw, ne);
                setMapBounds(leafletBounds);

                const idealZoom = mapRef.current.getBoundsZoom(leafletBounds);
                const clamped = Math.max(minZoom, Math.min(idealZoom, maxZoom - 1));
                setDefaultZoomLevel(clamped);

                setTimeout(() => {
                  mapRef.current.fitBounds(leafletBounds, { maxZoom: clamped, padding: [10, 10] });
                }, 100);
              }
            } catch (e) {
              console.error("Metadata error:", e);
            }
          };

          loadMBTilesFromPath = (path) => {
            setLoader(`Loading ${path}…`);
            setMapLoaded(false);
            setProgress(0);
            fetch(path)
              .then(async (res) => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const total = parseInt(res.headers.get("Content-Length") || "0", 10);
                let loaded = 0;
                const reader = res.body.getReader();
                const chunks = [];

                while (true) {
                  const { done, value } = await reader.read();
                  if (done) break;
                  chunks.push(value);
                  loaded += value.length;
                  if (total) {
                    const pct = Math.round((loaded / total) * 100);
                    setProgress(pct);
                    setLoader(`Loading map: ${pct}%`);
                  }
                }

                const buffer = new Uint8Array(loaded);
                let offset = 0;
                for (const c of chunks) {
                  buffer.set(c, offset);
                  offset += c.length;
                }
                this.loadMBTilesFromArrayBuffer(buffer.buffer);
              })
              .catch((e) => {
                setLoader(`Error: ${e.message}`);
                setProgress(0);
              });
          };

          createTile(coords, done) {
            const img = document.createElement("img");
            if (!this._db) {
              img.src = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVQIHWNgAAIAAAUAAY27m/MAAAAASUVORK5CYII=";
              setTimeout(() => done(null, img), 100);
              return img;
            }

            const { z, x, y } = coords;
            const tmsY = Math.pow(2, z) - y - 1;

            try {
              const stmt = this._db.prepare("SELECT tile_data FROM tiles WHERE zoom_level=? AND tile_column=? AND tile_row=?");
              stmt.bind([z, x, tmsY]);
              if (stmt.step()) {
                const data = stmt.getAsObject().tile_data;
                if (data?.length) {
                  const blob = new Blob([new Uint8Array(data)], { type: "image/png" });
                  const url = URL.createObjectURL(blob);
                  img.onload = () => { URL.revokeObjectURL(url); done(null, img); };
                  img.onerror = () => { URL.revokeObjectURL(url); done(null, img); };
                  img.src = url;
                } else done(null, img);
              } else done(null, img);
              stmt.free();
            } catch (e) {
              console.error(e);
              done(null, img);
            }
            return img;
          }
        }

        mbTilesLayerRef.current = new MBTilesLayer({ minZoom: 1, maxZoom: 21, tms: true });
        mbTilesLayerRef.current.addTo(mapRef.current);
        setLoader("Please load Map file");
        mapInitializedRef.current = true;

        const script = document.createElement("script");
        script.src = "/sqljs/sql-wasm.js";
        script.onload = () => {
          window.initSqlJs({ locateFile: () => "/sqljs/sql-wasm.wasm" }).then((SQL) => {
            window.SQL = SQL;
          });
        };
        document.body.appendChild(script);
      } catch (e) {
        setLoader(`Map Error: ${e.message}`);
      }
    }, 0);

    return () => {
      clearTimeout(timer);
      if (mapRef.current) mapRef.current.remove();
      mapRef.current = null;
      mapInitializedRef.current = false;
    };
  }, []);

  /* --------------------------------------------------------------- */
  /* --------------------------- TRAILS --------------------------- */
  /* --------------------------------------------------------------- */
  useEffect(() => {
    if (!mapInitializedRef.current) return;
    setTrailsData((prev) => {
      const next = { ...prev };
      let changed = false;
      soldiers.forEach((s) => {
        if (s?.soldier_id && s.gps?.latitude != null && s.gps?.longitude != null) {
          const id = s.soldier_id;
          const point = [s.gps.latitude, s.gps.longitude];
          if (!next[id]) next[id] = [];
          const last = next[id][next[id].length - 1];
          if (!last || last[0] !== point[0] || last[1] !== point[1]) {
            next[id].push(point);
            changed = true;
          }
        }
      });
      return changed ? next : prev;
    });
  }, [soldiers]);

  /* --------------------------------------------------------------- */
  /* ----------------------- OUT OF BOUNDS ----------------------- */
  /* --------------------------------------------------------------- */
  useEffect(() => {
    if (!mapMetadataBounds) {
      setOutOfBoundsSoldiers({});
      return;
    }
    const out = {};
    soldiers.forEach((s) => {
      if (
        s?.soldier_id &&
        s.gps?.latitude != null &&
        s.gps?.longitude != null &&
        !isWithinBounds(s.gps.latitude, s.gps.longitude, mapMetadataBounds)
      ) {
        out[s.soldier_id] = {
          originalLat: s.gps.latitude,
          originalLng: s.gps.longitude,
          soldier: s,
        };
      }
    });
    setOutOfBoundsSoldiers(out);
  }, [soldiers, mapMetadataBounds]);

  /* --------------------------------------------------------------- */
  /* --------------------------- MARKERS -------------------------- */
  /* --------------------------------------------------------------- */
  useEffect(() => {
    if (!mapInitializedRef.current || !mapRef.current) return;
    const map = mapRef.current;

    // Clear out-of-bounds markers
    Object.values(outOfBoundsMarkersRef.current).forEach((m) => map.removeLayer(m));
    outOfBoundsMarkersRef.current = {};

    Object.entries(outOfBoundsSoldiers).forEach(([id, data]) => {
      const { soldier } = data;
      const base = colorMap[id] || soldierColors[0];
      const color = soldier.hit_status ? "#ff4444" : base;
      const heading = soldier.heading ?? 0;
      const yaw_adjust = soldier.imu?.yaw ?? 0;
      const effective_yaw = ((heading + yaw_adjust) % 360 + 360) % 360;
      const is_adjusted = Math.abs(yaw_adjust) > 0.1;
      const strokeDasharray = is_adjusted ? "2,2" : "none";

      const svg = `<svg width="36" height="36" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg">
        <circle cx="18" cy="18" r="15" fill="${color}" opacity="0.8" stroke="#ff0000" stroke-width="3" stroke-dasharray="3,3">
          <animate attributeName="opacity" values="0.3;1;0.3" dur="1s" repeatCount="indefinite"/>
        </circle>
        <circle cx="18" cy="18" r="10" fill="${color}" opacity="0.9"/>
        <path d="M18,18 L18,6 L13,11 L18,6 L23,11 Z" fill="#000" stroke="#ff0000" stroke-width="1" stroke-dasharray="${strokeDasharray}" transform="rotate(${effective_yaw},18,18)"/>
        <text x="18" y="30" text-anchor="middle" fill="#ff0000" font-size="9" font-weight="bold">OUT</text>
      </svg>`;

      const center = map.getCenter();
      const icon = L.divIcon({ className: "out-of-bounds-marker", html: svg, iconSize: [36, 36], iconAnchor: [18, 18] });
      const m = L.marker([center.lat, center.lng], { icon });
      m.bindPopup(`<b>${id} - OUT OF BOUNDS</b><br/>Lat: ${data.originalLat}<br/>Lng: ${data.originalLng}<br/><span style="color:#ff0000;font-weight:bold;">Outside map area!</span>`);
      m.addTo(map);
      outOfBoundsMarkersRef.current[id] = m;
    });

    // WGS84 Formatter
   // --- helpers ---
function toRadians(deg) {
  return deg * (Math.PI / 180);
}

// --- convert WGS84 lat/lon → easting/northing ---
function latLonToEN(lat, lon) {
  lat = Number(lat);
  lon = Number(lon);

  if (isNaN(lat) || isNaN(lon)) {
    return { easting: 0, northing: 0 };
  }

  const a = 6377563.396;
  const b = 6356256.909;
  const F0 = 0.9996012717;
  const lat0 = toRadians(49);
  const lon0 = toRadians(-2);
  const N0 = -100000;
  const E0 = 400000;
  const e2 = 1 - (b * b) / (a * a);
  const n = (a - b) / (a + b);
  const latRad = toRadians(lat);
  const lonRad = toRadians(lon);
  const nu = a * F0 / Math.sqrt(1 - e2 * Math.sin(latRad) ** 2);
  const rho = a * F0 * (1 - e2) / Math.pow(1 - e2 * Math.sin(latRad) ** 2, 1.5);
  const eta2 = nu / rho - 1;

  const M =
    b * F0 *
    ((1 + n + (5 / 4) * n ** 2 + (5 / 4) * n ** 3) * (latRad - lat0) -
      (3 * n + 3 * n ** 2 + (21 / 8) * n ** 3) *
        Math.sin(latRad - lat0) *
        Math.cos(latRad + lat0) +
      ((15 / 8) * n ** 2 + (15 / 8) * n ** 3) *
        Math.sin(2 * (latRad - lat0)) *
        Math.cos(2 * (latRad + lat0)) -
      (35 / 24) *
        n ** 3 *
        Math.sin(3 * (latRad - lat0)) *
        Math.cos(3 * (latRad + lat0)));

  const lonDiff = lonRad - lon0;
  const cosLat = Math.cos(latRad);
  const sinLat = Math.sin(latRad);
  const tanLat = Math.tan(latRad);

  const I = M + N0;
  const II = (nu / 2) * sinLat * cosLat;
  const III =
    (nu / 24) * sinLat * cosLat ** 3 * (5 - tanLat ** 2 + 9 * eta2);
  const IIIA =
    (nu / 720) * sinLat * cosLat ** 5 * (61 - 58 * tanLat ** 2 + tanLat ** 4);
  const IV = nu * cosLat;
  const V = (nu / 6) * cosLat ** 3 * (nu / rho - tanLat ** 2);
  const VI =
    (nu / 120) *
    cosLat ** 5 *
    (5 - 18 * tanLat ** 2 + tanLat ** 4 + 14 * eta2 - 58 * tanLat ** 2 * eta2);

  const N =
    I + II * lonDiff ** 2 + III * lonDiff ** 4 + IIIA * lonDiff ** 6;
  const E =
    E0 + IV * lonDiff + V * lonDiff ** 3 + VI * lonDiff ** 5;

  return {
    easting: Math.round(E),
    northing: Math.round(N),
  };
}

// --- main formatter ---
 function latLonToUTM(lat, lon) {
  // Determine UTM zone
  const zone = Math.floor((lon + 180) / 6) + 1;
  const centralMeridian = (zone - 1) * 6 - 180 + 3;
  
  // Constants for WGS84
  const a = 6378137.0;
  const f = 1 / 298.257223563;
  const k0 = 0.9996;
  
  const e = Math.sqrt(2 * f - f * f);
  const e2 = e * e;
  
  // Convert to radians
  const latRad = lat * Math.PI / 180;
  const lonRad = lon * Math.PI / 180;
  const centralMeridianRad = centralMeridian * Math.PI / 180;
  
  const cosLat = Math.cos(latRad);
  const sinLat = Math.sin(latRad);
  const tanLat = Math.tan(latRad);
  
  const lonDiff = lonRad - centralMeridianRad;
  
  const N = a / Math.sqrt(1 - e2 * sinLat * sinLat);
  const T = tanLat * tanLat;
  const C = (e2 / (1 - e2)) * cosLat * cosLat;
  const A = lonDiff * cosLat;
  
  const e4 = e2 * e2;
  const e6 = e4 * e2;
  const M = a * ((1 - e2/4 - 3*e4/64 - 5*e6/256) * latRad -
              (3*e2/8 + 3*e4/32 + 45*e6/1024) * Math.sin(2*latRad) +
              (15*e4/256 + 45*e6/1024) * Math.sin(4*latRad) -
              (35*e6/3072) * Math.sin(6*latRad));
  
  const easting = k0 * N * (A + (1-T+C)*A*A*A/6 + 
              (5-18*T+T*T+72*C-58*(e2/(1-e2)))*A*A*A*A*A/120) + 500000;
  
  const northing = k0 * (M + N*tanLat*(A*A/2 + 
              (5-T+9*C+4*C*C)*A*A*A*A/24 +
              (61-58*T+T*T+600*C-330*(e2/(1-e2)))*A*A*A*A*A*A/720));
  
  const finalNorthing = lat < 0 ? northing + 10000000 : northing;
  
  return {
    easting: Math.round(easting),
    northing: Math.round(finalNorthing)
  };
}

// Function name matches what your code is calling
function formatWGS84(lat, lon, heading) {
  const { easting, northing } = latLonToUTM(lat, lon);
  
  return `Easting: ${easting}<br>Northing: ${northing}`;
}

    // Update soldier markers
    soldiers.forEach((s) => {
      if (!s?.soldier_id || s.gps?.latitude == null || s.gps?.longitude == null || outOfBoundsSoldiers[s.soldier_id]) {
        if (markersRef.current[s.soldier_id]) {
          map.removeLayer(markersRef.current[s.soldier_id]);
          delete markersRef.current[s.soldier_id];
        }
        return;
      }

      const id = s.soldier_id;
      const base = colorMap[id] || soldierColors[0];
      const color = s.hit_status ? "#ff4444" : base;
      const heading = s.heading ?? 0;
      const yaw_adjust = s.imu?.yaw ?? 0;
      const effective_yaw = ((heading + yaw_adjust) % 360 + 360) % 360;
      const is_adjusted = Math.abs(yaw_adjust) > 0.1;
      const strokeDasharray = is_adjusted ? "3,3" : "none";

      const svg = `<svg width="40" height="50" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
        <g transform="rotate(${effective_yaw} 512 512)">
          <path fill="${color}" stroke="#000000" stroke-width="1" stroke-dasharray="${strokeDasharray}" d="M424.012634,669.091187 
            C379.271606,642.414856 350.217468,604.438599 338.316345,553.883484 
            C318.716797,470.625824 360.598480,385.146484 438.424500,349.809143 
            C466.534607,337.045563 496.138702,332.219482 527.024719,334.472992 
            C559.412964,336.836090 588.724304,347.491241 615.404968,365.704712 
            C618.362366,367.723572 620.176880,367.494080 622.619934,364.995178 
            C654.655090,332.227448 686.753784,299.521637 718.880859,266.843903 
            C730.680115,254.842392 742.604614,242.964020 754.449158,231.006897 
            C756.181274,229.258270 757.785889,227.383301 759.387451,225.634521 
            C758.159302,223.170288 755.955750,223.070755 754.164612,222.435501 
            C732.351379,214.698837 710.499512,207.070923 688.694336,199.311569 
            C682.038086,196.942947 679.882507,192.069290 682.888611,187.086517 
            C684.318054,184.716995 686.672485,183.994553 689.053223,183.189392 
            C732.904846,168.358459 776.758362,153.533279 820.597351,138.664932 
            C838.258545,132.674957 855.866699,126.528412 873.536194,120.563286 
            C882.525085,117.528687 888.003540,122.381958 886.326599,131.718872 
            C885.915100,134.010193 885.435852,136.290421 884.939636,138.565247 
            C871.223083,201.443008 857.660767,264.355011 843.169922,327.061035 
            C842.353210,330.595245 841.875549,334.385010 838.197388,336.442596 
            C833.237732,339.217041 828.021790,337.053131 825.475586,330.924408 
            C816.977234,310.468750 808.557190,289.980621 800.117249,269.500763 
            C799.114990,267.068665 798.329834,264.516296 795.891846,262.420593 
            C789.642029,268.580139 783.359802,274.453979 777.431641,280.665771 
            C739.004395,320.931824 700.019531,360.652618 660.678406,400.022430 
            C657.376953,403.326294 656.806091,405.326843 659.713867,409.438782 
            C678.383972,435.840790 689.599792,465.308044 691.918762,497.509552 
            C695.467224,546.782959 682.104126,591.046082 649.838257,629.101562 
            C623.809753,659.800598 591.044495,679.538879 551.895020,688.085510 
            C507.170837,697.849182 464.525879,691.322449 424.012634,669.091187 z"/>
        </g>
      </svg>`;

      const icon = L.divIcon({ className: "soldier-marker", html: svg, iconSize: [36, 36], iconAnchor: [18, 18] });

      // BLACK TEXT IN POPUP
      const popupContent = `
        <div style="
          font-family:'Courier New',monospace;
          color:#000000;
          background:#ffffff;
          padding:12px;
          border-radius:6px;
          border:1px solid #00ffff;
        ">
          <b>${id}</b><br/>
         
          
${formatWGS84(s.gps.latitude, s.gps.longitude)}
          Heading: ${effective_yaw.toFixed(0)}°
          <br/><br/>
          <button onclick="window.open3DOverride('${id}',${s.gps.latitude},${s.gps.longitude})" 
                  style="
                    background:#00ffff;
                    color:black;
                    padding:6px 12px;
                    border:none;
                    border-radius:4px;
                    font-weight:bold;
                    cursor:pointer;
                    font-family:'Courier New';
                  ">
            3D Override
          </button>
        </div>
      `;

      if (!markersRef.current[id]) {
        const m = L.marker([s.gps.latitude, s.gps.longitude], { icon });
        m.bindPopup(popupContent, { maxWidth: 300 });
        m.addTo(map);
        markersRef.current[id] = m;
      } else {
        const m = markersRef.current[id];
        m.setLatLng([s.gps.latitude, s.gps.longitude]);
        m.setIcon(icon);
        m.setPopupContent(popupContent);
      }
    });

    // Inject global function
    window.open3DOverride = (id, lat, lng) => {
      setOverrideModal({ id, lat, lng });
      setOverrideCoords({ x: "", y: "", z: "" });
      setOverrideStatus("");
    };
  }, [soldiers, colorMap, outOfBoundsSoldiers]);

  /* --------------------------------------------------------------- */
  /* ---------------------- DISTANCE / TRAILS --------------------- */
  /* --------------------------------------------------------------- */
  useEffect(() => {
    if (!mapInitializedRef.current || !mapRef.current) return;
    const map = mapRef.current;

    Object.values(distanceLinesRef.current).forEach((l) => map.removeLayer(l));
    Object.values(distanceLabelsRef.current).forEach((l) => map.removeLayer(l));
    distanceLinesRef.current = {};
    distanceLabelsRef.current = {};

    if (showPathTracking) {
      const cmd = soldiers.find((s) => s?.soldier_id === "1" && s.gps);
      if (cmd) {
        const cmdPos = [cmd.gps.latitude, cmd.gps.longitude];
        soldiers.forEach((s) => {
          if (s?.soldier_id && s.soldier_id !== "1" && s.gps && !outOfBoundsSoldiers[s.soldier_id]) {
            const pos = [s.gps.latitude, s.gps.longitude];
            const dist = calculateDistance(cmdPos[0], cmdPos[1], pos[0], pos[1]);
            const col = colorMap[s.soldier_id] || soldierColors[0];

            const line = L.polyline([cmdPos, pos], { color: col, weight: 2, opacity: 0.5, dashArray: "2,4" }).addTo(map);
            distanceLinesRef.current[s.soldier_id] = line;

            const mid = [(cmdPos[0] + pos[0]) / 2, (cmdPos[1] + pos[1]) / 2];
            const txt = dist < 1000 ? `${Math.round(dist)} m` : `${(dist / 1000).toFixed(2)} km`;
            const label = L.divIcon({
              className: "distance-label",
              html: `<div style="background:rgba(0,20,40,0.8);color:#66fcf1;font-family:'Courier New';font-size:12px;font-weight:bold;padding:8px 18px;border:1px solid #00ffff;border-radius:4px;">${txt}</div>`,
              iconSize: [60, 24],
              iconAnchor: [30, 12],
            });
            const lm = L.marker(mid, { icon: label }).addTo(map);
            distanceLabelsRef.current[s.soldier_id] = lm;
          }
        });
      }
    }

    Object.values(markersRef.current).forEach((m) => {
      if (m.trail) { map.removeLayer(m.trail); delete m.trail; }
    });

    if (showPathTracking) {
      if (!selectedSoldierId) {
        Object.entries(trailsData).forEach(([id, coords]) => {
          if (coords.length < 2 || outOfBoundsSoldiers[id]) return;
          const col = colorMap[id] || soldierColors[0];
          const pl = L.polyline(coords, { color: col, weight: 2, opacity: 1, dashArray: "4,6" }).addTo(map);
          if (markersRef.current[id]) markersRef.current[id].trail = pl;
        });
      } else {
        const coords = trailsData[selectedSoldierId] || [];
        if (coords.length > 1 && !outOfBoundsSoldiers[selectedSoldierId]) {
          const col = colorMap[selectedSoldierId] || soldierColors[0];
          const pl = L.polyline(coords, { color: col, weight: 3, opacity: 1, dashArray: "4,2" }).addTo(map);
          if (markersRef.current[selectedSoldierId]) markersRef.current[selectedSoldierId].trail = pl;
        }
      }
    }
  }, [soldiers, trailsData, selectedSoldierId, colorMap, outOfBoundsSoldiers, showPathTracking]);

  /* --------------------------------------------------------------- */
  /* -------------------------- UI HANDLERS ----------------------- */
  /* --------------------------------------------------------------- */
  const onPath = () => {
    const v = document.getElementById("filepath")?.value;
    if (v && mbTilesLayerRef.current) mbTilesLayerRef.current.loadMBTilesFromPath(v);
  };

  const onFile = (e) => {
    const f = e.target.files?.[0];
    if (f && mbTilesLayerRef.current) {
      setLoader(`Loading ${f.name}…`);
      setProgress(0);
      const r = new FileReader();
      r.onprogress = (ev) => {
        if (ev.lengthComputable) {
          const pct = Math.round((ev.loaded / ev.total) * 100);
          setProgress(pct);
          setLoader(`Loading ${f.name}: ${pct}%`);
        }
      };
      r.onload = () => mbTilesLayerRef.current.loadMBTilesFromArrayBuffer(r.result);
      r.onerror = () => { setLoader(`Error loading ${f.name}`); setProgress(0); };
      r.readAsArrayBuffer(f);
    }
  };

  const onFitBounds = () => {
    if (mapBounds && mapRef.current) {
      mapRef.current.fitBounds(mapBounds, { maxZoom: 18, padding: [20, 20] });
    }
  };

  const onDebugTiles = () => {
    if (!mbTilesLayerRef.current?._db) return;
    const db = mbTilesLayerRef.current._db;
    const stmt = db.prepare("SELECT zoom_level, tile_column, tile_row FROM tiles LIMIT 10");
    while (stmt.step()) console.log(stmt.getAsObject());
    stmt.free();
  };

  /* --------------------------------------------------------------- */
  /* ------------------------------ JSX --------------------------- */
  /* --------------------------------------------------------------- */
  return (
    <div className="map-container" style={{ position: "relative", height: "100%", width: "100%" }}>
      <style jsx>{`
        .scifi-panel {
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          z-index: 1000;
          background: linear-gradient(135deg, rgba(0, 20, 40, 0.95) 0%, rgba(0, 40, 80, 0.95) 100%);
          border: 2px solid #00ffff;
          border-radius: 12px;
          padding: 24px;
          box-shadow: 
            0 0 20px rgba(0, 255, 255, 0.3),
            inset 0 0 20px rgba(0, 255, 255, 0.1);
          backdrop-filter: blur(10px);
          min-width: 400px;
          animation: glow 2s ease-in-out infinite alternate;
        }

        @keyframes glow {
          from {
            box-shadow: 
              0 0 20px rgba(0, 255, 255, 0.3),
              inset 0 0 20px rgba(0, 255, 255, 0.1);
          }
          to {
            box-shadow: 
              0 0 30px rgba(0, 255, 255, 0.5),
              inset 0 0 30px rgba(0, 255, 255, 0.2);
          }
        }

        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }

        .scifi-title {
          color: #00ffff;
          text-align: center;
          font-family: 'Courier New', monospace;
          font-size: 18px;
          font-weight: bold;
          margin-bottom: 20px;
          text-shadow: 0 0 10px rgba(0, 255, 255, 0.8);
          letter-spacing: 2px;
        }

        .scifi-input-group {
          margin-bottom: 16px;
        }

        .scifi-label {
          display: block;
          color: #66fcf1;
          font-family: 'Courier New', monospace;
          font-size: 12px;
          margin-bottom: 6px;
          text-transform: uppercase;
          letter-spacing: 1px;
        }

        .scifi-input {
          width: 100%;
          background: rgba(0, 20, 40, 0.8);
          border: 1px solid #00ffff;
          border-radius: 6px;
          padding: 10px 12px;
          color: #66fcf1;
          font-family: 'Courier New', monospace;
          font-size: 14px;
          outline: none;
          transition: all 0.3s ease;
          box-sizing: border-box;
        }

        .scifi-input:focus {
          border-color: #66fcf1;
          box-shadow: 0 0 10px rgba(102, 252, 241, 0.3);
        }

        .scifi-input::placeholder {
          color: rgba(102, 252, 241, 0.5);
        }

        .scifi-button {
          background: linear-gradient(135deg, #00ffff 0%, #0080ff 100%);
          border: none;
          border-radius: 6px;
          padding: 10px 20px;
          color: #001122;
          font-family: 'Courier New', monospace;
          font-size: 12px;
          font-weight: bold;
          text-transform: uppercase;
          letter-spacing: 1px;
          cursor: pointer;
          transition: all 0.3s ease;
          width: 100%;
          margin-bottom: 8px;
        }

        .scifi-button:hover {
          background: linear-gradient(135deg, #66fcf1 0%, #00aaff 100%);
          box-shadow: 0 0 15px rgba(0, 255, 255, 0.5);
          transform: translateY(-1px);
        }

        .scifi-button:active {
          transform: translateY(0);
        }

        .scifi-file-input {
          background: rgba(0, 20, 40, 0.8);
          border: 1px dashed #00ffff;
          border-radius: 6px;
          padding: 12px;
          color: #66fcf1;
          font-family: 'Courier New', monospace;
          font-size: 12px;
          cursor: pointer;
          transition: all 0.3s ease;
          text-align: center;
          position: relative;
          overflow: hidden;
        }

        .scifi-file-input:hover {
          border-color: #66fcf1;
          background: rgba(0, 40, 80, 0.8);
        }

        .scifi-file-input input[type="file"] {
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          opacity: 0;
          cursor: pointer;
        }

        .loader-panel {
          position: absolute;
          top: 20px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 1000;
          background: rgba(0, 20, 40, 0.95);
          border: 1px solid #00ffff;
          border-radius: 8px;
          padding: 12px 20px;
          color: #66fcf1;
          font-family: 'Courier New', monospace;
          font-size: 14px;
          box-shadow: 0 0 15px rgba(0, 255, 255, 0.3);
        }

        .progress-bar {
          width: 100%;
          height: 8px;
          background: rgba(0, 20, 40, 0.8);
          border: 1px solid #00ffff;
          border-radius: 4px;
          margin-top: 8px;
          overflow: hidden;
        }

        .progress-fill {
          height: 100%;
          background: linear-gradient(90deg, #00ffff, #66fcf1);
          transition: width 0.3s ease;
        }

        .status-panel {
          position: absolute;
          top: 10px;
          right: 10px;
          z-index: 1000;
          background: rgba(0, 20, 40, 0.95);
          border: 1px solid #66fcf1;
          border-radius: 8px;
          padding: 12px;
          font-family: 'Courier New', monospace;
          font-size: 11px;
          max-width: 200px;
          color: #66fcf1;
          box-shadow: 0 0 10px rgba(102, 252, 241, 0.2);
        }

        .status-title {
          color: #00ffff;
          font-weight: bold;
          margin-bottom: 8px;
          text-transform: uppercase;
          letter-spacing: 1px;
        }

        .soldier-item {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-bottom: 4px;
        }

        .soldier-dot {
          width: 10px;
          height: 10px;
          border-radius: 50%;
          border: 1px solid #00ffff;
          flex-shrink: 0;
        }

        .out-of-bounds-indicator {
          color: #ff4444;
          font-size: 9px;
          font-weight: bold;
          margin-left: 4px;
          animation: pulse 1s ease-in-out infinite;
        }

        .close-button {
          position: absolute;
          top: 8px;
          right: 12px;
          background: none;
          border: none;
          color: #ff4444;
          font-size: 20px;
          cursor: pointer;
          font-family: 'Courier New', monospace;
          padding: 0;
          width: 24px;
          height: 24px;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.3s ease;
        }

        .close-button:hover {
          color: #ff6666;
          text-shadow: 0 0 10px rgba(255, 68, 68, 0.8);
          transform: scale(1.1);
        }

        .toggle-controls {
          position: absolute;
          bottom: 20px;
          left: 20px;
          z-index: 1000;
          background: linear-gradient(135deg, #00ffff 0%, #0080ff 100%);
          border: none;
          border-radius: 50%;
          padding: 12px;
          color: #001122;
          font-size: 16px;
          cursor: pointer;
          width: 48px;
          height: 48px;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 0 15px rgba(0, 255, 255, 0.3);
          transition: all 0.3s ease;
        }

        .toggle-controls:hover {
          transform: scale(1.1);
          box-shadow: 0 0 20px rgba(0, 255, 255, 0.5);
        }

        .fullscreen-button {
          position: absolute;
          top: 70px;
          right: 270px;
          z-index: 1000;
          background: linear-gradient(135deg, #ff9800 0%, #ff5722 100%);
          border: none;
          border-radius: 50%;
          padding: 12px;
          color: #fff;
          font-size: 16px;
          cursor: pointer;
          width: 48px;
          height: 48px;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 0 15px rgba(255, 152, 0, 0.3);
          transition: all 0.3s ease;
        }

        .fullscreen-button:hover {
          transform: scale(1.1);
          box-shadow: 0 0 20px rgba(255, 152, 0, 0.5);
        }

        .path-tracking-button {
          position: absolute;
          bottom: 80px;
          left: 20px;
          z-index: 1000;
          background: linear-gradient(135deg, ${showPathTracking ? '#4CAF50' : '#f44336'} 0%, ${showPathTracking ? '#2E7D32' : '#c62828'} 100%);
          border: none;
          border-radius: 50%;
          padding: 12px;
          color: #fff;
          font-size: 16px;
          cursor: pointer;
          width: 48px;
          height: 48px;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 0 15px ${showPathTracking ? 'rgba(76, 175, 80, 0.3)' : 'rgba(244, 67, 54, 0.3)'};
          transition: all 0.3s ease;
        }

        .path-tracking-button:hover {
          transform: scale(1.1);
          box-shadow: 0 0 20px ${showPathTracking ? 'rgba(76, 175, 80, 0.5)' : 'rgba(244, 67, 54, 0.5)'};
        }

        .map-container:fullscreen {
          background: #000;
        }

        .map-container:fullscreen .fullscreen-button {
          background: linear-gradient(135deg, #4CAF50 0%, #2E7D32 100%);
          box-shadow: 0 0 15px rgba(76, 175, 80, 0.3);
        }

        .map-container:fullscreen .fullscreen-button:hover {
          box-shadow: 0 0 20px rgba(76, 175, 80, 0.5);
        }

        .offline-indicator {
          position: absolute;
          bottom: 20px;
          right: 20px;
          z-index: 1000;
          background: rgba(0, 20, 40, 0.95);
          border: 1px solid #00ffff;
          border-radius: 8px;
          padding: 8px 12px;
          color: #00ffff;
          font-family: 'Courier New', monospace;
          font-size: 10px;
          text-transform: uppercase;
          letter-spacing: 1px;
          box-shadow: 0 0 10px rgba(0, 255, 255, 0.2);
        }

        .bounds-info {
          position: absolute;
          bottom: 140px;
          right: 20px;
          z-index: 1000;
          background: rgba(0, 20, 40, 0.95);
          border: 1px solid #ff9800;
          border-radius: 8px;
          padding: 8px 12px;
          color: #ff9800;
          font-family: 'Courier New', monospace;
          font-size: 9px;
          max-width: 200px;
          box-shadow: 0 0 10px rgba(255, 152, 0, 0.2);
        }

        .bounds-title {
          color: #ff9800;
          font-weight: bold;
          margin-bottom: 4px;
          text-transform: uppercase;
          letter-spacing: 1px;
        }

        .path-tracking-status {
          position: absolute;
          bottom: 140px;
          left: 20px;
          z-index: 1000;
          background: rgba(0, 20, 40, 0.95);
          border: 1px solid ${showPathTracking ? '#4CAF50' : '#f44336'};
          border-radius: 8px;
          padding: 8px 12px;
          color: ${showPathTracking ? '#4CAF50' : '#f44336'};
          font-family: 'Courier New', monospace;
          font-size: 10px;
          text-transform: uppercase;
          letter-spacing: 1px;
          box-shadow: 0 0 10px ${showPathTracking ? 'rgba(76, 175, 80, 0.2)' : 'rgba(244, 67, 54, 0.2)'};
        }

        .out-of-bounds-marker {
          animation: flicker 1s ease-in-out infinite !important;
        }

        @keyframes flicker {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.3; }
        }
      
        .override-modal {
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          background: #ffffff;
          border: 2px solid #00ffff;
          border-radius: 12px;
          padding: 24px;
          width: 340px;
          z-index: 2000;
       
          font-family: 'Courier New', monospace;
          color: #000000;
        }
        .override-title {
          text-align: center;
          font-weight: bold;
          margin-bottom: 16px;
          color: #00ffff;
          text-shadow: 0 0 10px #00ffff;
        }
        .override-input {
          width: 100%;
          background: #f0f0f0;
          border: 1px solid #00ffff;
          color: #000000;
          padding: 10px;
          margin: 8px 0;
          border-radius: 6px;
          font-family: 'Courier New';
          font-size: 14px;
        }
        .override-input::placeholder {
          color: #666666;
        }
        .override-send {
          background: linear-gradient(135deg, #00ff00, #008800);
          color: #000000;
          border: none;
          padding: 12px;
          width: 100%;
          font-weight: bold;
          border-radius: 6px;
          cursor: pointer;
          margin-top: 12px;
          font-size: 14px;
        }
        .override-close {
          position: absolute;
          top: 8px;
          right: 12px;
          background: none;
          border: none;
          color: #ff4444;
          font-size: 20px;
          cursor: pointer;
        }
        .override-status {
          text-align: center;
          margin-top: 8px;
          font-size: 12px;
          color: #00ff00;
          font-weight: bold;
        }
        .override-status.error {
          color: #ff4444;
        }
      `}</style>

      {/* Loader */}
      {loader && (
        <div className="loader-panel">
          <span>{loader}</span>
          {progress > 0 && progress < 100 && (
            <div className="progress-bar">
              <div className="progress-fill" style={{ width: `${progress}%` }} />
            </div>
          )}
        </div>
      )}

      {/* Control Panel */}
      {showControls && !mapLoaded && (
        <div className="scifi-panel">
          <button className="close-button" onClick={() => setShowControls(false)}>x</button>
          <div className="scifi-title">SELECT MAP</div>
          <div className="scifi-input-group">
            <label className="scifi-label">Map File Path</label>
            <input id="filepath" className="scifi-input" placeholder="Enter path to .mbtiles file" />
          </div>
          <button className="scifi-button" onClick={onPath}>Load From Path</button>
          <div className="scifi-input-group">
            <label className="scifi-label">Upload Map File</label>
            <div className="scifi-file-input">
              <input type="file" accept=".mbtiles" onChange={onFile} />
              Select .mbtiles file from device
            </div>
          </div>
          {mapBounds && <button className="scifi-button" onClick={onFitBounds}>Fit to Map Bounds</button>}
          <button className="scifi-button" onClick={onDebugTiles}>Debug Tiles</button>
        </div>
      )}

      {/* 3D OVERRIDE MODAL */}
      {overrideModal && (
        <div className="override-modal">
          <button className="override-close" onClick={() => setOverrideModal(null)}>x</button>
          <div className="override-title">3D OVERRIDE: {overrideModal.id}</div>
          <input
            className="override-input"
            placeholder="X (East, m)"
            value={overrideCoords.x}
            onChange={(e) => setOverrideCoords({ ...overrideCoords, x: e.target.value })}
          />
          <input
            className="override-input"
            placeholder="Y (North, m)"
            value={overrideCoords.y}
            onChange={(e) => setOverrideCoords({ ...overrideCoords, y: e.target.value })}
          />
          <input
            className="override-input"
            placeholder="Z (Height, m)"
            value={overrideCoords.z}
            onChange={(e) => setOverrideCoords({ ...overrideCoords, z: e.target.value })}
          />
          <button className="override-send" onClick={sendOverride}>
            SEND TO ZIGBEE
          </button>
          {overrideStatus && <div className={`override-status ${overrideStatus.includes("error") || overrideStatus.includes("Failed") ? "error" : ""}`}>{overrideStatus}</div>}
        </div>
      )}

      {/* Other UI */}
      {!showControls && !mapLoaded && (
        <button className="toggle-controls" onClick={() => setShowControls(true)}>Settings</button>
      )}

      <button className="fullscreen-button" onClick={toggleFullscreen}>
        {isFullscreen ? "Exit" : "Full"}
      </button>

      <button className="path-tracking-button" onClick={togglePathTracking}>
        {showPathTracking ? "Path" : "Pin"}
      </button>

      <div className="path-tracking-status">
        Path Tracking: {showPathTracking ? "ON" : "OFF"}
      </div>

      {soldiers.length > 0 && (
        <div className="status-panel">
          <div className="status-title">Active Units: {soldiers.length}</div>
          {Object.entries(colorMap)
            .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
            .map(([id, col]) => (
              <div key={id} className="soldier-item">
                <div className="soldier-dot" style={{ backgroundColor: col }} />
                <span>{id}</span>
                {outOfBoundsSoldiers[id] && <span className="out-of-bounds-indicator">OUT</span>}
              </div>
            ))}
        </div>
      )}

      <div id="mapid" style={{ height: "100%", width: "100%", border: "1px solid #66fcf1", borderRadius: 8, background: "#0a0a0a" }} />
    </div>
  );
}