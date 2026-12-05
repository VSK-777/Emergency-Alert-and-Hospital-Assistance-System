import 'package:flutter/material.dart';

/// Theme extension carrying exact React Web SaaS design tokens across
/// Light (#F7F9FC canvas / #FFFFFF surface) and Dark (#080F1F / #111B2D) modes.
class AppColorsExtension extends ThemeExtension<AppColorsExtension> {
  final Color navy;
  final Color blue;
  final Color blueHover;
  final Color cyan;
  final Color success;
  final Color danger;
  final Color dangerHover;
  final Color warning;
  final Color purple;

  final Color canvas;
  final Color surface;
  final Color surfaceSecondary;
  final Color textPrimary;
  final Color textSecondary;
  final Color border;
  final Color borderStrong;

  const AppColorsExtension({
    required this.navy,
    required this.blue,
    required this.blueHover,
    required this.cyan,
    required this.success,
    required this.danger,
    required this.dangerHover,
    required this.warning,
    required this.purple,
    required this.canvas,
    required this.surface,
    required this.surfaceSecondary,
    required this.textPrimary,
    required this.textSecondary,
    required this.border,
    required this.borderStrong,
  });

  static const light = AppColorsExtension(
    navy: Color(0xFF102A43),
    blue: Color(0xFF2563EB),
    blueHover: Color(0xFF1D4ED8),
    cyan: Color(0xFF16B8C8),
    success: Color(0xFF10B981),
    danger: Color(0xFFDC2626),
    dangerHover: Color(0xFFB91C1C),
    warning: Color(0xFFF59E0B),
    purple: Color(0xFF7C3AED),
    canvas: Color(0xFFF7F9FC),
    surface: Color(0xFFFFFFFF),
    surfaceSecondary: Color(0xFFF1F5F9),
    textPrimary: Color(0xFF172033),
    textSecondary: Color(0xFF64748B),
    border: Color(0xFFE2E8F0),
    borderStrong: Color(0xFFCBD5E1),
  );

  static const dark = AppColorsExtension(
    navy: Color(0xFF102A43),
    blue: Color(0xFF2563EB),
    blueHover: Color(0xFF3B82F6),
    cyan: Color(0xFF16B8C8),
    success: Color(0xFF10B981),
    danger: Color(0xFFDC2626),
    dangerHover: Color(0xFFEF4444),
    warning: Color(0xFFF59E0B),
    purple: Color(0xFF8B5CF6),
    canvas: Color(0xFF080F1F),
    surface: Color(0xFF111B2D),
    surfaceSecondary: Color(0xFF17243A),
    textPrimary: Color(0xFFF8FAFC),
    textSecondary: Color(0xFF94A3B8),
    border: Color(0xFF26364D),
    borderStrong: Color(0xFF334766),
  );

  @override
  AppColorsExtension copyWith({
    Color? navy,
    Color? blue,
    Color? blueHover,
    Color? cyan,
    Color? success,
    Color? danger,
    Color? dangerHover,
    Color? warning,
    Color? purple,
    Color? canvas,
    Color? surface,
    Color? surfaceSecondary,
    Color? textPrimary,
    Color? textSecondary,
    Color? border,
    Color? borderStrong,
  }) {
    return AppColorsExtension(
      navy: navy ?? this.navy,
      blue: blue ?? this.blue,
      blueHover: blueHover ?? this.blueHover,
      cyan: cyan ?? this.cyan,
      success: success ?? this.success,
      danger: danger ?? this.danger,
      dangerHover: dangerHover ?? this.dangerHover,
      warning: warning ?? this.warning,
      purple: purple ?? this.purple,
      canvas: canvas ?? this.canvas,
      surface: surface ?? this.surface,
      surfaceSecondary: surfaceSecondary ?? this.surfaceSecondary,
      textPrimary: textPrimary ?? this.textPrimary,
      textSecondary: textSecondary ?? this.textSecondary,
      border: border ?? this.border,
      borderStrong: borderStrong ?? this.borderStrong,
    );
  }

