/* Free map tile links (no API key needed). Swap a URL here and every map on the landing page follows.
   Tip: for production/commercial use check each provider's terms, or use a keyed provider such as MapTiler (free key). */
/* 1) Paste your Geoapify API key between the quotes (myprojects.geoapify.com -> API keys -> copy icon).
      While it is empty the landing-page maps use the keyless CARTO tiles below. */
const ZQ_GEOAPIFY_KEY = "86b111ce10d54cedb6a8e5d84f91fa5c";
const ZQ_GEOAPIFY_STYLE = "dark-matter"; // other Geoapify styles, e.g. "osm-bright", "positron" (check their docs)

const ZQ_MAPS = {
  dark: {
    url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    attr: "© <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a> contributors © <a href='https://carto.com/attributions'>CARTO</a>",
    maxZoom: 19
  },
  sat: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attr: "Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community",
    maxZoom: 19
  },
  osm: {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attr: "© <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a> contributors",
    maxZoom: 19
  }
  // Keyed example (free plan): url: "https://api.maptiler.com/maps/dataviz-dark/{z}/{x}/{y}.png?key=YOUR_KEY"
};

if (ZQ_GEOAPIFY_KEY) {
  ZQ_MAPS.dark = {
    url: "https://maps.geoapify.com/v1/tile/" + ZQ_GEOAPIFY_STYLE + "/{z}/{x}/{y}.png?apiKey=" + ZQ_GEOAPIFY_KEY,
    attr: "Powered by <a href='https://www.geoapify.com/'>Geoapify</a> © <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a> contributors",
    maxZoom: 19
  };
}

/* Calm light street style for the coverage map. */
ZQ_MAPS.light = ZQ_GEOAPIFY_KEY ? {
  url: "https://maps.geoapify.com/v1/tile/positron/{z}/{x}/{y}.png?apiKey=" + ZQ_GEOAPIFY_KEY,
  attr: "Powered by <a href='https://www.geoapify.com/'>Geoapify</a> © <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a> contributors",
  maxZoom: 19
} : ZQ_MAPS.osm;
