-- Made-up road and site for the PREVIEW database only. Safe to run more than once.
INSERT OR IGNORE INTO places (id,name,kind,city,geometry) VALUES (1,'Sample road (test)','road','Hyderabad','[[17.400,78.330],[17.404,78.342],[17.401,78.356],[17.406,78.368]]');
INSERT OR IGNORE INTO places (id,name,kind,city,geometry) VALUES (2,'Sample site (test)','site','Hyderabad','[[17.392,78.338],[17.392,78.350],[17.384,78.350],[17.384,78.338]]');
INSERT OR IGNORE INTO captures (id,place_id,date,status,path,footprint,note) VALUES (1,1,'2026-03-10','approved','[[17.400,78.330],[17.404,78.342]]',NULL,'test');
INSERT OR IGNORE INTO captures (id,place_id,date,status,path,footprint,note) VALUES (2,1,'2026-11-20','approved','[[17.401,78.356],[17.406,78.368]]',NULL,'test');
INSERT OR IGNORE INTO captures (id,place_id,date,status,path,footprint,note) VALUES (3,2,'2026-10-05','approved','[]','[[17.392,78.338],[17.392,78.345],[17.384,78.345],[17.384,78.338]]','test');
