import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import '../models/music_models.dart';

class MusicFoxApiService {
  // Production domain: https://api.musicfox.live/api
  // Override for local dev: --dart-define=MUSICFOX_API_URL=http://localhost:4000/api
  static const String baseUrl = String.fromEnvironment(
    'MUSICFOX_API_URL',
    defaultValue: 'https://api.musicfox.live/api',
  );

  static final List<Track> fallbackTracks = [
    const Track(
      id: 'trk-1',
      title: '새벽 두 시의 여우',
      artist: '여우비 (Foxrain)',
      album: 'Midnight Fox',
      genre: '신스팝',
      durationSec: 214,
      aiTool: 'Suno v4',
      aiPrompt: 'Dreamy Korean synthpop, 96 BPM, analog warm pad, late night Seoul street',
      accentColor: Color(0xFFFF4E45),
      secondaryColor: Color(0xFF2B1055),
      earningsWon: 184200,
      adImpressions: 42100,
    ),
    const Track(
      id: 'trk-2',
      title: '한강 드라이브 (88 MHz)',
      artist: 'NEON SEOUL',
      album: 'Seoul City Lights',
      genre: '시티팝',
      durationSec: 198,
      aiTool: 'Udio 1.5',
      aiPrompt: '80s Tokyo & Seoul city pop drive, 112 BPM, slap bass, retro brass synth',
      accentColor: Color(0xFF00D2FF),
      secondaryColor: Color(0xFF1E3C72),
      earningsWon: 129500,
      adImpressions: 28400,
    ),
    const Track(
      id: 'trk-3',
      title: 'SUPERNOVA RUSH',
      artist: '루나 (LUNA K)',
      album: 'HYPERNOVA',
      genre: 'K-POP',
      durationSec: 189,
      aiTool: 'Suno v4',
      aiPrompt: 'High energy futuristic K-POP dance anthem, 128 BPM, explosive chorus',
      accentColor: Color(0xFFF953C6),
      secondaryColor: Color(0xFF5B0E42),
      earningsWon: 412800,
      adImpressions: 96300,
    ),
  ];

  Future<List<Track>> fetchTracks() async {
    try {
      final res = await http.get(Uri.parse('$baseUrl/tracks')).timeout(
            const Duration(seconds: 3),
          );
      if (res.statusCode == 200) {
        final List<dynamic> data = jsonDecode(res.body);
        if (data.isNotEmpty) {
          return data.map((e) => Track.fromJson(e as Map<String, dynamic>)).toList();
        }
      }
    } catch (_) {
      // Fallback to local seed when offline
    }
    return fallbackTracks;
  }

  Future<void> completeAd(String trackId) async {
    try {
      await http.post(
        Uri.parse('$baseUrl/ads/complete'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({'track_id': trackId}),
      );
    } catch (_) {}
  }

  Future<void> updateMembership(MembershipTier tier) async {
    try {
      await http.patch(
        Uri.parse('$baseUrl/me/membership'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({'membership_tier': tier.name}),
      );
    } catch (_) {}
  }

  Future<Map<String, dynamic>?> loginWithGoogle(String idToken) async {
    try {
      final res = await http.post(
        Uri.parse('$baseUrl/auth/google'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({'id_token': idToken}),
      );
      if (res.statusCode == 200) {
        return jsonDecode(res.body) as Map<String, dynamic>;
      }
    } catch (_) {}
    return null;
  }

  Future<Map<String, dynamic>?> loginWithApple(
    String idToken, {
    String? displayName,
  }) async {
    try {
      final res = await http.post(
        Uri.parse('$baseUrl/auth/apple'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'id_token': idToken,
          'display_name': displayName,
        }),
      );
      if (res.statusCode == 200) {
        return jsonDecode(res.body) as Map<String, dynamic>;
      }
    } catch (_) {}
    return null;
  }
}
