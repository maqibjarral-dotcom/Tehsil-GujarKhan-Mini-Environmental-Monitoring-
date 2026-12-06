// ============================================================
// Assignment No. 3 (Lab) - Mini Environmental Monitoring Web GIS
// Library : OpenLayers
// API     : Open-Meteo (current weather, no API key needed)
// Extras  : Satellite basemap (Esri), place labels, search bar (Nominatim)
// Area    : Gujjar Khan, Rawalpindi District, Punjab, Pakistan
// ============================================================

// 1) Three locations from my hometown
//    NOTE: coordinates are approximate - verify on Google Maps if you want exact spots.
const locations = [
  { name: "Gujjar Khan City",  lat: 33.2533, lon: 73.3053 },
  { name: "Daultala",          lat: 33.1989, lon: 73.1411 },
  { name: "Mandra",            lat: 33.3167, lon: 73.1833 }
];

// 2) Colour by temperature (degC)
function getColor(t) {
  if (t < 10) return "#2b83ba";   // blue   - cold
  if (t < 15) return "#1a9641";   // green  - cool
  if (t < 20) return "#fdae61";   // orange - mild
  return "#d7191c";               // red    - warm
}

// 3) Open-Meteo API URL builder (one request per location)
function buildUrl(lat, lon) {
  return "https://api.open-meteo.com/v1/forecast" +
         "?latitude=" + lat +
         "&longitude=" + lon +
         "&current=temperature_2m,relative_humidity_2m,wind_speed_10m" +
         "&wind_speed_unit=kmh&timezone=auto";
}

// 4) Base layers
const osmLayer = new ol.layer.Tile({
  source: new ol.source.OSM(),
  visible: false
});

// Satellite imagery (Esri World Imagery)
const satelliteLayer = new ol.layer.Tile({
  source: new ol.source.XYZ({
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attributions: "Tiles &copy; Esri, Maxar, Earthstar Geographics",
    maxZoom: 19
  }),
  visible: true
});

// Place-name / boundary labels drawn on top of satellite imagery
const satLabelsLayer = new ol.layer.Tile({
  source: new ol.source.XYZ({
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
    maxZoom: 19
  }),
  visible: true
});

// 5) Vector layers: weather markers + search result
const vectorSource = new ol.source.Vector();
const weatherLayer = new ol.layer.Vector({ source: vectorSource, zIndex: 10 });

const searchSource = new ol.source.Vector();
const searchLayer = new ol.layer.Vector({
  source: searchSource,
  zIndex: 11,
  style: function (feature) {
    return new ol.style.Style({
      image: new ol.style.Circle({
        radius: 8,
        fill: new ol.style.Fill({ color: "#7b2cbf" }),
        stroke: new ol.style.Stroke({ color: "#fff", width: 3 })
      }),
      text: new ol.style.Text({
        text: feature.get("label"),
        offsetY: -20,
        font: "bold 12px Arial",
        fill: new ol.style.Fill({ color: "#fff" }),
        backgroundFill: new ol.style.Fill({ color: "rgba(123,44,191,0.9)" }),
        padding: [3, 5, 3, 5]
      })
    });
  }
});

const map = new ol.Map({
  target: "map",
  layers: [osmLayer, satelliteLayer, satLabelsLayer, weatherLayer, searchLayer],
  view: new ol.View({
    center: ol.proj.fromLonLat([73.22, 33.25]),
    zoom: 10
  })
});

// 6) Basemap switcher
document.querySelectorAll('input[name="bm"]').forEach(function (r) {
  r.addEventListener("change", function () {
    const sat = this.value === "satellite";
    satelliteLayer.setVisible(sat);
    satLabelsLayer.setVisible(sat);
    osmLayer.setVisible(!sat);
  });
});

// 7) Popup overlay
const container = document.getElementById("popup");
const content   = document.getElementById("popup-content");
const closer    = document.getElementById("popup-closer");
const overlay = new ol.Overlay({
  element: container,
  positioning: "bottom-center",
  offset: [0, -18],
  stopEvent: true,
  autoPan: { animation: { duration: 250 } }
});
map.addOverlay(overlay);
closer.onclick = function () { overlay.setPosition(undefined); return false; };

// 8) Fetch weather for each location and add a coloured, labelled marker
function markerStyle(name, color, labelText) {
  return new ol.style.Style({
    image: new ol.style.Circle({
      radius: 13,
      fill:   new ol.style.Fill({ color: color }),
      stroke: new ol.style.Stroke({ color: "#ffffff", width: 3 })
    }),
    // Label on a dark box so it is readable on satellite imagery
    text: new ol.style.Text({
      text: labelText,
      offsetY: -34,
      font: "bold 13px Arial",
      textAlign: "center",
      fill: new ol.style.Fill({ color: "#ffffff" }),
      backgroundFill: new ol.style.Fill({ color: "rgba(0,0,0,0.75)" }),
      backgroundStroke: new ol.style.Stroke({ color: "#ffffff", width: 1 }),
      padding: [4, 6, 4, 6]
    })
  });
}

