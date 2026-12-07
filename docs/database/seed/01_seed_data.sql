-- =============================================================================
-- Seed Data Reference: Emergency Alert and Hospital Assistance System
-- VVIT Region (Guntur / Nambur / Vijayawada, Andhra Pradesh)
-- Note: Citizens/Patients and Volunteer Responders self-register via the portal;
-- only privileged Admin & Hospital Staff accounts + hospitals are seeded.
-- =============================================================================

-- BCrypt cost 10 hash for 'Password@123':
--   $2a$10$KalzWtS6g3ojOXPSCUbY4ONfzYJVYd5H4x9cLV8CAJDJAREnk9Pae
INSERT INTO users (id, email, password_hash, full_name, phone_number, role, is_active)
VALUES
(1, 'admin@email.com', '$2a$10$KalzWtS6g3ojOXPSCUbY4ONfzYJVYd5H4x9cLV8CAJDJAREnk9Pae', 'System Administrator', '+919876543212', 'ADMIN', TRUE),
(2, 'hospitalstaff@email.com', '$2a$10$KalzWtS6g3ojOXPSCUbY4ONfzYJVYd5H4x9cLV8CAJDJAREnk9Pae', 'AIIMS Mangalagiri Hospital Staff', '+918645280000', 'HOSPITAL_STAFF', TRUE);

-- Seed Hospitals near VVIT Nambur / Guntur / Mangalagiri
INSERT INTO hospitals (id, name, address, latitude, longitude, phone_number, emergency_capacity, available_icus, available_ambulances, is_active)
VALUES
(1, 'AIIMS Mangalagiri', 'NH 16, Mangalagiri, Guntur District, AP 522503', 16.4357, 80.5644, '+918645280000', 50, 15, 6, TRUE),
(2, 'Manipal Hospital Vijayawada', 'Near Kanuru, Tadepalli, Guntur Dist, AP', 16.4862, 80.6124, '+918662499999', 35, 8, 4, TRUE),
(3, 'Government General Hospital (GGH) Guntur', 'Sambasiva Pet, Guntur, AP 522001', 16.3067, 80.4365, '+918632220000', 60, 20, 8, TRUE),
(4, 'NRI General Hospital & Medical College', 'Chinakakani, Mangalagiri, AP 522503', 16.4172, 80.5512, '+918645230101', 40, 10, 5, TRUE);

UPDATE users
SET hospital_id = 1
WHERE email = 'hospitalstaff@email.com';