  @override
  AppColorsExtension lerp(ThemeExtension<AppColorsExtension>? other, double t) {
    if (other is! AppColorsExtension) return this;
    return AppColorsExtension(
      navy: Color.lerp(navy, other.navy, t)!,
      blue: Color.lerp(blue, other.blue, t)!,
      blueHover: Color.lerp(blueHover, other.blueHover, t)!,
      cyan: Color.lerp(cyan, other.cyan, t)!,
      success: Color.lerp(success, other.success, t)!,
      danger: Color.lerp(danger, other.danger, t)!,
      dangerHover: Color.lerp(dangerHover, other.dangerHover, t)!,
      warning: Color.lerp(warning, other.warning, t)!,
      purple: Color.lerp(purple, other.purple, t)!,
      canvas: Color.lerp(canvas, other.canvas, t)!,
      surface: Color.lerp(surface, other.surface, t)!,
      surfaceSecondary: Color.lerp(surfaceSecondary, other.surfaceSecondary, t)!,
      textPrimary: Color.lerp(textPrimary, other.textPrimary, t)!,
      textSecondary: Color.lerp(textSecondary, other.textSecondary, t)!,
      border: Color.lerp(border, other.border, t)!,
      borderStrong: Color.lerp(borderStrong, other.borderStrong, t)!,
    );
  }
}

extension AppThemeBuildContext on BuildContext {
  AppColorsExtension get appColors =>
      Theme.of(this).extension<AppColorsExtension>() ??
      (Theme.of(this).brightness == Brightness.dark
          ? AppColorsExtension.dark
          : AppColorsExtension.light);

  bool get isDarkMode => Theme.of(this).brightness == Brightness.dark;
}

class AppTheme {
  // Primary Healthcare SaaS Palette (matching React Web frontend/src/index.css)
  static const Color deepNavy = Color(0xFF102A43);
  static const Color trustBlue = Color(0xFF2563EB);
  static const Color trustBlueHover = Color(0xFF1D4ED8);
  static const Color clinicalCyan = Color(0xFF16B8C8);
  static const Color verifiedGreen = Color(0xFF10B981);
  static const Color emergencyRed = Color(0xFFDC2626);
  static const Color emergencyRedHover = Color(0xFFB91C1C);
  static const Color warningAmber = Color(0xFFF59E0B);

  // Light Mode Surfaces & Borders
  static const Color surfaceOffWhite = Color(0xFFF7F9FC);
  static const Color cardSurfaceLight = Color(0xFFFFFFFF);
  static const Color secondarySurfaceLight = Color(0xFFF1F5F9);
  static const Color borderGrayLight = Color(0xFFE2E8F0);
  static const Color borderStrongLight = Color(0xFFCBD5E1);
  static const Color textPrimaryLight = Color(0xFF172033);
  static const Color textSecondaryLight = Color(0xFF64748B);

  // Dark Mode Surfaces & Borders
  static const Color surfaceDark = Color(0xFF080F1F);
  static const Color cardSurfaceDark = Color(0xFF111B2D);
  static const Color secondarySurfaceDark = Color(0xFF17243A);
  static const Color borderGrayDark = Color(0xFF26364D);
  static const Color borderStrongDark = Color(0xFF334766);
  static const Color textPrimaryDark = Color(0xFFF8FAFC);
  static const Color textSecondaryDark = Color(0xFF94A3B8);

  // Alias constants retained for helper call sites
  static const Color neutralMuted = textSecondaryLight;
  static const Color warningOrange = warningAmber;
  static const Color emergencyDarkRed = emergencyRedHover;

  static ThemeData get lightTheme => _buildTheme(
    brightness: Brightness.light,
    tokens: AppColorsExtension.light,
  );

  static ThemeData get darkTheme => _buildTheme(
    brightness: Brightness.dark,
    tokens: AppColorsExtension.dark,
  );

