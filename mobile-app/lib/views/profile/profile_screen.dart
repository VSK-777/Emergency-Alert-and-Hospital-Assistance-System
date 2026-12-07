import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/theme/app_icons.dart';
import '../../core/theme/app_theme.dart';
import '../../models/user_model.dart';
import '../../providers/auth_provider.dart';
import '../../providers/theme_provider.dart';
import '../../services/file_service.dart';
import '../../widgets/saas_ui.dart';

class ProfileScreen extends ConsumerStatefulWidget {
  const ProfileScreen({super.key});

  @override
  ConsumerState<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends ConsumerState<ProfileScreen> {
  bool _minimalDataSharing = true;
  List<MedicalDocumentItem> _documents = [];
  bool _isLoadingDocs = false;
  bool _isUploadingDoc = false;

  @override
  void initState() {
    super.initState();
    _loadDocuments();
  }

  Future<void> _loadDocuments() async {
    if (!mounted) return;
    setState(() => _isLoadingDocs = true);
    try {
      final fileService = FileService(ref.read(apiClientProvider));
      final docs = await fileService.getMyDocuments();
      if (mounted) {
        setState(() {
          _documents = docs;
          _isLoadingDocs = false;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() => _isLoadingDocs = false);
      }
    }
  }

  Future<void> _pickAndUploadDoc() async {
    setState(() => _isUploadingDoc = true);
    final fileService = FileService(ref.read(apiClientProvider));
    final doc = await fileService.pickAndUploadDocument();
    if (mounted) {
      setState(() => _isUploadingDoc = false);
      if (doc != null) {
        setState(() => _documents.insert(0, doc));
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Document uploaded to cloud vault successfully.'),
          ),
        );
      }
    }
  }

  Future<void> _deleteDoc(int id) async {
    final fileService = FileService(ref.read(apiClientProvider));
    final ok = await fileService.deleteDocument(id);
    if (ok && mounted) {
      setState(() => _documents.removeWhere((d) => d.id == id));
    }
  }

