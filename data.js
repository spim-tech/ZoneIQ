/* ZoneIQ mock data. Every record is fictional; coordinates are approximate. */
const A = (id, city, area, lat, lng, radiusM, status, lastShot, types, pilotsNearby, demandCount, hosting) =>
  ({ id, city, area, lat, lng, radiusM, status, lastShot, types, pilotsNearby, demandCount, hosting });

const ZONEIQ = {
  cities: ["Hyderabad", "Coimbatore", "Chennai"],
  cityCenters: { "Hyderabad": [17.43, 78.40], "Coimbatore": [11.03, 77.02], "Chennai": [12.96, 80.20] },
  areas: [
    // Hyderabad (20): 8 available, 6 partial, 6 none
    A(1, "Hyderabad", "HITEC City", 17.4435, 78.3772, 1800, "available", "2026-10-02", ["Photos", "Video", "360"], 4, 3, "Platform"),
    A(2, "Hyderabad", "Madhapur", 17.4486, 78.3908, 1600, "available", "2026-09-24", ["Photos", "Video"], 5, 4, "Platform"),
    A(3, "Hyderabad", "Gachibowli", 17.4401, 78.3489, 2200, "available", "2026-09-18", ["Photos", "Video", "Ortho"], 5, 4, "Platform"),
    A(4, "Hyderabad", "Kondapur", 17.4600, 78.3640, 1700, "available", "2026-08-30", ["Photos", "360"], 3, 5, "Self"),
    A(5, "Hyderabad", "Manikonda", 17.4030, 78.3870, 1700, "partial", "2025-10-14", ["Photos"], 2, 4, "Platform"),
    A(6, "Hyderabad", "Narsingi", 17.3870, 78.3600, 2000, "partial", "2025-11-04", ["Photos"], 2, 5, "Self"),
    A(7, "Hyderabad", "Kokapet", 17.3935, 78.3340, 2200, "available", "2026-08-27", ["Photos", "Video", "Ortho"], 3, 9, "Platform"),
    A(8, "Hyderabad", "Financial District", 17.4130, 78.3380, 2000, "available", "2026-10-21", ["Photos", "Video", "360", "Ortho"], 6, 7, "Platform"),
    A(9, "Hyderabad", "Tellapur", 17.4600, 78.2800, 2500, "partial", "2025-07-15", ["Photos", "Video"], 1, 6, "Platform"),
    A(10, "Hyderabad", "Miyapur", 17.4967, 78.3590, 1800, "available", "2026-07-19", ["Photos", "Video"], 3, 3, "Platform"),
    A(11, "Hyderabad", "Bachupally", 17.5440, 78.3860, 2200, "partial", "2025-09-08", ["Photos"], 2, 4, "Self"),
    A(12, "Hyderabad", "Kompally", 17.5430, 78.4870, 2200, "available", "2026-09-02", ["Photos", "Video", "360"], 2, 5, "Platform"),
    A(13, "Hyderabad", "Medchal", 17.6290, 78.4810, 2600, "none", null, [], 1, 6, null),
    A(14, "Hyderabad", "Uppal", 17.4000, 78.5590, 2000, "partial", "2025-12-02", ["Photos", "Video"], 2, 3, "Platform"),
    A(15, "Hyderabad", "Ghatkesar", 17.4520, 78.6850, 2600, "none", null, [], 0, 4, null),
    A(16, "Hyderabad", "Adibatla", 17.2350, 78.5900, 2800, "none", null, [], 1, 12, null),
    A(17, "Hyderabad", "Shamshabad", 17.2403, 78.4294, 2800, "none", null, [], 2, 8, null),
    A(18, "Hyderabad", "Patancheru", 17.5320, 78.2640, 2400, "partial", "2025-08-21", ["Photos"], 1, 3, "Platform"),
    A(19, "Hyderabad", "Shadnagar", 17.0730, 78.2040, 3000, "none", null, [], 0, 5, null),
    A(20, "Hyderabad", "Puppalguda", 17.4010, 78.3720, 1200, "none", null, [], 2, 4, null),
    // Coimbatore (8): 3 available, 3 partial, 2 none
    A(21, "Coimbatore", "Saravanampatti", 11.0780, 76.9970, 1800, "available", "2026-10-05", ["Photos", "Video", "360"], 3, 4, "Platform"),
    A(22, "Coimbatore", "Peelamedu", 11.0240, 77.0210, 1500, "available", "2026-09-12", ["Photos", "Video"], 2, 3, "Platform"),
    A(23, "Coimbatore", "Singanallur", 10.9990, 77.0290, 1600, "partial", "2025-10-30", ["Photos"], 2, 2, "Self"),
    A(24, "Coimbatore", "Vadavalli", 11.0230, 76.9020, 1700, "partial", "2025-08-11", ["Photos", "Video"], 1, 3, "Platform"),
    A(25, "Coimbatore", "Race Course", 10.9970, 76.9670, 1300, "available", "2026-08-19", ["Photos", "Ortho"], 2, 2, "Platform"),
    A(26, "Coimbatore", "Kovilpalayam", 11.0980, 77.0620, 2200, "none", null, [], 0, 5, null),
    A(27, "Coimbatore", "Sulur", 11.0230, 77.1290, 2400, "partial", "2025-11-20", ["Photos"], 1, 4, "Platform"),
    A(28, "Coimbatore", "Thudiyalur", 11.0800, 76.9380, 2000, "none", null, [], 1, 3, null),
    // Chennai (10): 4 available, 3 partial, 3 none
    A(29, "Chennai", "Sholinganallur (OMR)", 12.9010, 80.2279, 2000, "available", "2026-10-14", ["Photos", "Video", "360"], 4, 6, "Platform"),
    A(30, "Chennai", "Perungudi", 12.9650, 80.2461, 1700, "available", "2026-09-27", ["Photos", "Video"], 3, 4, "Platform"),
    A(31, "Chennai", "Navalur", 12.8460, 80.2270, 1600, "available", "2026-08-08", ["Photos", "Ortho"], 2, 5, "Self"),
    A(32, "Chennai", "Siruseri", 12.8230, 80.2230, 1400, "partial", "2025-09-22", ["Photos"], 2, 4, "Platform"),
    A(33, "Chennai", "Guindy", 13.0067, 80.2206, 1500, "available", "2026-07-30", ["Photos", "Video", "Ortho"], 3, 2, "Platform"),
    A(34, "Chennai", "Porur", 13.0382, 80.1565, 1800, "partial", "2025-12-09", ["Photos", "Video"], 2, 3, "Platform"),
    A(35, "Chennai", "Tambaram", 12.9249, 80.1000, 2200, "none", null, [], 1, 6, null),
    A(36, "Chennai", "Adyar", 13.0012, 80.2565, 1500, "partial", "2025-07-02", ["Photos"], 2, 2, "Self"),
    A(37, "Chennai", "Pallavaram", 12.9675, 80.1491, 1800, "none", null, [], 1, 5, null),
    A(38, "Chennai", "ECR", 12.8650, 80.2480, 2500, "none", null, [], 0, 7, null)
  ],
  pilots: [
    { id: "P1", name: "Arjun Reddy (demo)", city: "Hyderabad", drone: "DJI Mavic 3 Pro", uin: "UIN-DEMO-0001", dgca: "RPC-DEMO-1182", status: "approved", areas: 6, hosting: "Platform" },
    { id: "P2", name: "Sneha Rao (demo)", city: "Hyderabad", drone: "DJI Air 3", uin: "UIN-DEMO-0002", dgca: "RPC-DEMO-1203", status: "approved", areas: 4, hosting: "Platform" },
    { id: "P3", name: "Imran Khan (demo)", city: "Hyderabad", drone: "DJI Mini 4 Pro", uin: "UIN-DEMO-0003", dgca: "RPC-DEMO-1260", status: "pending", areas: 0, hosting: "Self" },
    { id: "P4", name: "Karthik Raman (demo)", city: "Chennai", drone: "DJI Mavic 3 Enterprise", uin: "UIN-DEMO-0004", dgca: "RPC-DEMO-2001", status: "approved", areas: 5, hosting: "Platform" },
    { id: "P5", name: "Priya Nair (demo)", city: "Chennai", drone: "Autel EVO II Pro", uin: "UIN-DEMO-0005", dgca: "RPC-DEMO-2044", status: "approved", areas: 3, hosting: "Self" },
    { id: "P6", name: "Surya Prakash (demo)", city: "Chennai", drone: "DJI Air 3", uin: "UIN-DEMO-0006", dgca: "RPC-DEMO-2090", status: "pending", areas: 0, hosting: "Platform" },
    { id: "P7", name: "Anbu Selvan (demo)", city: "Coimbatore", drone: "DJI Mavic 3 Pro", uin: "UIN-DEMO-0007", dgca: "RPC-DEMO-3022", status: "approved", areas: 3, hosting: "Platform" },
    { id: "P8", name: "Lakshmi Devi (demo)", city: "Coimbatore", drone: "DJI Mini 4 Pro", uin: "UIN-DEMO-0008", dgca: "RPC-DEMO-3071", status: "pending", areas: 0, hosting: "Platform" },
    { id: "P9", name: "Farhan Ali (demo)", city: "Hyderabad", drone: "DJI Mavic 3 Classic", uin: "UIN-DEMO-0009", dgca: "RPC-DEMO-1301", status: "pending", areas: 0, hosting: "Platform" },
    { id: "P10", name: "Meera Joshi (demo)", city: "Hyderabad", drone: "DJI Air 3", uin: "UIN-DEMO-0010", dgca: "RPC-DEMO-1344", status: "approved", areas: 3, hosting: "Self" }
  ],
  requests: [
    { id: "R-1001", builder: "Skyline Estates (demo)", city: "Hyderabad", area: "Adibatla", deliverables: "Photos + Video", deadline: "2026-11-30", budget: 28000, status: "New" },
    { id: "R-1002", builder: "Skyline Estates (demo)", city: "Hyderabad", area: "Kokapet", deliverables: "360 Panorama", deadline: "2026-11-25", budget: 12000, status: "Assigned" },
    { id: "R-1003", builder: "Lotus Homes (demo)", city: "Chennai", area: "Tambaram", deliverables: "Photos + Ortho", deadline: "2026-12-05", budget: 35000, status: "New" },
    { id: "R-1004", builder: "Lotus Homes (demo)", city: "Chennai", area: "ECR", deliverables: "Video", deadline: "2026-12-10", budget: 22000, status: "Shot" },
    { id: "R-1005", builder: "Meridian Realty (demo)", city: "Hyderabad", area: "Shamshabad", deliverables: "Photos", deadline: "2026-11-22", budget: 9000, status: "QA" },
    { id: "R-1006", builder: "Meridian Realty (demo)", city: "Coimbatore", area: "Kovilpalayam", deliverables: "Photos + Video", deadline: "2026-12-15", budget: 30000, status: "New" },
    { id: "R-1007", builder: "Skyline Estates (demo)", city: "Hyderabad", area: "Tellapur", deliverables: "Video", deadline: "2026-11-18", budget: 15000, status: "Delivered" },
    { id: "R-1008", builder: "Harbor Developers (demo)", city: "Coimbatore", area: "Thudiyalur", deliverables: "Photos + 360", deadline: "2026-12-01", budget: 18000, status: "Assigned" },
    { id: "R-1009", builder: "Harbor Developers (demo)", city: "Chennai", area: "Pallavaram", deliverables: "Ortho", deadline: "2026-12-20", budget: 26000, status: "New" },
    { id: "R-1010", builder: "Lotus Homes (demo)", city: "Hyderabad", area: "Medchal", deliverables: "Photos", deadline: "2026-11-28", budget: 8000, status: "New" },
    { id: "R-1011", builder: "Meridian Realty (demo)", city: "Hyderabad", area: "Kompally", deliverables: "Photos + Video", deadline: "2026-11-16", budget: 20000, status: "Delivered" },
    { id: "R-1012", builder: "Skyline Estates (demo)", city: "Hyderabad", area: "Shadnagar", deliverables: "Photos", deadline: "2026-12-08", budget: 10000, status: "Shot" }
  ],
  statusLabel: { available: "Available", partial: "Partial / older", none: "No coverage" }
};