async function loadWeather() {
  const status = document.getElementById("status");
  vectorSource.clear();
  status.textContent = "Loading weather...";
  let failed = 0;

  for (const loc of locations) {
    const feature = new ol.Feature({
      geometry: new ol.geom.Point(ol.proj.fromLonLat([loc.lon, loc.lat])),
      name: loc.name,
      isStation: true
    });
    try {
      const res = await fetch(buildUrl(loc.lat, loc.lon));
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      const cur  = data.current;
      feature.setProperties({
        temp: cur.temperature_2m,
        hum: cur.relative_humidity_2m,
        wind: cur.wind_speed_10m,
        time: cur.time
      });
      feature.setStyle(markerStyle(loc.name, getColor(cur.temperature_2m),
                                   loc.name + "\n" + cur.temperature_2m + " \u00B0C"));
    } catch (err) {
      console.error(loc.name, err);
      failed++;
      feature.setStyle(markerStyle(loc.name, "#888888", loc.name + "\n(no data)"));
    }
    vectorSource.addFeature(feature);
  }
  status.textContent = failed === 0 ? "Weather loaded. Click a marker."
                                    : "Weather failed for " + failed + " location(s) - check internet.";
}

// 9) Click on marker -> popup with temperature, humidity, wind speed
function findStation(pixel) {
  return map.forEachFeatureAtPixel(pixel, function (f) {
    return f.get("isStation") ? f : undefined;
  }, { hitTolerance: 12 });
}

map.on("click", function (evt) {
  const feature = findStation(evt.pixel);
  if (!feature) { overlay.setPosition(undefined); return; }

  if (feature.get("temp") === undefined) {
    content.innerHTML = "<h3>" + feature.get("name") + "</h3><p>Weather data not available (check internet).</p>";
  } else {
    content.innerHTML =
      "<h3>" + feature.get("name") + "</h3>" +
      "<table>" +
        "<tr><td>Temperature</td><td><b>" + feature.get("temp") + " &deg;C</b></td></tr>" +
        "<tr><td>Relative Humidity</td><td><b>" + feature.get("hum") + " %</b></td></tr>" +
        "<tr><td>Wind Speed</td><td><b>" + feature.get("wind") + " km/h</b></td></tr>" +
      "</table>" +
      "<small>Time: " + feature.get("time") + "</small>";
  }
  overlay.setPosition(feature.getGeometry().getCoordinates());
});

// Pointer cursor over markers
map.on("pointermove", function (evt) {
  if (evt.dragging) return;
  map.getTargetElement().style.cursor = findStation(evt.pixel) ? "pointer" : "";
});

// 10) Search bar
//     First looks in my 3 locations, otherwise uses Nominatim (OpenStreetMap geocoder).
const searchInput = document.getElementById("searchInput");
const searchMsg   = document.getElementById("searchmsg");

function showMsg(text) {
  searchMsg.textContent = text;
  searchMsg.style.display = text ? "block" : "none";
}

function flyTo(lon, lat, label, zoom) {
  searchSource.clear();
  const f = new ol.Feature({
    geometry: new ol.geom.Point(ol.proj.fromLonLat([lon, lat])),
    label: label
  });
  searchSource.addFeature(f);
  map.getView().animate({ center: ol.proj.fromLonLat([lon, lat]), zoom: zoom, duration: 800 });
}

async function doSearch() {
  const q = searchInput.value.trim();
  if (!q) { showMsg(""); return; }

  // a) match one of my three locations
  const local = locations.find(l => l.name.toLowerCase().includes(q.toLowerCase()));
  if (local) {
    searchSource.clear();
    map.getView().animate({ center: ol.proj.fromLonLat([local.lon, local.lat]), zoom: 13, duration: 800 });
    showMsg("Found: " + local.name);
    return;
  }

  // b) any other place via Nominatim
  showMsg("Searching...");
  try {
    const url = "https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=pk&q=" +
                encodeURIComponent(q);
    const res = await fetch(url);
    const data = await res.json();
    if (data.length === 0) { showMsg("No result found for: " + q); return; }
    const p = data[0];
    flyTo(parseFloat(p.lon), parseFloat(p.lat), q, 13);
    showMsg("Found: " + p.display_name);
  } catch (err) {
    console.error(err);
    showMsg("Search failed (check internet).");
  }
}

document.getElementById("searchBtn").addEventListener("click", doSearch);
searchInput.addEventListener("keydown", function (e) {
  if (e.key === "Enter") doSearch();
});

// 11) Reset button: close popup, clear search, back to start view + satellite basemap, reload weather
document.getElementById("resetBtn").addEventListener("click", function () {
  overlay.setPosition(undefined);
  searchSource.clear();
  searchInput.value = "";
  showMsg("");
  document.querySelector('input[name="bm"][value="satellite"]').checked = true;
  satelliteLayer.setVisible(true);
  satLabelsLayer.setVisible(true);
  osmLayer.setVisible(false);
  map.getView().animate({ center: ol.proj.fromLonLat([73.22, 33.25]), zoom: 10, duration: 600 });
  loadWeather();
});

loadWeather();
