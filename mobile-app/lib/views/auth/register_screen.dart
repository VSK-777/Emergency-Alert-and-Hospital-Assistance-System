import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/theme/app_icons.dart';
import '../../core/theme/app_theme.dart';
import '../../providers/auth_provider.dart';
import '../../providers/theme_provider.dart';
import '../../widgets/saas_ui.dart';

class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key});

  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _emailController = TextEditingController();
  final _phoneController = TextEditingController();
  final _passwordController = TextEditingController();
  final _allergiesController = TextEditingController();
  final _conditionsController = TextEditingController();
  final _organizationController = TextEditingController();

  String _selectedRole = 'CITIZEN';
  String _selectedBloodGroup = 'O+';
  bool _obscurePassword = true;

  static const _bloodGroups = [
    'O+',
    'O-',
    'A+',
    'A-',
    'B+',
    'B-',
    'AB+',
    'AB-',
  ];

  @override
  void dispose() {
    _nameController.dispose();
    _emailController.dispose();
    _phoneController.dispose();
    _passwordController.dispose();
    _allergiesController.dispose();
    _conditionsController.dispose();
    _organizationController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    FocusScope.of(context).unfocus();

    final ok = await ref
        .read(authNotifierProvider.notifier)
        .register(
          fullName: _nameController.text.trim(),
          email: _emailController.text.trim(),
          phoneNumber: _phoneController.text.trim(),
          password: _passwordController.text,
          role: _selectedRole,
          bloodGroup: _selectedRole == 'CITIZEN' ? _selectedBloodGroup : null,
          allergies: _selectedRole == 'CITIZEN'
              ? _allergiesController.text.trim()
              : null,
          medicalConditions: _selectedRole == 'CITIZEN'
              ? _conditionsController.text.trim()
              : null,
          organization: _selectedRole == 'RESPONDER'
              ? _organizationController.text.trim()
              : null,
          hospitalName: _selectedRole == 'HOSPITAL_STAFF'
              ? _organizationController.text.trim()
              : null,
        );

    if (ok && mounted) {
      context.go('/home');
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.appColors;
    final authState = ref.watch(authNotifierProvider);
    final isLoading = authState.status == AuthStatus.loading;
    final isDark = context.isDarkMode;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Create Emergency Profile'),
        actions: [
          IconButton(
            tooltip: isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode',
            icon: Icon(
              isDark ? Icons.wb_sunny_outlined : Icons.dark_mode_outlined,
              size: 20,
            ),
            onPressed: () =>
                ref.read(themeModeProvider.notifier).toggleLightDark(context),
          ),
        ],
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 460),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      const BrandLogoWidget(size: 42),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Emergency System Registration',
                              style: TextStyle(
                                fontSize: 17,
                                fontWeight: FontWeight.w800,
                                color: c.textPrimary,
                              ),
                            ),
                            Text(
                              'Synced directly to Neon PostgreSQL',
                              style: TextStyle(
                                fontSize: 12,
                                color: c.textSecondary,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),

                  SaaSCard(
                    padding: const EdgeInsets.all(18),
                    child: Form(
                      key: _formKey,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          if (authState.errorMessage != null) ...[
                            Container(
                              padding: const EdgeInsets.all(12),
                              margin: const EdgeInsets.only(bottom: 14),
                              decoration: BoxDecoration(
                                color: c.danger.withValues(alpha: 0.10),
                                borderRadius: BorderRadius.circular(10),
                                border: Border.all(
                                  color: c.danger.withValues(alpha: 0.35),
                                ),
                              ),
                              child: Text(
                                authState.errorMessage!,
                                style: TextStyle(fontSize: 12.5, color: c.danger),
                              ),
                            ),
                          ],

                          Text(
                            'Account Role',
                            style: TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w700,
                              color: c.textPrimary,
                            ),
                          ),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              _roleChip('CITIZEN', 'Citizen / Patient'),
                              _roleChip('RESPONDER', 'First Responder'),
                              _roleChip('HOSPITAL_STAFF', 'Hospital Staff'),
                            ],
                          ),
                          const SizedBox(height: 16),

                          TextFormField(
                            controller: _nameController,
                            textInputAction: TextInputAction.next,
                            decoration: const InputDecoration(
                              labelText: 'Full Name',
                              hintText: 'Enter full legal name',
                              prefixIcon: Icon(Icons.person_outline, size: 19),
                            ),
                            validator: (v) =>
                                (v == null || v.trim().length < 2)
                                ? 'Full name is required.'
                                : null,
                          ),
                          const SizedBox(height: 12),

                          TextFormField(
                            controller: _emailController,
                            keyboardType: TextInputType.emailAddress,
                            textInputAction: TextInputAction.next,
                            decoration: const InputDecoration(
                              labelText: 'Email Address',
                              hintText: 'name@example.com',
                              prefixIcon: Icon(Icons.mail_outline, size: 19),
                            ),
                            validator: (v) =>
                                (v == null || !v.contains('@'))
                                ? 'Valid email address required.'
                                : null,
                          ),
                          const SizedBox(height: 12),

                          TextFormField(
                            controller: _phoneController,
                            keyboardType: TextInputType.phone,
                            textInputAction: TextInputAction.next,
                            decoration: const InputDecoration(
                              labelText: 'Phone Number',
                              hintText: '+91 9876543210',
                              prefixIcon: Icon(Icons.phone_outlined, size: 19),
                            ),
                            validator: (v) =>
                                (v == null || v.trim().length < 8)
                                ? 'Valid phone number required.'
                                : null,
                          ),
                          const SizedBox(height: 12),

                          TextFormField(
                            controller: _passwordController,
                            obscureText: _obscurePassword,
                            decoration: InputDecoration(
                              labelText: 'Password',
                              hintText: 'Minimum 6 characters',
                              prefixIcon: const Icon(
                                Icons.lock_outline,
                                size: 19,
                              ),
                              suffixIcon: IconButton(
                                icon: Icon(
                                  _obscurePassword
                                      ? Icons.visibility_outlined
                                      : Icons.visibility_off_outlined,
                                  size: 19,
                                ),
                                onPressed: () => setState(
                                  () => _obscurePassword = !_obscurePassword,
                                ),
                              ),
                            ),
                            validator: (v) => (v == null || v.length < 6)
                                ? 'Minimum 6 characters required.'
                                : null,
                          ),
                          const SizedBox(height: 14),

                          if (_selectedRole == 'CITIZEN') ...[
                            DropdownButtonFormField<String>(
                              initialValue: _selectedBloodGroup,
                              decoration: const InputDecoration(
                                labelText: 'Blood Group (Medical ID)',
                                prefixIcon: Icon(Icons.bloodtype_outlined),
                              ),
                              items: _bloodGroups
                                  .map(
                                    (bg) => DropdownMenuItem(
                                      value: bg,
                                      child: Text(bg),
                                    ),
                                  )
                                  .toList(),
                              onChanged: (v) {
                                if (v != null) {
                                  setState(() => _selectedBloodGroup = v);
                                }
                              },
                            ),
                            const SizedBox(height: 12),
                            TextFormField(
                              controller: _allergiesController,
                              decoration: const InputDecoration(
                                labelText: 'Known Allergies (Optional)',
                                hintText: 'e.g., Penicillin, Sulfa drugs',
                                prefixIcon: Icon(Icons.warning_amber_rounded),
                              ),
                            ),
                            const SizedBox(height: 12),
                            TextFormField(
                              controller: _conditionsController,
                              decoration: const InputDecoration(
                                labelText: 'Medical Conditions (Optional)',
                                hintText: 'e.g., Asthma, Hypertension',
                                prefixIcon: Icon(
                                  Icons.medical_information_outlined,
                                ),
                              ),
                            ),
                          ] else ...[
                            TextFormField(
                              controller: _organizationController,
                              decoration: InputDecoration(
                                labelText: _selectedRole == 'RESPONDER'
                                    ? 'Volunteer Unit / Organization'
                                    : 'Hospital / Trauma Center Name',
                                hintText: _selectedRole == 'RESPONDER'
                                    ? 'e.g., VVIT NSS Unit / Red Cross'
                                    : 'e.g., Guntur Government General Hospital',
                                prefixIcon: const Icon(
                                  Icons.apartment_outlined,
                                ),
                              ),
                            ),
                          ],

                          const SizedBox(height: 20),
                          SizedBox(
                            height: 48,
                            child: FilledButton(
                              onPressed: isLoading ? null : _submit,
                              child: isLoading
                                  ? const SizedBox(
                                      width: 20,
                                      height: 20,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2.2,
                                        color: Colors.white,
                                      ),
                                    )
                                  : const Text(
                                      'Create Online Account',
                                      style: TextStyle(
                                        fontSize: 14,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                            ),
                          ),
                          const SizedBox(height: 14),
                          Wrap(
                            alignment: WrapAlignment.center,
                            crossAxisAlignment: WrapCrossAlignment.center,
                            children: [
                              Text(
                                'Already registered? ',
                                style: TextStyle(
                                  fontSize: 12.5,
                                  color: c.textSecondary,
                                ),
                              ),
                              GestureDetector(
                                onTap: () => context.pop(),
                                child: Text(
                                  'Sign In',
                                  style: TextStyle(
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w700,
                                    color: c.blue,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _roleChip(String value, String label) {
    final selected = _selectedRole == value;
    final c = context.appColors;
    return ChoiceChip(
      label: Text(label),
      selected: selected,
      onSelected: (_) => setState(() => _selectedRole = value),
      selectedColor: c.blue.withValues(alpha: 0.16),
      labelStyle: TextStyle(
        fontSize: 12,
        fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
        color: selected ? c.blue : c.textPrimary,
      ),
      side: BorderSide(color: selected ? c.blue : c.border),
    );
  }
}
