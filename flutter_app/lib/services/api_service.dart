import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import '../models/music_models.dart';
import 'offline_download_service.dart';

class MusicFoxApiService {
  // Production domain: https://musicfox.live/api
  // Override for local dev: --dart-define=MUSICFOX_API_URL=http://localhost:4000/api
  static const String baseUrl = String.fromEnvironment(
    'MUSICFOX_API_URL',
    defaultValue: 'https://musicfox.live/api',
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
      rootMidi: 57,
      lyrics: [
        '불 꺼진 창문 너머로 흐르는',
        '작은 불빛 하나가 날 부르네',
        '아무도 걷지 않는 이 골목 끝',
        '조용히 발걸음을 맞춰보는 밤',
        '시간이 멈춘 듯한 새벽 두 시',
        '지금 이 리듬에 몸을 맡겨봐',
      ],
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
      rootMidi: 60,
      lyrics: [
        '라디오 주파수를 맞추면',
        '강변북로 위로 쏟아지는 네온사인',
        '창문을 열면 스치는 강바람',
        '오늘 밤은 어디로든 갈 수 있어',
      ],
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
      rootMidi: 62,
      lyrics: [
        '심장이 뛰는 소리가 들려와',
        '어둠을 가르는 빛처럼 번져가',
        'Turn it up, feel the supernova rush!',
        'We are shining brighter than the stars!',
      ],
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
    } catch (_) {}
    final offline = await OfflineDownloadService.getOfflineTracks();
    if (offline.isNotEmpty) {
      final offlineIds = offline.map((t) => t.id).toSet();
      return [
        ...offline,
        ...fallbackTracks.where((t) => !offlineIds.contains(t.id)),
      ];
    }
    return fallbackTracks;
  }

  Future<AdConfig> fetchAdConfig() async {
    try {
      final res = await http.get(Uri.parse('$baseUrl/config/ads')).timeout(
            const Duration(seconds: 3),
          );
      if (res.statusCode == 200) {
        return AdConfig.fromJson(jsonDecode(res.body) as Map<String, dynamic>);
      }
    } catch (_) {}
    return const AdConfig();
  }

  Future<String?> startAdSession({
    String adType = 'rewarded',
    String? jwt,
  }) async {
    if (jwt == null || jwt.isEmpty) return null;
    try {
      final res = await http
          .post(
            Uri.parse('$baseUrl/ads/start'),
            headers: {
              'Content-Type': 'application/json',
              'Authorization': 'Bearer $jwt',
            },
            body: jsonEncode({'ad_type': adType}),
          )
          .timeout(const Duration(seconds: 5));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body) as Map<String, dynamic>;
        return data['ad_session_token']?.toString();
      }
    } catch (_) {}
    return null;
  }

  Future<Map<String, dynamic>?> completeAd(
    String trackId, {
    String adType = 'rewarded',
    int watchedSec = 5,
    String? adSessionToken,
    String? jwt,
  }) async {
    if (jwt == null || jwt.isEmpty) return null;
    try {
      final res = await http.post(
        Uri.parse('$baseUrl/ads/complete'),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer $jwt',
        },
        body: jsonEncode({
          'track_id': trackId,
          'ad_type': adType,
          'watched_sec': watchedSec,
          if (adSessionToken != null) 'ad_session_token': adSessionToken,
        }),
      );
      if (res.statusCode == 200) {
        return jsonDecode(res.body) as Map<String, dynamic>;
      }
    } catch (_) {}
    return null;
  }

  Future<void> updateMembership(MembershipTier tier, {String? jwt}) async {
    if (jwt == null || jwt.isEmpty) return;
    try {
      await http.patch(
        Uri.parse('$baseUrl/me/membership'),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer $jwt',
        },
        body: jsonEncode({'membership_tier': tier.name}),
      );
    } catch (_) {}
  }

  Future<Map<String, dynamic>?> fetchMe(String jwt) async {
    try {
      final res = await http.get(
        Uri.parse('$baseUrl/auth/me'),
        headers: {'Authorization': 'Bearer $jwt'},
      ).timeout(const Duration(seconds: 5));
      if (res.statusCode == 200) {
        return jsonDecode(res.body) as Map<String, dynamic>;
      }
    } catch (_) {}
    return null;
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

  Future<List<TrackComment>> fetchComments(String trackId) async {
    try {
      final res = await http
          .get(Uri.parse('$baseUrl/tracks/$trackId/comments'))
          .timeout(const Duration(seconds: 3));
      if (res.statusCode == 200) {
        final List<dynamic> data = jsonDecode(res.body);
        if (data.isNotEmpty) {
          return data
              .map(
                (e) => TrackComment(
                  id: e['id'].toString(),
                  authorName: e['author_name'] ?? 'MusicFox User',
                  body: e['body'] ?? '',
                  createdAt: '방금 전',
                ),
              )
              .toList();
        }
      }
    } catch (_) {}
    return const [
      TrackComment(
        id: 'seed-1',
        authorName: 'AI비트장인',
        body: '이 곡 분위기 진짜 좋네요! 프롬프트 공유 감사합니다 🔥',
        createdAt: '방금 전',
      ),
      TrackComment(
        id: 'seed-2',
        authorName: 'NeonListener',
        body: '출퇴근길에 계속 듣고 있어요. 크리에이터님 화이팅!',
        createdAt: '1시간 전',
      ),
    ];
  }

  Future<TrackComment?> postComment(
    String trackId,
    String body, {
    String? jwt,
  }) async {
    if (jwt == null || jwt.isEmpty) return null;
    try {
      final res = await http.post(
        Uri.parse('$baseUrl/tracks/$trackId/comments'),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer $jwt',
        },
        body: jsonEncode({'body': body}),
      );
      if (res.statusCode == 201) {
        final e = jsonDecode(res.body) as Map<String, dynamic>;
        return TrackComment(
          id: e['id'].toString(),
          authorName: e['author_name'] ?? 'MusicFox User',
          body: e['body'] ?? body,
          createdAt: '방금 전',
        );
      }
    } catch (_) {}
    return null;
  }

  Future<List<Track>> fetchMyTracks(String jwt) async {
    if (jwt.isEmpty) return [];
    try {
      final res = await http
          .get(
            Uri.parse('$baseUrl/me/tracks'),
            headers: {'Authorization': 'Bearer $jwt'},
          )
          .timeout(const Duration(seconds: 6));
      if (res.statusCode == 200) {
        final List<dynamic> data = jsonDecode(res.body);
        return data.map((e) => Track.fromJson(e as Map<String, dynamic>)).toList();
      }
    } catch (_) {}
    return [];
  }

  Future<bool> reportContent({
    required String targetType,
    required String targetId,
    required String reason,
  }) async {
    try {
      final res = await http
          .post(
            Uri.parse('$baseUrl/reports'),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode({
              'targetType': targetType,
              'targetId': targetId,
              'reason': reason,
            }),
          )
          .timeout(const Duration(seconds: 8));
      return res.statusCode == 200 || res.statusCode == 201;
    } catch (_) {
      return false;
    }
  }

  Future<Map<String, String?>?> getPlaybackUrls(String trackId) async {
    try {
      final res = await http
          .get(Uri.parse('$baseUrl/media/play-url/$trackId'))
          .timeout(const Duration(seconds: 4));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body) as Map<String, dynamic>;
        return {
          'audioUrl': data['audioUrl'] as String?,
          'videoUrl': data['videoUrl'] as String?,
        };
      }
    } catch (_) {}
    return null;
  }

  Future<String?> getPlaybackAudioUrl(String trackId) async {
    final urls = await getPlaybackUrls(trackId);
    return urls?['audioUrl'] ?? urls?['videoUrl'];
  }

  Future<String?> uploadMediaBytes({
    required String fileName,
    required String contentType,
    required String mediaKind, // 'audio' | 'video'
    required List<int> bytes,
    required String jwt,
  }) async {
    try {
      final presignRes = await http.post(
        Uri.parse('$baseUrl/media/upload-url'),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer $jwt',
        },
        body: jsonEncode({
          'fileName': fileName,
          'contentType': contentType,
          'mediaKind': mediaKind,
        }),
      );
      if (presignRes.statusCode != 200) return null;
      final data = jsonDecode(presignRes.body) as Map<String, dynamic>;
      final uploadUrl = data['uploadUrl']?.toString();
      final key = data['key']?.toString();
      if (uploadUrl == null || key == null) return null;

      final putRes = await http.put(
        Uri.parse(uploadUrl),
        headers: {'Content-Type': contentType},
        body: bytes,
      );
      if (putRes.statusCode >= 200 && putRes.statusCode < 300) {
        return key;
      }
    } catch (_) {}
    return null;
  }

  Future<Track?> createTrack({
    required String title,
    required String artist,
    required String genre,
    bool isAiGenerated = true,
    String? aiTool,
    String? aiPrompt,
    String? audioKey,
    String? videoKey,
    String? thumbnailKey,
    String? jwt,
  }) async {
    if (jwt == null || jwt.isEmpty) return null;
    try {
      final res = await http.post(
        Uri.parse('$baseUrl/tracks'),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer $jwt',
        },
        body: jsonEncode({
          'title': title,
          'artist': artist,
          'genre': genre,
          'is_ai_generated': isAiGenerated,
          'ai_tool': isAiGenerated
              ? (aiTool ?? 'Suno v4')
              : (aiTool ?? '오리지널 / 일반 음악'),
          'ai_prompt': aiPrompt ?? '',
          if (audioKey != null) 'audio_key': audioKey,
          if (videoKey != null) 'video_key': videoKey,
          if (thumbnailKey != null) 'thumbnail_key': thumbnailKey,
        }),
      );
      if (res.statusCode == 201) {
        return Track.fromJson(jsonDecode(res.body) as Map<String, dynamic>);
      }
    } catch (_) {}
    return null;
  }

  Future<Map<String, dynamic>?> uploadAvatar({
    required List<int> bytes,
    required String contentType,
    required String jwt,
  }) async {
    try {
      final res = await http.put(
        Uri.parse('$baseUrl/me/avatar'),
        headers: {
          'Authorization': 'Bearer $jwt',
          'Content-Type': contentType,
        },
        body: bytes,
      );
      if (res.statusCode == 200) {
        return jsonDecode(res.body) as Map<String, dynamic>;
      }
    } catch (_) {}
    return null;
  }

  Future<Map<String, dynamic>?> deleteAvatar(String jwt) async {
    try {
      final res = await http.delete(
        Uri.parse('$baseUrl/me/avatar'),
        headers: {'Authorization': 'Bearer $jwt'},
      );
      if (res.statusCode == 200) {
        return jsonDecode(res.body) as Map<String, dynamic>;
      }
    } catch (_) {}
    return null;
  }

  Future<List<String>> fetchLikedTrackIds(String jwt) async {
    try {
      final res = await http.get(
        Uri.parse('$baseUrl/me/library'),
        headers: {'Authorization': 'Bearer $jwt'},
      ).timeout(const Duration(seconds: 5));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body) as Map<String, dynamic>;
        final list = data['likedTrackIds'] as List<dynamic>?;
        if (list != null) {
          return list.map((e) => e.toString()).toList();
        }
      }
    } catch (_) {}
    return [];
  }

  Future<void> setTrackLike(String trackId, bool liked, String jwt) async {
    try {
      final uri = Uri.parse('$baseUrl/me/likes/$trackId');
      final headers = {'Authorization': 'Bearer $jwt'};
      if (liked) {
        await http.put(uri, headers: headers);
      } else {
        await http.delete(uri, headers: headers);
      }
    } catch (_) {}
  }

  Future<void> deleteAccount(String? jwt) async {
    if (jwt == null || jwt.isEmpty) return;
    try {
      await http.delete(
        Uri.parse('$baseUrl/auth/me'),
        headers: {'Authorization': 'Bearer $jwt'},
      );
    } catch (_) {}
  }

  Future<Map<String, dynamic>?> tipTrack(
    String trackId,
    int amountFp,
    String jwt,
  ) async {
    try {
      final res = await http.post(
        Uri.parse('$baseUrl/tracks/$trackId/tip'),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer $jwt',
        },
        body: jsonEncode({'amount_fp': amountFp}),
      );
      if (res.statusCode == 200) {
        return jsonDecode(res.body) as Map<String, dynamic>;
      }
    } catch (_) {}
    return null;
  }

  Future<String?> startPlaySession(String trackId, String? jwt) async {
    try {
      final headers = <String, String>{};
      if (jwt != null && jwt.isNotEmpty) {
        headers['Authorization'] = 'Bearer $jwt';
      }
      final res = await http
          .post(Uri.parse('$baseUrl/tracks/$trackId/play-start'), headers: headers)
          .timeout(const Duration(seconds: 5));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body) as Map<String, dynamic>;
        return data['play_session_token']?.toString();
      }
    } catch (_) {}
    return null;
  }

  Future<Map<String, dynamic>?> recordPlay({
    required String trackId,
    required int listenedSec,
    bool isMuted = false,
    String? playSessionToken,
    String? jwt,
  }) async {
    try {
      final headers = <String, String>{'Content-Type': 'application/json'};
      if (jwt != null && jwt.isNotEmpty) {
        headers['Authorization'] = 'Bearer $jwt';
      }
      final res = await http
          .post(
            Uri.parse('$baseUrl/tracks/$trackId/play'),
            headers: headers,
            body: jsonEncode({
              'listened_sec': listenedSec,
              'is_muted': isMuted,
              if (playSessionToken != null) 'play_session_token': playSessionToken,
            }),
          )
          .timeout(const Duration(seconds: 5));
      if (res.statusCode == 200) {
        return jsonDecode(res.body) as Map<String, dynamic>;
      }
    } catch (_) {}
    return null;
  }

  Future<Map<String, dynamic>?> fetchLibrary(String jwt) async {
    try {
      final res = await http.get(
        Uri.parse('$baseUrl/me/library'),
        headers: {'Authorization': 'Bearer $jwt'},
      ).timeout(const Duration(seconds: 5));
      if (res.statusCode == 200) {
        return jsonDecode(res.body) as Map<String, dynamic>;
      }
    } catch (_) {}
    return null;
  }

  Future<Map<String, dynamic>?> createPlaylist(String title, String jwt) async {
    try {
      final res = await http.post(
        Uri.parse('$baseUrl/me/playlists'),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer $jwt',
        },
        body: jsonEncode({'title': title, 'description': '모바일에서 만든 재생목록'}),
      );
      if (res.statusCode == 200 || res.statusCode == 201) {
        return jsonDecode(res.body) as Map<String, dynamic>;
      }
    } catch (_) {}
    return null;
  }

  Future<bool> addTrackToPlaylist(
    String playlistId,
    String trackId,
    String jwt,
  ) async {
    try {
      final res = await http.post(
        Uri.parse('$baseUrl/me/playlists/$playlistId/tracks'),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer $jwt',
        },
        body: jsonEncode({'trackId': trackId}),
      );
      return res.statusCode == 200;
    } catch (_) {}
    return false;
  }

  Future<List<Track>> searchTracks(String query) async {
    final trimmed = query.trim();
    if (trimmed.isEmpty) return [];
    try {
      final uri = Uri.parse(
        '$baseUrl/search?q=${Uri.encodeQueryComponent(trimmed)}&limit=30',
      );
      final res = await http.get(uri).timeout(const Duration(seconds: 5));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body) as Map<String, dynamic>;
        final list = data['tracks'] as List<dynamic>?;
        if (list != null) {
          return list
              .map((e) => Track.fromJson(e as Map<String, dynamic>))
              .toList();
        }
      }
    } catch (_) {}
    return [];
  }

  Future<List<Track>> fetchRecommendations(String? jwt) async {
    try {
      final headers = <String, String>{};
      if (jwt != null && jwt.isNotEmpty) {
        headers['Authorization'] = 'Bearer $jwt';
      }
      final res = await http
          .get(Uri.parse('$baseUrl/recommendations'), headers: headers)
          .timeout(const Duration(seconds: 5));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body) as Map<String, dynamic>;
        final list = data['tracks'] as List<dynamic>?;
        if (list != null) {
          return list
              .map((e) => Track.fromJson(e as Map<String, dynamic>))
              .toList();
        }
      }
    } catch (_) {}
    return [];
  }

  Future<Map<String, dynamic>> verifyIap({
    required String platform,
    required String receiptToken,
    required String jwt,
  }) async {
    try {
      final res = await http.post(
        Uri.parse('$baseUrl/payments/verify-iap'),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer $jwt',
        },
        body: jsonEncode({
          'platform': platform,
          'receiptToken': receiptToken,
        }),
      );
      final data = jsonDecode(res.body) as Map<String, dynamic>;
      if (res.statusCode == 200 && data['ok'] == true) {
        return {'ok': true, 'user': data['user']};
      }
      return {
        'ok': false,
        'error': data['error']?.toString() ?? '결제 영수증 검증에 실패했습니다.',
      };
    } catch (e) {
      return {'ok': false, 'error': '네트워크 오류: $e'};
    }
  }

  Future<Map<String, dynamic>?> requestEmailVerification(String jwt) async {
    if (jwt.isEmpty) return null;
    try {
      final res = await http
          .post(
            Uri.parse('$baseUrl/auth/request-email-verification'),
            headers: {'Authorization': 'Bearer $jwt'},
          )
          .timeout(const Duration(seconds: 10));
      if (res.statusCode == 200) {
        return jsonDecode(res.body) as Map<String, dynamic>;
      }
    } catch (_) {}
    return null;
  }

  Future<Map<String, dynamic>?> verifyEmail(String jwt, String code) async {
    if (jwt.isEmpty) return null;
    try {
      final res = await http
          .post(
            Uri.parse('$baseUrl/auth/verify-email'),
            headers: {
              'Content-Type': 'application/json',
              'Authorization': 'Bearer $jwt',
            },
            body: jsonEncode({'code': code}),
          )
          .timeout(const Duration(seconds: 10));
      if (res.statusCode == 200) {
        return jsonDecode(res.body) as Map<String, dynamic>;
      }
    } catch (_) {}
    return null;
  }

  Future<Map<String, dynamic>?> forgotPassword(String email) async {
    try {
      final res = await http
          .post(
            Uri.parse('$baseUrl/auth/forgot-password'),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode({'email': email}),
          )
          .timeout(const Duration(seconds: 10));
      if (res.statusCode == 200) {
        return jsonDecode(res.body) as Map<String, dynamic>;
      }
    } catch (_) {}
    return null;
  }

  Future<bool> resetPassword({
    required String email,
    required String code,
    required String newPassword,
  }) async {
    try {
      final res = await http
          .post(
            Uri.parse('$baseUrl/auth/reset-password'),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode({
              'email': email,
              'code': code,
              'new_password': newPassword,
            }),
          )
          .timeout(const Duration(seconds: 10));
      return res.statusCode == 200;
    } catch (_) {}
    return false;
  }
}
