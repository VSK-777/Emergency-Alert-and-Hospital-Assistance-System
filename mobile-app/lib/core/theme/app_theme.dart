import 'package:flutter/material.dart';

class AppTheme {
  // Official Brand Palette
  static const Color primaryNavy = Color(0xFF102A43);
  static const Color trustBlue = Color(0xFF1677FF);
  static const Color medicalCyan = Color(0xFF20C7D9);
  static const Color emergencyRed = Color(0xFFE53945);
  static const Color emergencyDarkRed = Color(0xFFB71C1C);
  static const Color verifiedGreen = Color(0xFF2E7D32);
  static const Color warningOrange = Color(0xFFEF6C00);

  // Surface colors
  static const Color backgroundLight = Color(0xFFF5F8FC);
  static const Color surfaceLight = Colors.white;
  static const Color textPrimaryLight = Color(0xFF102A43);
  static const Color textSecondaryLight = Color(0xFF486581);

  static const Color backgroundDark = Color(0xFF102A43);
  static const Color surfaceDark = Color(0xFF1A365D);
  static const Color textPrimaryDark = Color(0xFFF5F8FC);
  static const Color textSecondaryDark = Color(0xFF9FB3C8);

  static ThemeData get lightTheme {
    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      colorScheme: const ColorScheme.light(
        primary: trustBlue,
        secondary: medicalCyan,
        surface: surfaceLight,
        error: emergencyRed,
      ),
      scaffoldBackgroundColor: backgroundLight,
      appBarTheme: const AppBarTheme(
        backgroundColor: primaryNavy,
        foregroundColor: Colors.white,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: TextStyle(
          fontSize: 18,
          fontWeight: FontWeight.bold,
          color: Colors.white,
        ),
      ),
      cardTheme: CardThemeData(
        color: surfaceLight,
        elevation: 1.5,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: trustBlue,
          foregroundColor: Colors.white,
          minimumSize: const Size.fromHeight(48),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(10),
          ),
          textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
        ),
      ),
    );
  }

  static ThemeData get darkTheme {
    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      colorScheme: const ColorScheme.dark(
        primary: Color(0xFF42A5F5),
        secondary: emergencyRed,
        surface: surfaceDark,
        error: emergencyDarkRed,
      ),
      scaffoldBackgroundColor: backgroundDark,
      appBarTheme: const AppBarTheme(
        backgroundColor: surfaceDark,
        foregroundColor: Colors.white,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: TextStyle(
          fontSize: 18,
          fontWeight: FontWeight.bold,
          color: Colors.white,
        ),
      ),
      cardTheme: CardThemeData(
        color: surfaceDark,
        elevation: 1.5,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: trustBlue,
          foregroundColor: Colors.white,
          minimumSize: const Size.fromHeight(48),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(10),
          ),
          textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
        ),
      ),
    );
  }
}
