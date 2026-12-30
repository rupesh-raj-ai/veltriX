import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

const Color _kBackgroundColor = Color(0xFF231838);
const Color _kAccentGold = Color(0xFFFFD43B);
const int _kPreferredPort = 45187;

class GameScreen extends StatefulWidget {
  const GameScreen({super.key});

  @override
  State<GameScreen> createState() => _GameScreenState();
}

class _GameScreenState extends State<GameScreen> with WidgetsBindingObserver {
  HttpServer? _server;
  WebViewController? _controller;
  String? _error;
  bool _pageLoaded = false;
  DateTime? _lastBackPress;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    unawaited(_initGame());
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      unawaited(SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky));
    }
  }

  Future<void> _initGame() async {
    try {
      final server = await _startAssetServer();
      final url = 'http://127.0.0.1:${server.port}/index.html';

      final controller = WebViewController()
        ..setJavaScriptMode(JavaScriptMode.unrestricted)
        ..setBackgroundColor(_kBackgroundColor)
        ..setNavigationDelegate(
          NavigationDelegate(
            onPageFinished: (_) {
              if (mounted && !_pageLoaded) {
                setState(() {
                  _pageLoaded = true;
                });
              }
            },
            onNavigationRequest: (request) {
              final uri = Uri.tryParse(request.url);
              if (uri == null) return NavigationDecision.prevent;
              if (uri.host == '127.0.0.1' || uri.host == 'localhost') {
                return NavigationDecision.navigate;
              }
              return NavigationDecision.prevent;
            },
          ),
        );

      final platform = controller.platform;
      if (platform is AndroidWebViewController) {
        await platform.setMediaPlaybackRequiresUserGesture(false);
        await platform.setTextZoom(100);
        await platform.setOverScrollMode(WebViewOverScrollMode.never);
        await platform.setVerticalScrollBarEnabled(false);
        await platform.setHorizontalScrollBarEnabled(false);
      }

      await controller.loadRequest(Uri.parse(url));

      if (!mounted) {
        await server.close(force: true);
        return;
      }

      setState(() {
        _server = server;
        _controller = controller;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
      });
    }
  }

  Future<HttpServer> _startAssetServer() async {
    HttpServer server;
    try {
      // Fixed loopback port keeps localStorage origin stable across launches.
      server = await HttpServer.bind(
        InternetAddress.loopbackIPv4,
        _kPreferredPort,
      );
    } on SocketException {
      server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    }

    server.listen(_handleRequest);
    return server;
  }

  Future<void> _handleRequest(HttpRequest request) async {
    try {
      var rawPath = request.uri.path;
      if (rawPath.isEmpty || rawPath == '/') {
        rawPath = '/index.html';
      }
      final relPath = rawPath.startsWith('/') ? rawPath.substring(1) : rawPath;

      if (relPath.contains('..') || relPath.contains('\\')) {
        request.response
          ..statusCode = HttpStatus.forbidden
          ..write('Forbidden');
        await request.response.close();
        return;
      }

      final data = await rootBundle.load('assets/www/$relPath');
      final bytes = data.buffer.asUint8List(data.offsetInBytes, data.lengthInBytes);
      final contentType = _contentTypeFor(relPath);

      request.response
        ..statusCode = HttpStatus.ok
        ..headers.set(HttpHeaders.contentTypeHeader, contentType)
        ..headers.set('Access-Control-Allow-Origin', '*')
        ..headers.set(HttpHeaders.cacheControlHeader, 'no-cache')
        ..contentLength = bytes.length
        ..add(bytes);
      await request.response.close();
    } catch (_) {
      request.response
        ..statusCode = HttpStatus.notFound
        ..headers.set(HttpHeaders.contentTypeHeader, 'text/plain; charset=utf-8')
        ..write('Not Found');
      await request.response.close();
    }
  }

  String _contentTypeFor(String path) {
    final lower = path.toLowerCase();
    if (lower.endsWith('.html') || lower.endsWith('.htm')) {
      return 'text/html; charset=utf-8';
    }
    if (lower.endsWith('.js') || lower.endsWith('.mjs')) {
      return 'application/javascript; charset=utf-8';
    }
    if (lower.endsWith('.css')) return 'text/css; charset=utf-8';
    if (lower.endsWith('.json')) return 'application/json; charset=utf-8';
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.svg')) return 'image/svg+xml';
    if (lower.endsWith('.ico')) return 'image/x-icon';
    if (lower.endsWith('.ttf')) return 'font/ttf';
    if (lower.endsWith('.otf')) return 'font/otf';
    if (lower.endsWith('.woff2')) return 'font/woff2';
    if (lower.endsWith('.woff')) return 'font/woff';
    if (lower.endsWith('.glb')) return 'model/gltf-binary';
    if (lower.endsWith('.gltf')) return 'model/gltf+json';
    if (lower.endsWith('.wasm')) return 'application/wasm';
    if (lower.endsWith('.mp3')) return 'audio/mpeg';
    if (lower.endsWith('.ogg')) return 'audio/ogg';
    if (lower.endsWith('.wav')) return 'audio/wav';
    return 'application/octet-stream';
  }

  Future<void> _handleBackPressed() async {
    final controller = _controller;
    if (controller != null && await controller.canGoBack()) {
      await controller.goBack();
      return;
    }
    final now = DateTime.now();
    if (_lastBackPress != null &&
        now.difference(_lastBackPress!) < const Duration(seconds: 2)) {
      await SystemNavigator.pop();
      return;
    }
    _lastBackPress = now;
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        const SnackBar(
          content: Text(
            'Press back again to exit VeltriX',
            textAlign: TextAlign.center,
          ),
          duration: Duration(seconds: 2),
          behavior: SnackBarBehavior.floating,
          backgroundColor: Color(0xE6172038),
          margin: EdgeInsets.symmetric(horizontal: 80, vertical: 16),
        ),
      );
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    unawaited(_server?.close(force: true));
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final controller = _controller;

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, result) {
        if (!didPop) {
          unawaited(_handleBackPressed());
        }
      },
      child: Scaffold(
        backgroundColor: _kBackgroundColor,
        body: _error != null
            ? Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Text(
                    'Failed to start game:\n$_error',
                    textAlign: TextAlign.center,
                    style: const TextStyle(color: Colors.white),
                  ),
                ),
              )
            : Stack(
                fit: StackFit.expand,
                children: [
                  if (controller != null) WebViewWidget(controller: controller),
                  IgnorePointer(
                    ignoring: _pageLoaded,
                    child: AnimatedOpacity(
                      opacity: _pageLoaded ? 0 : 1,
                      duration: const Duration(milliseconds: 280),
                      child: Container(
                        color: _kBackgroundColor,
                        child: Center(
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Image.asset(
                                'assets/www/assets/ui/veltrix_logo.png',
                                width: 220,
                                fit: BoxFit.contain,
                              ),
                              const SizedBox(height: 18),
                              const SizedBox(
                                width: 180,
                                child: LinearProgressIndicator(
                                  minHeight: 6,
                                  borderRadius: BorderRadius.all(Radius.circular(99)),
                                  backgroundColor: Color(0x33FFFFFF),
                                  valueColor: AlwaysStoppedAnimation<Color>(_kAccentGold),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}
