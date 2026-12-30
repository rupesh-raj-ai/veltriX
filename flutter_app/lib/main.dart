import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'game_view.dart';

const Color _kBackgroundColor = Color(0xFF231838);

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  if (!kIsWeb) {
    await SystemChrome.setPreferredOrientations([
      DeviceOrientation.landscapeLeft,
      DeviceOrientation.landscapeRight,
    ]);
    await SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
  }
  runApp(const VeltrixApp());
}

class VeltrixApp extends StatelessWidget {
  const VeltrixApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'VeltriX',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        scaffoldBackgroundColor: _kBackgroundColor,
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFFFFD43B),
          brightness: Brightness.dark,
        ),
      ),
      home: const GameScreen(),
    );
  }
}
