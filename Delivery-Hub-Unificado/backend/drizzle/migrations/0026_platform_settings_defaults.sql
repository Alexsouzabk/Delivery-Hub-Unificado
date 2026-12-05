INSERT INTO "platform_settings" ("normal_courier_per_km", "rainy_courier_per_km")
SELECT '3.00', '6.00'
WHERE NOT EXISTS (SELECT 1 FROM "platform_settings");
