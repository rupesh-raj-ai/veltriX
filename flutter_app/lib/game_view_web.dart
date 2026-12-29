import 'dart:ui_web' as ui_web;

import 'package:flutter/material.dart';
import 'package:web/web.dart' as web;

const Color _kBackgroundColor = Color(0xFF231838);
const String _kGameViewType = 'veltrix-game-iframe';
const String _kGameAssetUrl = 'assets/assets/www/index.html';

bool _isFactoryRegistered = false;

void _ensureFactoryRegistered() {
  if (_isFactoryRegistered) return;
  _isFactoryRegistered = true;

  ui_web.platformViewRegistry.registerViewFactory(_kGameViewType, (int viewId) {
    final iframe = web.HTMLIFrameElement()
      ..src = _kGameAssetUrl
      ..allow = 'autoplay; fullscreen; gamepad'
      ..tabIndex = 0;

    iframe.style
      ..border = '0'
      ..width = '100%'
      ..height = '100%'
      ..display = 'block'
      ..backgroundColor = '#231838';

    iframe.onLoad.listen((_) {
      iframe.focus();
    });

    return iframe;
  });
}

class GameScreen extends StatefulWidget {
  const GameScreen({super.key});

  @override
  State<GameScreen> createState() => _GameScreenState();
}

class _GameScreenState extends State<GameScreen> {
  @override
  void initState() {
    super.initState();
    _ensureFactoryRegistered();
  }

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      backgroundColor: _kBackgroundColor,
      body: SizedBox.expand(
        child: HtmlElementView(viewType: _kGameViewType),
      ),
    );
  }
}
