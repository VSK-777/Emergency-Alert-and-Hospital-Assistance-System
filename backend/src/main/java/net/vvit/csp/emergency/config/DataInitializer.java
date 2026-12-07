package net.vvit.csp.emergency.config;

import net.vvit.csp.emergency.model.*;
import net.vvit.csp.emergency.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.Arrays;

@Component
@Profile({"dev", "mysql"})
public class DataInitializer implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataInitializer.class);

    private final UserRepository userRepo;
    private final HospitalRepository hospitalRepo;
    private final AmbulanceRepository ambulanceRepo;
    private final AuditLogRepository auditLogRepo;
    private final PasswordEncoder passwordEncoder;
    private final Environment environment;

    public DataInitializer(UserRepository userRepo,
                           HospitalRepository hospitalRepo,
                           AmbulanceRepository ambulanceRepo,
                           AuditLogRepository auditLogRepo,
                           PasswordEncoder passwordEncoder,
                           Environment environment) {
        this.userRepo = userRepo;
        this.hospitalRepo = hospitalRepo;
        this.ambulanceRepo = ambulanceRepo;
        this.auditLogRepo = auditLogRepo;
        this.passwordEncoder = passwordEncoder;
        this.environment = environment;
    }

    @Override
    public void run(String... args) {
        boolean isDevProfile = Arrays.asList(environment.getActiveProfiles()).contains("dev");

        if (userRepo.count() > 0) {
            log.info("Database already contains data, checking supplemental seed records...");
            seedSupplementalRecordsIfMissing(isDevProfile);
            return;
        }

        log.info("Seeding initial development accounts (Admin & Hospital Staff) and regional hospital data...");

        String encodedPassword = passwordEncoder.encode("Password@123");

        // 1. Seed Non-Self-Registrable Privileged Accounts Only (Patients & Responders self-register cleanly)
        User hospitalStaff = new User("hospitalstaff@email.com", encodedPassword, "AIIMS Mangalagiri Hospital Staff", "+918645280000", UserRole.HOSPITAL_STAFF);
        hospitalStaff = userRepo.save(hospitalStaff);

        User systemAdmin = new User("admin@email.com", encodedPassword, "System Administrator", "+919876543212", UserRole.ADMIN);
        userRepo.save(systemAdmin);

        // 2. Seed Verified Partner Hospitals around VVIT Nambur / Guntur / Mangalagiri
        Hospital h1 = new Hospital();
        h1.setName("AIIMS Mangalagiri");
        h1.setAddress("All India Institute Of Medical Sciences (AIIMS) Road, Mangalagiri, Guntur District, AP 522503");
        h1.setLatitude(16.446245);
        h1.setLongitude(80.580132);
        h1.setPhoneNumber("+918645280000");
        h1.setEmergencyCapacity(50);
        h1.setAvailableIcus(15);
        h1.setAvailableAmbulances(6);
        h1 = hospitalRepo.save(h1);

        hospitalStaff.setHospitalId(h1.getId());
        userRepo.save(hospitalStaff);

        Hospital h2 = new Hospital();
        h2.setName("Manipal Hospital Vijayawada");
        h2.setAddress("Service Road, Near Varadhi, Tadepalle, Guntur District, AP 522501");
        h2.setLatitude(16.484436);
        h2.setLongitude(80.616980);
        h2.setPhoneNumber("+918662499999");
        h2.setEmergencyCapacity(35);
        h2.setAvailableIcus(8);
        h2.setAvailableAmbulances(4);
        h2 = hospitalRepo.save(h2);

        Hospital h3 = new Hospital();
        h3.setName("Government General Hospital (GGH) Guntur");
        h3.setAddress("Station Road, Sambasiva Pet / Arundelpet, Guntur, AP 522001");
        h3.setLatitude(16.299558);
        h3.setLongitude(80.443772);
        h3.setPhoneNumber("+918632220000");
        h3.setEmergencyCapacity(60);
        h3.setAvailableIcus(20);
        h3.setAvailableAmbulances(8);
        h3 = hospitalRepo.save(h3);

        Hospital h4 = new Hospital();
        h4.setName("NRI General Hospital & Medical College");
        h4.setAddress("Mangalagiri Main Road, Chinakakani, AP 522503");
        h4.setLatitude(16.415035);
        h4.setLongitude(80.557396);
        h4.setPhoneNumber("+918645230101");
        h4.setEmergencyCapacity(40);
        h4.setAvailableIcus(10);
        h4.setAvailableAmbulances(5);
        h4 = hospitalRepo.save(h4);

        // 3. Seed Ambulances
        ambulanceRepo.save(new Ambulance("AP 16 TE 1081", h1, "ALS", "S. K. Naidu", "+919440123456", "AVAILABLE", 16.446245, 80.580132, "Ventilator, Defibrillator, ECG Monitor, Oxygen"));
        ambulanceRepo.save(new Ambulance("AP 16 TE 1082", h1, "BLS", "K. Rama Rao", "+919440123457", "AVAILABLE", 16.446245, 80.580132, "First Aid Kit, Oxygen, Stretcher"));
        ambulanceRepo.save(new Ambulance("AP 16 TE 1083", h2, "ALS", "P. Venkatesh", "+919440123458", "AVAILABLE", 16.484436, 80.616980, "Advanced Life Support Unit, Defibrillator, Syringe Pump"));
        ambulanceRepo.save(new Ambulance("AP 16 TE 1084", h3, "ALS", "M. Suresh", "+919440123459", "AVAILABLE", 16.299558, 80.443772, "Ventilator, Suction Unit, Stretcher"));

        // 4. Seed Audit Log
        auditLogRepo.save(new AuditLog("SYSTEM_BOOT", "admin@email.com", "ADMIN", null, "Emergency Alert and Hospital Assistance System initialized successfully"));

        log.info("Development seeding completed successfully (Admin: admin@email.com, Hospital Staff: hospitalstaff@email.com).");
    }

    private void seedSupplementalRecordsIfMissing(boolean enforceDevCredentials) {
        if (enforceDevCredentials) {
            // Guarantee Admin and Hospital Staff demonstration accounts exist with Password@123
            ensureUserWithPassword("admin@email.com", "System Administrator", "+919876543212", UserRole.ADMIN);
            ensureUserWithPassword("hospitalstaff@email.com", "AIIMS Mangalagiri Hospital Staff", "+918645280000", UserRole.HOSPITAL_STAFF);
        } else {
            ensureUserIfMissing("admin@email.com", "System Administrator", "+919876543212", UserRole.ADMIN);
            ensureUserIfMissing("hospitalstaff@email.com", "AIIMS Mangalagiri Hospital Staff", "+918645280000", UserRole.HOSPITAL_STAFF);
        }

        if (hospitalRepo.count() == 0) {
            Hospital h1 = new Hospital();
            h1.setName("AIIMS Mangalagiri");
            h1.setAddress("All India Institute Of Medical Sciences (AIIMS) Road, Mangalagiri, Guntur District, AP 522503");
            h1.setLatitude(16.446245);
            h1.setLongitude(80.580132);
            h1.setPhoneNumber("+918645280000");
            h1.setEmergencyCapacity(50);
            h1.setAvailableIcus(15);
            h1.setAvailableAmbulances(6);
            h1 = hospitalRepo.save(h1);

            final Long primaryHospitalId = h1.getId();
            userRepo.findByEmail("hospitalstaff@email.com").ifPresent(u -> {
                if (u.getHospitalId() == null) {
                    u.setHospitalId(primaryHospitalId);
                    userRepo.save(u);
                }
            });
        } else {
            hospitalRepo.findAll().stream()
                    .filter(h -> "AIIMS Mangalagiri".equalsIgnoreCase(h.getName()))
                    .findFirst()
                    .ifPresent(h1 -> userRepo.findByEmail("hospitalstaff@email.com").ifPresent(u -> {
                        if (u.getHospitalId() == null) {
                            u.setHospitalId(h1.getId());
                            userRepo.save(u);
                        }
                    }));
        }

        if (ambulanceRepo.count() == 0 && hospitalRepo.count() > 0) {
            Hospital h1 = hospitalRepo.findAll().get(0);
            ambulanceRepo.save(new Ambulance("AP 16 TE 1081", h1, "ALS", "S. K. Naidu", "+919440123456", "AVAILABLE", h1.getLatitude(), h1.getLongitude(), "Ventilator, Defibrillator, ECG Monitor, Oxygen"));
            ambulanceRepo.save(new Ambulance("AP 16 TE 1082", h1, "BLS", "K. Rama Rao", "+919440123457", "AVAILABLE", h1.getLatitude(), h1.getLongitude(), "First Aid Kit, Oxygen, Stretcher"));
        }
        if (auditLogRepo.count() == 0) {
            auditLogRepo.save(new AuditLog("SYSTEM_BOOT", "admin@email.com", "ADMIN", null, "Emergency Alert and Hospital Assistance System active"));
        }
    }

    private void ensureUserIfMissing(String email, String name, String phone, UserRole role) {
        if (userRepo.findByEmail(email).isEmpty()) {
            User newUser = new User(email, passwordEncoder.encode("Password@123"), name, phone, role);
            userRepo.save(newUser);
            log.info("Seeded user account: {}", email);
        }
    }

    private void ensureUserWithPassword(String email, String name, String phone, UserRole role) {
        String encoded = passwordEncoder.encode("Password@123");
        userRepo.findByEmail(email).ifPresentOrElse(user -> {
            boolean changed = false;
            if (!passwordEncoder.matches("Password@123", user.getPasswordHash())) {
                user.setPasswordHash(encoded);
                changed = true;
            }
            if (user.getRole() != role) {
                user.setRole(role);
                changed = true;
            }
            if (!name.equalsIgnoreCase(user.getFullName())) {
                user.setFullName(name);
                changed = true;
            }
            if (!phone.equals(user.getPhoneNumber()) && !phone.replace("+91", "").equals(user.getPhoneNumber())) {
                user.setPhoneNumber(phone);
                changed = true;
            }
            if (changed) {
                userRepo.save(user);
                log.info("Synchronized credentials and role for user: {}", email);
            }
        }, () -> {
            User newUser = new User(email, encoded, name, phone, role);
            userRepo.save(newUser);
            log.info("Seeded user account: {}", email);
        });
    }
}
