-- =============================================================================
-- Migration V11: Simple Admin/Hospital Staff Accounts & Remove Seeded Patients
-- Emergency Alert and Hospital Assistance System
-- BCrypt cost 10 hash for 'Password@123':
--   $2a$10$KalzWtS6g3ojOXPSCUbY4ONfzYJVYd5H4x9cLV8CAJDJAREnk9Pae
-- =============================================================================

-- 1. Remove sample seeded incident and previously seeded patient/legacy accounts
DELETE FROM emergency_incidents WHERE id = 'inc-seed-001';

DELETE FROM users
WHERE email IN (
    'patient.vsk@vvit.net',
    'lakshmi.narayana@vvit.net',
    'vajjhasaikrishna@gmail.com',
    'triage.test.citizen@vvit.net',
    'responder@vvit.net',
    'volunteer.priya@vvit.net',
    'admin@vvit.net',
    'hospital.admin@aiims.edu.in'
);

-- 2. Seed simple System Admin account (admin@email.com / Password@123)
INSERT INTO users (email, password_hash, full_name, phone_number, role, is_active)
SELECT 'admin@email.com',
       '$2a$10$KalzWtS6g3ojOXPSCUbY4ONfzYJVYd5H4x9cLV8CAJDJAREnk9Pae',
       'System Administrator',
       '+919876543212',
       'ADMIN',
       TRUE
WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'admin@email.com');

UPDATE users
SET password_hash = '$2a$10$KalzWtS6g3ojOXPSCUbY4ONfzYJVYd5H4x9cLV8CAJDJAREnk9Pae',
    role = 'ADMIN',
    is_active = TRUE
WHERE email = 'admin@email.com';

-- 3. Seed simple Hospital Staff account (hospitalstaff@email.com / Password@123)
INSERT INTO users (email, password_hash, full_name, phone_number, role, hospital_id, is_active)
SELECT 'hospitalstaff@email.com',
       '$2a$10$KalzWtS6g3ojOXPSCUbY4ONfzYJVYd5H4x9cLV8CAJDJAREnk9Pae',
       'AIIMS Mangalagiri Hospital Staff',
       '+918645280000',
       'HOSPITAL_STAFF',
       (SELECT id FROM hospitals WHERE name = 'AIIMS Mangalagiri' LIMIT 1),
       TRUE
WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'hospitalstaff@email.com');

UPDATE users
SET password_hash = '$2a$10$KalzWtS6g3ojOXPSCUbY4ONfzYJVYd5H4x9cLV8CAJDJAREnk9Pae',
    role = 'HOSPITAL_STAFF',
    hospital_id = COALESCE(hospital_id, (SELECT id FROM hospitals WHERE name = 'AIIMS Mangalagiri' LIMIT 1)),
    is_active = TRUE
WHERE email = 'hospitalstaff@email.com';