  static ThemeData _buildTheme({
    required Brightness brightness,
    required AppColorsExtension tokens,
  }) {
    final isDark = brightness == Brightness.dark;
    final baseText = isDark ? ThemeData.dark().textTheme : ThemeData.light().textTheme;

    return ThemeData(
      useMaterial3: true,
      brightness: brightness,
      primaryColor: tokens.blue,
      scaffoldBackgroundColor: tokens.canvas,
      extensions: [tokens],
      colorScheme: ColorScheme(
        brightness: brightness,
        primary: tokens.blue,
        onPrimary: Colors.white,
        secondary: tokens.cyan,
        onSecondary: isDark ? tokens.canvas : tokens.navy,
        error: tokens.danger,
        onError: Colors.white,
        surface: tokens.surface,
        onSurface: tokens.textPrimary,
        surfaceContainerHighest: tokens.surfaceSecondary,
        outline: tokens.border,
      ),
      textTheme: baseText.copyWith(
        headlineMedium: TextStyle(
          fontSize: 22,
          fontWeight: FontWeight.w700,
          letterSpacing: -0.3,
          color: tokens.textPrimary,
        ),
        titleLarge: TextStyle(
          fontSize: 18,
          fontWeight: FontWeight.w700,
          letterSpacing: -0.2,
          color: tokens.textPrimary,
        ),
        titleMedium: TextStyle(
          fontSize: 15,
          fontWeight: FontWeight.w600,
          color: tokens.textPrimary,
        ),
        bodyLarge: TextStyle(
          fontSize: 15,
          fontWeight: FontWeight.w400,
          color: tokens.textPrimary,
        ),
        bodyMedium: TextStyle(
          fontSize: 13,
          fontWeight: FontWeight.w400,
          color: tokens.textSecondary,
        ),
        labelLarge: const TextStyle(
          fontSize: 13,
          fontWeight: FontWeight.w600,
          letterSpacing: 0.1,
        ),
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: tokens.surface,
        foregroundColor: tokens.textPrimary,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        titleTextStyle: TextStyle(
          fontSize: 17,
          fontWeight: FontWeight.w700,
          letterSpacing: -0.2,
          color: tokens.textPrimary,
        ),
        iconTheme: IconThemeData(color: tokens.textPrimary),
        shape: Border(bottom: BorderSide(color: tokens.border, width: 1)),
      ),
      cardTheme: CardThemeData(
        color: tokens.surface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: BorderSide(color: tokens.border, width: 1),
        ),
      ),
      dividerTheme: DividerThemeData(
        color: tokens.border,
        thickness: 1,
        space: 1,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: isDark ? tokens.surfaceSecondary : tokens.surface,
        hintStyle: TextStyle(color: tokens.textSecondary, fontSize: 13),
        labelStyle: TextStyle(color: tokens.textSecondary, fontSize: 13),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: BorderSide(color: tokens.borderStrong),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: BorderSide(color: tokens.border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: BorderSide(color: tokens.blue, width: 1.5),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: BorderSide(color: tokens.danger, width: 1.2),
        ),
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: tokens.blue,
          foregroundColor: Colors.white,
          elevation: 0,
          minimumSize: const Size(0, 44),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(10),
          ),
          textStyle: const TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: tokens.blue,
          foregroundColor: Colors.white,
          minimumSize: const Size(0, 44),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(10),
          ),
          textStyle: const TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: tokens.textPrimary,
          side: BorderSide(color: tokens.borderStrong),
          minimumSize: const Size(0, 42),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(10),
          ),
          textStyle: const TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: tokens.surface,
        elevation: 0,
        height: 66,
        indicatorColor: tokens.blue.withValues(alpha: isDark ? 0.22 : 0.12),
        iconTheme: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) {
            return IconThemeData(color: isDark ? Colors.white : tokens.blue, size: 22);
          }
          return IconThemeData(color: tokens.textSecondary, size: 22);
        }),
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) {
            return TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w700,
              color: isDark ? Colors.white : tokens.blue,
            );
          }
          return TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w500,
            color: tokens.textSecondary,
          );
        }),
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
      ),
    );
  }
}