  void _showEditProfileDialog(BuildContext context, UserModel user) {
    final bloodGroupController = TextEditingController(
      text: user.bloodGroup ?? '',
    );
    final allergiesController = TextEditingController(
      text: user.allergies ?? '',
    );
    final conditionsController = TextEditingController(
      text: user.medicalConditions ?? '',
    );
    final contactNameController = TextEditingController(
      text: user.emergencyContactName ?? '',
    );
    final contactPhoneController = TextEditingController(
      text: user.emergencyContactPhone ?? '',
    );

    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Update Medical Profile'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: bloodGroupController,
                decoration: const InputDecoration(labelText: 'Blood Group'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: allergiesController,
                decoration: const InputDecoration(labelText: 'Allergies'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: conditionsController,
                decoration: const InputDecoration(
                  labelText: 'Pre-existing Conditions',
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: contactNameController,
                decoration: const InputDecoration(
                  labelText: 'Primary Emergency Contact',
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: contactPhoneController,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(
                  labelText: 'Contact Phone Number',
                ),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () async {
              final ok = await ref
                  .read(authNotifierProvider.notifier)
                  .updateProfile(
                    bloodGroup: bloodGroupController.text.trim(),
                    allergies: allergiesController.text.trim(),
                    medicalConditions: conditionsController.text.trim(),
                    emergencyContactName: contactNameController.text.trim(),
                    emergencyContactPhone: contactPhoneController.text.trim(),
                  );
              if (!context.mounted) return;
              Navigator.pop(ctx);
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(
                  content: Text(
                    ok
                        ? 'Medical profile synced to Neon PostgreSQL.'
                        : 'Failed to update profile on server.',
                  ),
                ),
              );
            },
            child: const Text('Save'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    final user = ref.watch(authNotifierProvider).user;
    final isDark = context.isDarkMode;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Account & Profile'),
        actions: [
          IconButton(
            tooltip: 'Edit Medical Profile',
            icon: const Icon(Icons.edit_outlined),
            onPressed: user != null
                ? () => _showEditProfileDialog(context, user)
                : null,
          ),
          IconButton(
            tooltip: 'Sign Out',
            icon: Icon(Icons.logout_rounded, color: c.danger),
            onPressed: () async {
              await ref.read(authNotifierProvider.notifier).logout();
              if (context.mounted) context.go('/login');
            },
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          await ref.read(authNotifierProvider.notifier).checkInitialAuth();
          await _loadDocuments();
        },
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 28),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Account Header Card
              SaaSCard(
                padding: const EdgeInsets.all(16),
                child: Row(
                  children: [
                    CircleAvatar(
                      radius: 26,
                      backgroundColor: c.blue.withValues(alpha: 0.14),
                      child: Text(
                        (user?.fullName.isNotEmpty == true
                                ? user!.fullName[0]
                                : 'U')
                            .toUpperCase(),
                        style: TextStyle(
                          fontSize: 22,
                          fontWeight: FontWeight.w800,
                          color: c.blue,
                        ),
                      ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            user?.fullName ?? 'Authenticated User',
                            style: TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w800,
                              color: c.textPrimary,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            user?.email ?? '',
                            style: TextStyle(
                              fontSize: 12,
                              color: c.textSecondary,
                            ),
                          ),
                          const SizedBox(height: 6),
                          Wrap(
                            spacing: 6,
                            runSpacing: 4,
                            children: [
                              StatusBadge(
                                label: (user?.role ?? 'CITIZEN').replaceAll(
                                  '_',
                                  ' ',
                                ),
                                tone: StatusBadgeTone.info,
                                compact: true,
                              ),
                              StatusBadge(
                                label: user?.verificationStatus ?? 'VERIFIED',
                                tone: StatusBadgeTone.success,
                                icon: AppIcons.verified,
                                compact: true,
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Appearance / Theme Mode Switch
              SaaSCard(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                child: SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  secondary: Icon(
                    isDark ? Icons.dark_mode_outlined : Icons.wb_sunny_outlined,
                    color: isDark ? c.cyan : c.warning,
                  ),
                  title: Text(
                    'Dark Mode Appearance',
                    style: TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w700,
                      color: c.textPrimary,
                    ),
                  ),
                  subtitle: Text(
                    isDark
                        ? 'Night-optimized SaaS Slate theme (#080F1F)'
                        : 'Clean clinical Light theme (#F7F9FC)',
                    style: TextStyle(fontSize: 11.5, color: c.textSecondary),
                  ),
                  value: isDark,
                  activeThumbColor: c.blue,
                  onChanged: (_) => ref
                      .read(themeModeProvider.notifier)
                      .toggleLightDark(context),
                ),
              ),
              const SizedBox(height: 16),

              // Medical Summary Card
              MedicalIdCard(
                user: user,
                onEdit: user != null
                    ? () => _showEditProfileDialog(context, user)
                    : null,
              ),
              const SizedBox(height: 16),

              // Prototype Simulation Lab Shortcut (All Roles)
              SaaSCard(
                onTap: () => context.push('/simulation'),
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                child: Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: c.cyan.withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Icon(Icons.science_outlined, color: c.cyan, size: 20),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'CSP Prototype Simulation Lab',
                            style: TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w700,
                              color: c.textPrimary,
                            ),
                          ),
                          Text(
                            'Test 3.20g impact FSM, 20B/19B BLE packets & triage flow',
                            style: TextStyle(
                              fontSize: 11.5,
                              color: c.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                    Icon(Icons.chevron_right_rounded, color: c.textSecondary),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Privacy Consent Toggle
              SaaSCard(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                child: SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(
                    'Minimal Necessary Data Sharing',
                    style: TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w700,
                      color: c.textPrimary,
                    ),
                  ),
                  subtitle: Text(
                    'Transmit blood group and critical allergies to attending ER staff during active SOS.',
                    style: TextStyle(fontSize: 11.5, color: c.textSecondary),
                  ),
                  value: _minimalDataSharing,
                  activeThumbColor: c.blue,
                  onChanged: (val) => setState(() => _minimalDataSharing = val),
                ),
              ),
              const SizedBox(height: 16),

              // Cloud Medical Documents
              SaaSCard(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Cloud Medical Documents',
                                style: TextStyle(
                                  fontSize: 14.5,
                                  fontWeight: FontWeight.w700,
                                  color: c.textPrimary,
                                ),
                              ),
                              Text(
                                'Reports, prescriptions & insurance cards',
                                style: TextStyle(
                                  fontSize: 11.5,
                                  color: c.textSecondary,
                                ),
                              ),
                            ],
                          ),
                        ),
                        FilledButton.icon(
                          style: FilledButton.styleFrom(
                            minimumSize: const Size(0, 36),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 6,
                            ),
                          ),
                          icon: _isUploadingDoc
                              ? const SizedBox(
                                  width: 14,
                                  height: 14,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: Colors.white,
                                  ),
                                )
                              : const Icon(Icons.upload_file, size: 16),
                          label: Text(
                            _isUploadingDoc ? 'Uploading' : 'Upload',
                            style: const TextStyle(fontSize: 12),
                          ),
                          onPressed: _isUploadingDoc ? null : _pickAndUploadDoc,
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    if (_isLoadingDocs)
                      const Padding(
                        padding: EdgeInsets.all(10),
                        child: Center(child: CircularProgressIndicator()),
                      )
                    else if (_documents.isEmpty)
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: c.surfaceSecondary,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Text(
                          'No documents uploaded yet. Tap Upload to attach a PDF or image.',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontSize: 12,
                            color: c.textSecondary,
                          ),
                        ),
                      )
                    else
                      ..._documents.map(
                        (doc) => Container(
                          margin: const EdgeInsets.only(bottom: 8),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 8,
                          ),
                          decoration: BoxDecoration(
                            color: c.surfaceSecondary,
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: c.border),
                          ),
                          child: Row(
                            children: [
                              Icon(Icons.description_outlined, color: c.blue),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      doc.originalFileName,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontSize: 12.5,
                                        fontWeight: FontWeight.w700,
                                        color: c.textPrimary,
                                      ),
                                    ),
                                    Text(
                                      '${(doc.fileSizeBytes / 1024).toStringAsFixed(1)} KB · ${doc.fileCategory}',
                                      style: TextStyle(
                                        fontSize: 10.5,
                                        color: c.textSecondary,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              IconButton(
                                icon: Icon(
                                  Icons.delete_outline,
                                  size: 19,
                                  color: c.danger,
                                ),
                                onPressed: () => _deleteDoc(doc.id),
                              ),
                            ],
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              SizedBox(
                height: 46,
                child: OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(
                    foregroundColor: c.danger,
                    side: BorderSide(color: c.danger.withValues(alpha: 0.45)),
                  ),
                  icon: const Icon(Icons.logout_rounded),
                  label: const Text('Sign Out of Emergency Grid'),
                  onPressed: () async {
                    await ref.read(authNotifierProvider.notifier).logout();
                    if (context.mounted) context.go('/login');
                  },
                ),
              ),
              const SizedBox(height: 14),

              SaaSCard(
                padding: const EdgeInsets.all(12),
                backgroundColor: c.surfaceSecondary,
                child: Column(
                  children: [
                    Text(
                      'Emergency Alert and Hospital Assistance System',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: c.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      'Online Cloud Grid · Spring Boot + Neon PostgreSQL',
                      textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 11, color: c.textSecondary),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
