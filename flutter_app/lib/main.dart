import 'dart:async';
import 'dart:io';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:google_mobile_ads/google_mobile_ads.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:image_picker/image_picker.dart';
import 'package:just_audio_background/just_audio_background.dart';
import 'package:path_provider/path_provider.dart';
import 'package:sign_in_with_apple/sign_in_with_apple.dart';
import 'models/music_models.dart';
import 'services/admob_service.dart';
import 'services/api_service.dart';
import 'services/audio_player_service.dart';
import 'services/iap_service.dart';
import 'services/offline_download_service.dart';
import 'widgets/expanded_player_sheet.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await JustAudioBackground.init(
    androidNotificationChannelId: 'com.castfox.musicfox.channel.audio',
    androidNotificationChannelName: 'MusicFox Audio',
    androidNotificationOngoing: true,
  );
  await AdMobService.initialize();
  runApp(const MusicFoxApp());
}

class MusicFoxApp extends StatelessWidget {
  const MusicFoxApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'MusicFox',
      debugShowCheckedModeBanner: false,
      theme: ThemeData.dark().copyWith(
        scaffoldBackgroundColor: const Color(0xFF030303),
        colorScheme: const ColorScheme.dark(
          primary: Color(0xFFFF4E45),
          secondary: Color(0xFFFBBE24),
          surface: Color(0xFF212121),
        ),
      ),
      home: const MusicFoxHomePage(),
    );
  }
}

class MusicFoxHomePage extends StatefulWidget {
  const MusicFoxHomePage({super.key});

  @override
  State<MusicFoxHomePage> createState() => _MusicFoxHomePageState();
}

class _MusicFoxHomePageState extends State<MusicFoxHomePage> {
  final MusicFoxApiService _api = MusicFoxApiService();
  final MusicFoxAudioService _audioService = MusicFoxAudioService();
  final MusicFoxIapService _iapService = MusicFoxIapService();
  int _tabIndex = 0;
  List<Track> _tracks = MusicFoxApiService.fallbackTracks;
  List<Track> _recommendedTracks = [];
  List<Track> _offlineTracks = [];
  List<Map<String, dynamic>> _playlists = [];
  String _searchQuery = '';
  List<Track> _searchResults = [];
  Track _currentTrack = MusicFoxApiService.fallbackTracks.first;
  bool _isPlaying = false;
  bool _showAdBanner = false;
  BannerAd? _bannerAd;
  bool _isBannerLoaded = false;
  final Set<String> _blockedArtists = {};
  final Set<String> _likedTrackIds = {};
  String _selectedGenre = '전체';
  String? _authToken;

  int _playCountSinceInterstitial = 0;
  int _playRequestSeq = 0;
  String? _playSessionToken;
  String? _adSessionToken;
  DateTime? _adStartedAt;
  String? _creditedTrackId;
  StreamSubscription<Duration>? _positionSub;
  AdConfig _adConfig = const AdConfig();

  UserAccount _user = const UserAccount(
    displayName: 'FoxCreator',
    tier: MembershipTier.free,
    foxPoints: 320,
    adViewsCount: 14,
    creatorEarningsWon: 12400,
  );

  @override
  void initState() {
    super.initState();
    _loadTracks();
    _loadOfflineTracks();
    _loadRecommendations();
    _loadAdConfig();
    _restoreSession();
    _loadBannerAd();
    _audioService.onTrackCompleted = _playNext;
    _positionSub = _audioService.player.positionStream.listen((pos) {
      if (pos.inSeconds >= 30 && _creditedTrackId != _currentTrack.id) {
        final trackId = _currentTrack.id;
        _creditedTrackId = trackId;
        _api.recordPlay(
          trackId: trackId,
          listenedSec: pos.inSeconds,
          playSessionToken: _playSessionToken,
          jwt: _authToken,
        );
      }
    });
    if (!_user.isAdExempt(_adConfig) && _adConfig.interstitialMode != 'off') {
      AdMobService.loadInterstitialAd();
    }
    _iapService.initialize(
      onVerifyReceipt: (platform, receiptToken) async {
        final jwt = _authToken;
        if (jwt == null || jwt.isEmpty) {
          return {'ok': false, 'error': '로그인 후 결제를 진행해 주세요.'};
        }
        return _api.verifyIap(
          platform: platform,
          receiptToken: receiptToken,
          jwt: jwt,
        );
      },
      onResult: ({required bool success, required String message, Map<String, dynamic>? user}) {
        if (!mounted) return;
        if (success && user != null) {
          _syncUserFromApi(user);
        }
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(message)),
        );
      },
    );
  }

  Future<File> _authTokenFile() async {
    final dir = await getApplicationDocumentsDirectory();
    return File('${dir.path}/auth_token.txt');
  }

  Future<void> _saveAuthToken(String? token) async {
    try {
      final f = await _authTokenFile();
      if (token == null || token.isEmpty) {
        if (await f.exists()) await f.delete();
      } else {
        await f.writeAsString(token);
      }
    } catch (_) {}
  }

  Future<void> _restoreSession() async {
    try {
      final f = await _authTokenFile();
      if (!await f.exists()) return;
      final saved = (await f.readAsString()).trim();
      if (saved.isEmpty) return;
      final me = await _api.fetchMe(saved);
      if (!mounted) return;
      if (me != null) {
        setState(() => _authToken = saved);
        _syncUserFromApi(me);
        _syncLikes(saved);
      } else {
        await _saveAuthToken(null);
      }
    } catch (_) {}
  }

  Future<void> _syncLikes(String jwt) async {
    final lib = await _api.fetchLibrary(jwt);
    if (!mounted) return;
    if (lib != null) {
      final likes = (lib['likedTrackIds'] as List<dynamic>?)
              ?.map((e) => e.toString())
              .toList() ??
          [];
      final playlists = (lib['playlists'] as List<dynamic>?)
              ?.whereType<Map<String, dynamic>>()
              .toList() ??
          [];
      setState(() {
        _likedTrackIds
          ..clear()
          ..addAll(likes);
        _playlists = playlists;
      });
      return;
    }
    final ids = await _api.fetchLikedTrackIds(jwt);
    if (!mounted) return;
    setState(() {
      _likedTrackIds
        ..clear()
        ..addAll(ids);
    });
  }

  Future<void> _loadOfflineTracks() async {
    final offline = await OfflineDownloadService.getOfflineTracks();
    if (!mounted) return;
    setState(() => _offlineTracks = offline);
  }

  Future<void> _logout() async {
    await _saveAuthToken(null);
    try {
      await GoogleSignIn().signOut();
    } catch (_) {}
    if (!mounted) return;
    setState(() {
      _authToken = null;
      _user = const UserAccount(
        displayName: '게스트',
        tier: MembershipTier.free,
        foxPoints: 0,
        adViewsCount: 0,
        creatorEarningsWon: 0,
      );
    });
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('로그아웃되었습니다.')),
    );
  }

  Future<void> _loadAdConfig() async {
    final cfg = await _api.fetchAdConfig();
    if (!mounted) return;
    setState(() => _adConfig = cfg);
    if (!_user.isAdExempt(cfg) && cfg.interstitialMode != 'off') {
      AdMobService.loadInterstitialAd();
    }
  }

  void _loadBannerAd() {
    if (_user.isAdExempt(_adConfig)) return;
    _bannerAd = AdMobService.createBannerAd(
      onAdLoaded: (_) {
        if (!mounted) return;
        setState(() => _isBannerLoaded = true);
      },
      onAdFailedToLoad: (ad, _) {
        ad.dispose();
        if (!mounted) return;
        setState(() {
          _bannerAd = null;
          _isBannerLoaded = false;
        });
      },
    );
  }

  @override
  void dispose() {
    _bannerAd?.dispose();
    AdMobService.disposeInterstitialAd();
    _iapService.dispose();
    _positionSub?.cancel();
    _audioService.dispose();
    super.dispose();
  }

  Future<void> _loadTracks() async {
    final loaded = await _api.fetchTracks();
    if (!mounted) return;
    setState(() {
      _tracks = loaded;
      _currentTrack = loaded.first;
    });
  }

  Future<void> _loadRecommendations() async {
    final recs = await _api.fetchRecommendations(_authToken);
    if (!mounted || recs.isEmpty) return;
    setState(() => _recommendedTracks = recs);
  }

  Future<void> _runSearch(String query) async {
    setState(() => _searchQuery = query);
    final trimmed = query.trim();
    if (trimmed.isEmpty) {
      setState(() => _searchResults = []);
      return;
    }
    final server = await _api.searchTracks(trimmed);
    if (!mounted || _searchQuery != query) return;
    if (server.isNotEmpty) {
      setState(() => _searchResults = server);
    } else {
      final q = trimmed.toLowerCase();
      setState(() {
        _searchResults = _tracks
            .where((t) =>
                t.title.toLowerCase().contains(q) ||
                t.artist.toLowerCase().contains(q) ||
                t.genre.toLowerCase().contains(q))
            .toList();
      });
    }
  }

  Future<void> _playTrack(Track track) async {
    final requestSeq = ++_playRequestSeq;
    _playSessionToken = null;
    _creditedTrackId = null;
    final adExempt = _user.isAdExempt(_adConfig);
    setState(() {
      _currentTrack = track;
      _isPlaying = true;
      if (!adExempt && _adConfig.interstitialMode != 'off') {
        _showAdBanner = true;
        _playCountSinceInterstitial += 1;
      }
    });
    _api.startPlaySession(track.id, _authToken).then((token) {
      if (mounted && requestSeq == _playRequestSeq && token != null) {
        _playSessionToken = token;
      }
    });
    _api.recordPlay(
      trackId: track.id,
      listenedSec: 0,
      jwt: _authToken,
    );
    if (!adExempt &&
        _adConfig.interstitialMode != 'off' &&
        _playCountSinceInterstitial >= _adConfig.interstitialIntervalTracks) {
      _playCountSinceInterstitial = 0;
      if (_adConfig.interstitialMode == 'rewarded_prompt') {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('광고 보고 +${_adConfig.rewardedAdFp} FP 받으시겠어요?'),
            action: SnackBarAction(
              label: '보기',
              onPressed: _skipAdAndReward,
            ),
          ),
        );
      } else {
        _adStartedAt = DateTime.now();
        _adSessionToken = null;
        _api.startAdSession(adType: 'interstitial', jwt: _authToken).then((t) {
          if (mounted) _adSessionToken = t;
        });
        AdMobService.showInterstitialAd(
          onAdCompleted: () => _grantAdReward(
            adType: 'interstitial',
            rewardFp: _adConfig.interstitialAdFp,
          ),
        );
      }
    }
    final urls = await _api.getPlaybackUrls(track.id);
    if (!mounted || requestSeq != _playRequestSeq) return;
    final signedAudioUrl = urls?['audioUrl'] ?? urls?['videoUrl'];
    final signedVideoUrl = urls?['videoUrl'];
    if (signedAudioUrl != null && signedAudioUrl.isNotEmpty) {
      final playable = Track(
        id: track.id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        genre: track.genre,
        durationSec: track.durationSec,
        isAiGenerated: track.isAiGenerated,
        aiTool: track.aiTool,
        aiPrompt: track.aiPrompt,
        audioUrl: signedAudioUrl,
        videoUrl: signedVideoUrl,
        thumbnailUrl: track.thumbnailUrl,
        audioKey: track.audioKey,
        videoKey: track.videoKey,
        thumbnailKey: track.thumbnailKey,
        rootMidi: track.rootMidi,
        lyrics: track.lyrics,
        accentColor: track.accentColor,
        secondaryColor: track.secondaryColor,
      );
      if (mounted) {
        setState(() => _currentTrack = playable);
      }
      await _audioService.playTrack(playable);
      return;
    }
    await _audioService.playTrack(track);
  }

  void _playNext() {
    final idx = _tracks.indexWhere((t) => t.id == _currentTrack.id);
    final next = _tracks[(idx + 1) % _tracks.length];
    _playTrack(next);
  }

  void _playPrev() {
    final idx = _tracks.indexWhere((t) => t.id == _currentTrack.id);
    final prev = _tracks[(idx - 1 + _tracks.length) % _tracks.length];
    _playTrack(prev);
  }

  void _openExpandedPlayer() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => ExpandedPlayerSheet(
        track: _currentTrack,
        queue: _tracks,
        audioService: _audioService,
        onSelectTrack: (t) => _playTrack(t),
        onNext: _playNext,
        onPrev: _playPrev,
        onTip10Fp: () async {
          if (_authToken == null) {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(content: Text('로그인 후 후원할 수 있습니다.')),
            );
            return;
          }
          if (_user.foxPoints < 10) {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(content: Text('FP가 부족합니다.')),
            );
            return;
          }
          final result = await _api.tipTrack(_currentTrack.id, 10, _authToken!);
          if (!mounted) return;
          final updatedUser = result?['user'] as Map<String, dynamic>?;
          if (updatedUser != null) {
            setState(() {
              _user = _user.copyWith(
                foxPoints: (updatedUser['fox_points'] as num?)?.toInt() ??
                    (_user.foxPoints - 10),
              );
            });
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(content: Text('"${_currentTrack.title}" 크리에이터에게 +10 FP 후원 완료!')),
            );
          } else {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(content: Text('후원 처리에 실패했습니다. 잠시 후 다시 시도해주세요.')),
            );
          }
        },
        authToken: _authToken,
        initialLiked: _likedTrackIds.contains(_currentTrack.id),
        onToggleLike: (liked) {
          setState(() {
            if (liked) {
              _likedTrackIds.add(_currentTrack.id);
            } else {
              _likedTrackIds.remove(_currentTrack.id);
            }
          });
          if (_authToken != null) {
            _api.setTrackLike(_currentTrack.id, liked, _authToken!);
          }
        },
        onBlockCreator: (artist) {
          setState(() => _blockedArtists.add(artist));
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('"$artist" 아티스트가 차단되었습니다.')),
          );
        },
      ),
    );
  }

  Future<void> _skipAdAndReward() async {
    _adStartedAt = DateTime.now();
    _adSessionToken = await _api.startAdSession(
      adType: 'rewarded',
      jwt: _authToken,
    );
    AdMobService.showRewardedAd(
      onRewardEarned: () => _grantAdReward(
        adType: 'rewarded',
        rewardFp: _adConfig.rewardedAdFp,
      ),
      onFallbackComplete: () => _grantAdReward(
        adType: 'rewarded',
        rewardFp: _adConfig.rewardedAdFp,
      ),
    );
  }

  Future<void> _grantAdReward({
    String adType = 'rewarded',
    int? rewardFp,
  }) async {
    final watchedSec = _adStartedAt != null
        ? DateTime.now().difference(_adStartedAt!).inSeconds
        : (adType == 'interstitial' ? 1 : 5);
    final res = await _api.completeAd(
      _currentTrack.id,
      adType: adType,
      watchedSec: watchedSec,
      adSessionToken: _adSessionToken,
      jwt: _authToken,
    );
    _adSessionToken = null;
    if (!mounted) return;
    setState(() => _showAdBanner = false);
    final updatedUser = res?['user'] as Map<String, dynamic>?;
    if (updatedUser != null) {
      _syncUserFromApi(updatedUser);
      final fp = (res?['reward_fp'] as num?)?.toInt() ??
          rewardFp ??
          _adConfig.rewardedAdFp;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('광고 시청 완료! +$fp FP 청취 리워드 적립')),
      );
    } else if (_authToken != null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('광고 시청 조건을 충족하지 못했거나 쿨다운 중입니다.')),
      );
    }
  }

  void _openMembershipSheet() {
    final isPremium = _user.tier == MembershipTier.premium;
    final isTrialActive =
        _user.trialEndsAt != null && _user.trialEndsAt!.isAfter(DateTime.now());

    showModalBottomSheet(
      context: context,
      backgroundColor: const Color(0xFF181818),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(Icons.workspace_premium, color: Color(0xFFFF4E45)),
                const SizedBox(width: 8),
                const Text(
                  'MusicFox 멤버십',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                ),
                const Spacer(),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: isPremium
                        ? const Color(0xFFFF4E45)
                        : Colors.white12,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(
                    isPremium
                        ? 'Premium 이용 중'
                        : isTrialActive
                            ? '무료 체험 중'
                            : '무료 회원',
                    style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            if (isPremium) ...[
              const Text(
                '결제된 MusicFox Premium 구독이 활성화되어 있습니다. 모든 광고가 제거됩니다.',
                style: TextStyle(color: Colors.white70, fontSize: 13),
              ),
              const SizedBox(height: 16),
              SizedBox(
                width: double.infinity,
                child: OutlinedButton(
                  onPressed: () async {
                    Navigator.pop(ctx);
                    await _api.updateMembership(
                      MembershipTier.free,
                      jwt: _authToken,
                    );
                    if (!mounted) return;
                    setState(() {
                      _user = _user.copyWith(tier: MembershipTier.free);
                    });
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text('무료 회원으로 전환되었습니다.')),
                    );
                  },
                  child: const Text('무료 회원으로 전환'),
                ),
              ),
            ] else ...[
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.05),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: Colors.white12),
                ),
                child: const Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'MusicFox Premium (₩9,900 / 월)',
                      style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                    ),
                    SizedBox(height: 6),
                    Text(
                      '• 모든 광고 완전 제거\n• 구독료 70% 크리에이터 수익 풀 배분\n• 고음질 스트리밍 & 크리에이터 부스트',
                      style: TextStyle(color: Colors.white70, fontSize: 12, height: 1.5),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFFFF4E45),
                    foregroundColor: Colors.white,
                  ),
                  onPressed: () async {
                    Navigator.pop(ctx);
                    if (_authToken == null) {
                      _openLoginSheet();
                      return;
                    }
                    final err = await _iapService.buyPremium();
                    if (err != null && mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(content: Text(err)),
                      );
                    }
                  },
                  icon: const Icon(Icons.lock_open_rounded, size: 18),
                  label: Text(
                    _authToken == null
                        ? '로그인 후 Premium 결제하기'
                        : Platform.isIOS
                            ? 'App Store로 Premium 결제 (₩9,900/월)'
                            : 'Google Play로 Premium 결제 (₩9,900/월)',
                  ),
                ),
              ),
              const SizedBox(height: 8),
              TextButton(
                onPressed: () async {
                  Navigator.pop(ctx);
                  if (_authToken == null) {
                    _openLoginSheet();
                    return;
                  }
                  final err = await _iapService.restorePurchases();
                  if (err != null && mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(content: Text(err)),
                    );
                  }
                },
                child: const Text(
                  '이전 구독 구매 내역 복원',
                  style: TextStyle(color: Color(0xFFAAAAAA), fontSize: 12),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  void _syncUserFromApi(Map<String, dynamic>? userMap) {
    if (userMap == null) return;
    setState(() {
      _user = UserAccount(
        displayName: userMap['display_name']?.toString() ?? _user.displayName,
        avatarUrl: userMap['avatar_url']?.toString(),
        tier: userMap['membership_tier'] == 'premium'
            ? MembershipTier.premium
            : MembershipTier.free,
        foxPoints: (userMap['fox_points'] as num?)?.toInt() ?? _user.foxPoints,
        adViewsCount:
            (userMap['ad_views_count'] as num?)?.toInt() ?? _user.adViewsCount,
        creatorEarningsWon:
            (userMap['creator_earnings_won'] as num?)?.toInt() ??
                _user.creatorEarningsWon,
        emailVerified: userMap['email_verified'] == true,
        role: userMap['role']?.toString() ?? _user.role,
        createdAt: userMap['created_at'] != null
            ? DateTime.tryParse(userMap['created_at'].toString())
            : _user.createdAt,
        trialEndsAt: userMap['trial_ends_at'] != null
            ? DateTime.tryParse(userMap['trial_ends_at'].toString())
            : _user.trialEndsAt,
      );
    });
  }

  Future<void> _pickAndUploadAvatar() async {
    if (_authToken == null) return;
    final picker = ImagePicker();
    final picked = await picker.pickImage(
      source: ImageSource.gallery,
      maxWidth: 1024,
      imageQuality: 85,
    );
    if (picked == null) return;

    final bytes = await picked.readAsBytes();
    final lower = picked.path.toLowerCase();
    final contentType = lower.endsWith('.png')
        ? 'image/png'
        : lower.endsWith('.webp')
            ? 'image/webp'
            : lower.endsWith('.gif')
                ? 'image/gif'
                : 'image/jpeg';

    final updated = await _api.uploadAvatar(
      bytes: bytes,
      contentType: contentType,
      jwt: _authToken!,
    );
    if (!mounted) return;
    if (updated != null) {
      _syncUserFromApi(updated);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('프로필 이미지가 변경되었습니다!')),
      );
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('프로필 이미지 업로드에 실패했습니다.')),
      );
    }
  }

  Future<void> _resetAvatar() async {
    if (_authToken == null) return;
    final updated = await _api.deleteAvatar(_authToken!);
    if (!mounted) return;
    if (updated != null) {
      _syncUserFromApi(updated);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('프로필 이미지가 초기화되었습니다.')),
      );
    }
  }

  Future<void> _openEmailVerificationDialog() async {
    final token = _authToken;
    if (token == null || token.isEmpty) return;
    final reqRes = await _api.requestEmailVerification(token);
    if (!mounted) return;
    if (reqRes == null || reqRes['ok'] != true) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('인증 코드 발송에 실패했습니다. 잠시 후 다시 시도해 주세요.')),
      );
      return;
    }
    if (reqRes['already_verified'] == true) {
      setState(() => _user = _user.copyWith(emailVerified: true));
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('이미 이메일 인증이 완료된 계정입니다.')),
      );
      return;
    }

    final codeCtrl = TextEditingController();
    final devCode = reqRes['dev_code']?.toString();
    bool submitting = false;

    await showDialog<void>(
      context: context,
      builder: (dCtx) => StatefulBuilder(
        builder: (dCtx, setDState) => AlertDialog(
          backgroundColor: const Color(0xFF1A1A1A),
          title: const Text('이메일 인증', style: TextStyle(color: Colors.white, fontSize: 16)),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                devCode != null
                    ? '인증 코드가 발급되었습니다 (개발 코드: $devCode)'
                    : '이메일로 발송된 6자리 인증 코드를 입력해 주세요.',
                style: const TextStyle(color: Colors.white70, fontSize: 12),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: codeCtrl,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(
                  hintText: '6자리 코드',
                  border: OutlineInputBorder(),
                ),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: submitting ? null : () => Navigator.pop(dCtx),
              child: const Text('취소'),
            ),
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFFFF4E45),
                foregroundColor: Colors.white,
              ),
              onPressed: submitting
                  ? null
                  : () async {
                      final code = codeCtrl.text.trim();
                      if (code.isEmpty) return;
                      setDState(() => submitting = true);
                      final res = await _api.verifyEmail(token, code);
                      if (!dCtx.mounted) return;
                      if (res != null && res['ok'] == true) {
                        setState(() => _user = _user.copyWith(emailVerified: true));
                        Navigator.pop(dCtx);
                        if (mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(content: Text('이메일 인증이 완료되었습니다!')),
                          );
                        }
                      } else {
                        setDState(() => submitting = false);
                        if (mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(content: Text('인증 코드가 올바르지 않거나 만료되었습니다.')),
                          );
                        }
                      }
                    },
              child: Text(submitting ? '확인 중...' : '인증 확인'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _openPasswordResetDialog() async {
    final emailCtrl = TextEditingController();
    final codeCtrl = TextEditingController();
    final passCtrl = TextEditingController();
    bool codeSent = false;
    bool submitting = false;
    String? info;

    await showDialog<void>(
      context: context,
      builder: (dCtx) => StatefulBuilder(
        builder: (dCtx, setDState) => AlertDialog(
          backgroundColor: const Color(0xFF1A1A1A),
          title: const Text('비밀번호 재설정', style: TextStyle(color: Colors.white, fontSize: 16)),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              TextField(
                controller: emailCtrl,
                enabled: !codeSent,
                keyboardType: TextInputType.emailAddress,
                decoration: const InputDecoration(
                  labelText: '가입 이메일',
                  border: OutlineInputBorder(),
                ),
              ),
              if (codeSent) ...[
                const SizedBox(height: 10),
                TextField(
                  controller: codeCtrl,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    labelText: '6자리 재설정 코드',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: passCtrl,
                  obscureText: true,
                  decoration: const InputDecoration(
                    labelText: '새 비밀번호 (6자 이상)',
                    border: OutlineInputBorder(),
                  ),
                ),
              ],
              if (info != null) ...[
                const SizedBox(height: 8),
                Text(info!, style: const TextStyle(color: Colors.greenAccent, fontSize: 12)),
              ],
            ],
          ),
          actions: [
            TextButton(
              onPressed: submitting ? null : () => Navigator.pop(dCtx),
              child: const Text('취소'),
            ),
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFFFF4E45),
                foregroundColor: Colors.white,
              ),
              onPressed: submitting
                  ? null
                  : () async {
                      final email = emailCtrl.text.trim();
                      if (email.isEmpty) return;
                      setDState(() => submitting = true);
                      if (!codeSent) {
                        final res = await _api.forgotPassword(email);
                        if (!dCtx.mounted) return;
                        setDState(() {
                          submitting = false;
                          if (res != null && res['ok'] == true) {
                            codeSent = true;
                            final devCode = res['dev_code']?.toString();
                            info = devCode != null
                                ? '재설정 코드 발급됨 (개발 코드: $devCode)'
                                : '이메일로 6자리 재설정 코드를 발송했습니다.';
                          } else {
                            info = '요청에 실패했습니다. 이메일을 확인해 주세요.';
                          }
                        });
                      } else {
                        final ok = await _api.resetPassword(
                          email: email,
                          code: codeCtrl.text.trim(),
                          newPassword: passCtrl.text,
                        );
                        if (!dCtx.mounted) return;
                        if (ok) {
                          Navigator.pop(dCtx);
                          if (mounted) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text('비밀번호가 변경되었습니다.')),
                            );
                          }
                        } else {
                          setDState(() {
                            submitting = false;
                            info = '코드가 올바르지 않거나 비밀번호가 6자 미만입니다.';
                          });
                        }
                      }
                    },
              child: Text(
                submitting
                    ? '처리 중...'
                    : codeSent
                        ? '비밀번호 변경'
                        : '코드 받기',
              ),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _signInWithGoogle() async {
    try {
      final account = await GoogleSignIn(scopes: ['email', 'profile']).signIn();
      if (account == null) return;
      final auth = await account.authentication;
      final idToken = auth.idToken;
      if (idToken == null || idToken.isEmpty) {
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Google ID 토큰을 가져오지 못했습니다. OAuth 설정을 확인해 주세요.')),
        );
        return;
      }
      final res = await _api.loginWithGoogle(idToken);
      final token = res?['token']?.toString();
      if (res == null || token == null || token.isEmpty) {
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('서버 로그인 검증에 실패했습니다. 잠시 후 다시 시도해 주세요.')),
        );
        return;
      }
      await _saveAuthToken(token);
      if (!mounted) return;
      setState(() => _authToken = token);
      _syncUserFromApi(res['user'] as Map<String, dynamic>?);
      Navigator.pop(context);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('${account.displayName ?? "Google"} 로그인 완료!')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Google 로그인 오류: $e')),
      );
    }
  }

  Future<void> _signInWithApple() async {
    try {
      final cred = await SignInWithApple.getAppleIDCredential(
        scopes: [
          AppleIDAuthorizationScopes.email,
          AppleIDAuthorizationScopes.fullName,
        ],
      );
      final idToken = cred.identityToken;
      if (idToken == null || idToken.isEmpty) {
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Apple 인증 토큰을 가져오지 못했습니다.')),
        );
        return;
      }
      final res = await _api.loginWithApple(
        idToken,
        displayName: cred.givenName,
      );
      final token = res?['token']?.toString();
      if (res == null || token == null || token.isEmpty) {
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('서버 Apple 로그인 검증에 실패했습니다.')),
        );
        return;
      }
      await _saveAuthToken(token);
      if (!mounted) return;
      setState(() => _authToken = token);
      _syncUserFromApi(res['user'] as Map<String, dynamic>?);
      Navigator.pop(context);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('${cred.givenName ?? "Apple"} 로그인 완료!')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Apple 로그인 오류: $e')),
      );
    }
  }

  void _openLegalPage(bool isPrivacy) {
    final title = isPrivacy ? 'MusicFox 개인정보처리방침' : 'MusicFox 서비스 이용약관';
    final sections = isPrivacy
        ? const [
            (
              '1. 수집하는 개인정보 항목',
              'MusicFox(musicfox.live)는 회원가입, 소셜 로그인(Google/Apple), 크리에이터 수익 정산 및 청취 리워드(FP) 제공을 위해 이메일, 닉네임, 프로필 이미지, 인증 식별자(sub)를 수집합니다.'
            ),
            (
              '2. 개인정보의 이용 목적',
              'AI 음악 및 오리지널 음악·뮤직비디오 업로드 관리, 광고 수익 20% 청취자 배분 및 크리에이터 Day-1 수익 정산, 부정 이용 방지(Anti-Fraud), 고객 문의 응대에 사용됩니다.'
            ),
            (
              '3. 계정 탈퇴 및 개인정보 파기',
              '이용자는 언제든지 웹 또는 앱 내 내 계정 → 계정 탈퇴를 통해 즉시 계정을 삭제할 수 있으며, 삭제 시 회원 데이터는 지체 없이 파기됩니다.'
            ),
            (
              '4. 문의처',
              '개인정보 보호 책임자 이메일: sironge@naver.com\n웹사이트: https://musicfox.live/privacy'
            ),
          ]
        : const [
            (
              '1. 서비스 목적',
              'MusicFox는 AI 음악 및 오리지널 음악·뮤직비디오 크리에이터가 자신의 작품을 공유하고, 구독자 수 제한 없이 Day-1 즉시 수익화(광고·구독 풀·프롬프트 로열티)를 경험할 수 있는 음악 스트리밍 플랫폼입니다.'
            ),
            (
              '2. 저작권 및 콘텐츠 정책',
              '크리에이터는 타인의 저작권을 침해하지 않는 적법한 AI 생성 또는 오리지널 음원·영상만 업로드해야 합니다. 불법·유해 콘텐츠나 저작권 침해 신고가 접수될 경우 운영정책에 따라 즉시 차단·삭제될 수 있습니다.'
            ),
            (
              '3. 멤버십 및 수익 배분',
              '무료 회원은 광고가 노출되며 로그인 시 광고 수익의 일부가 Fox Point(FP)로 적립됩니다. MusicFox Premium 결제가 완료된 회원은 광고 없이 서비스를 이용할 수 있습니다.\n웹사이트: https://musicfox.live/terms'
            ),
          ];

    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (pageCtx) => Scaffold(
          appBar: AppBar(
            backgroundColor: const Color(0xFF030303),
            title: Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
          ),
          body: ListView.separated(
            padding: const EdgeInsets.all(20),
            itemCount: sections.length,
            separatorBuilder: (_, __) => const SizedBox(height: 16),
            itemBuilder: (_, idx) {
              final (heading, body) = sections[idx];
              return Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: const Color(0xFF141414),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: Colors.white12),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      heading,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFFFF6B63),
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      body,
                      style: const TextStyle(
                        fontSize: 13,
                        height: 1.6,
                        color: Colors.white70,
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
        ),
      ),
    );
  }

  void _openLoginSheet() {
    showModalBottomSheet(
      context: context,
      backgroundColor: const Color(0xFF181818),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (_authToken != null) ...[
              Row(
                children: [
                  GestureDetector(
                    onTap: () {
                      Navigator.pop(ctx);
                      _pickAndUploadAvatar();
                    },
                    child: CircleAvatar(
                      radius: 28,
                      backgroundColor: const Color(0xFFFF4E45),
                      backgroundImage: _user.avatarUrl != null
                          ? NetworkImage(_user.avatarUrl!)
                          : null,
                      child: _user.avatarUrl == null
                          ? Text(
                              _user.displayName.isNotEmpty
                                  ? _user.displayName.substring(0, 1).toUpperCase()
                                  : 'M',
                              style: const TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.bold,
                                fontSize: 18,
                              ),
                            )
                          : null,
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          _user.displayName,
                          style: const TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '${_user.tier == MembershipTier.premium ? "Premium" : "무료 회원"} • ${_user.foxPoints} FP',
                          style: const TextStyle(color: Colors.white60, fontSize: 12),
                        ),
                        const SizedBox(height: 4),
                        Wrap(
                          spacing: 8,
                          children: [
                            TextButton.icon(
                              onPressed: () {
                                Navigator.pop(ctx);
                                _pickAndUploadAvatar();
                              },
                              icon: const Icon(Icons.photo_camera, size: 16),
                              label: const Text('프로필 이미지 변경'),
                              style: TextButton.styleFrom(
                                padding: const EdgeInsets.symmetric(horizontal: 8),
                                visualDensity: VisualDensity.compact,
                              ),
                            ),
                            if (_user.avatarUrl != null)
                              TextButton(
                                onPressed: () {
                                  Navigator.pop(ctx);
                                  _resetAvatar();
                                },
                                style: TextButton.styleFrom(
                                  padding: const EdgeInsets.symmetric(horizontal: 8),
                                  visualDensity: VisualDensity.compact,
                                ),
                                child: const Text(
                                  '초기화',
                                  style: TextStyle(color: Colors.white60),
                                ),
                              ),
                            if (_user.emailVerified)
                              const Chip(
                                label: Text(
                                  '이메일 인증됨',
                                  style: TextStyle(fontSize: 11, color: Colors.greenAccent),
                                ),
                                backgroundColor: Color(0xFF1B3B2B),
                                visualDensity: VisualDensity.compact,
                              )
                            else if (_authToken != null)
                              TextButton.icon(
                                onPressed: () {
                                  Navigator.pop(ctx);
                                  _openEmailVerificationDialog();
                                },
                                icon: const Icon(Icons.mark_email_unread_outlined, size: 16),
                                label: const Text('이메일 인증'),
                                style: TextButton.styleFrom(
                                  padding: const EdgeInsets.symmetric(horizontal: 8),
                                  visualDensity: VisualDensity.compact,
                                ),
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const Divider(height: 24, color: Colors.white12),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: () {
                        Navigator.pop(ctx);
                        _openMembershipSheet();
                      },
                      child: const Text('멤버십 관리'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: OutlinedButton(
                      onPressed: () {
                        Navigator.pop(ctx);
                        _logout();
                      },
                      child: const Text('로그아웃'),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
            ] else ...[
              const Text(
                'MusicFox 소셜 로그인',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 16),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Colors.white,
                    foregroundColor: Colors.black,
                  ),
                  onPressed: _signInWithGoogle,
                  icon: const Icon(Icons.g_mobiledata, size: 24),
                  label: const Text('Google로 계속하기'),
                ),
              ),
              const SizedBox(height: 10),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Colors.black,
                    foregroundColor: Colors.white,
                    side: const BorderSide(color: Colors.white24),
                  ),
                  onPressed: _signInWithApple,
                  icon: const Icon(Icons.apple, size: 20),
                  label: const Text('Apple로 계속하기'),
                ),
              ),
              const SizedBox(height: 8),
              Center(
                child: TextButton(
                  onPressed: () {
                    Navigator.pop(ctx);
                    _openPasswordResetDialog();
                  },
                  child: const Text(
                    '이메일 계정의 비밀번호를 잊으셨나요?',
                    style: TextStyle(fontSize: 12, color: Colors.white70),
                  ),
                ),
              ),
              const SizedBox(height: 6),
            ],
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                TextButton(
                  onPressed: () {
                    Navigator.pop(ctx);
                    _openLegalPage(true);
                  },
                  child: const Text('개인정보처리방침', style: TextStyle(fontSize: 12, color: Colors.white60)),
                ),
                TextButton(
                  onPressed: () {
                    Navigator.pop(ctx);
                    _openLegalPage(false);
                  },
                  child: const Text('이용약관', style: TextStyle(fontSize: 12, color: Colors.white60)),
                ),
                if (_authToken != null)
                  TextButton(
                    onPressed: () {
                      Navigator.pop(ctx);
                      showDialog(
                        context: context,
                        builder: (dCtx) => AlertDialog(
                          backgroundColor: const Color(0xFF1E1E1E),
                          title: const Text('계정 삭제(탈퇴)'),
                          content: const Text('계정을 삭제하면 모든 회원 데이터와 포인트가 즉시 파기됩니다. 계속하시겠습니까?'),
                          actions: [
                            TextButton(
                              onPressed: () => Navigator.pop(dCtx),
                              child: const Text('취소'),
                            ),
                            TextButton(
                              onPressed: () {
                                Navigator.pop(dCtx);
                                final token = _authToken;
                                if (token != null) {
                                  _api.deleteAccount(token);
                                }
                                _saveAuthToken(null);
                                setState(() {
                                  _authToken = null;
                                  _user = const UserAccount(
                                    displayName: '게스트',
                                    tier: MembershipTier.free,
                                    foxPoints: 0,
                                    adViewsCount: 0,
                                    creatorEarningsWon: 0,
                                  );
                                });
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(content: Text('계정이 삭제되었습니다.')),
                                );
                              },
                              child: const Text('삭제', style: TextStyle(color: Color(0xFFFF4E45))),
                            ),
                          ],
                        ),
                      );
                    },
                    child: const Text('계정 탈퇴', style: TextStyle(fontSize: 12, color: Color(0xFFFF6B63))),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  void _openUploadSheet() {
    if (_authToken == null || _authToken!.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('음악 및 뮤직비디오를 올리려면 먼저 로그인해 주세요.')),
      );
      _openLoginSheet();
      return;
    }
    final titleCtrl = TextEditingController();
    final promptCtrl = TextEditingController();
    bool isAiGenerated = true;
    String selectedTool = 'Suno v4';
    PlatformFile? pickedAudio;
    PlatformFile? pickedVideo;
    XFile? pickedThumbnail;
    bool uploading = false;

    String guessMime(String name, String fallback) {
      final lower = name.toLowerCase();
      if (lower.endsWith('.mp3')) return 'audio/mpeg';
      if (lower.endsWith('.wav')) return 'audio/wav';
      if (lower.endsWith('.m4a') || lower.endsWith('.aac')) return 'audio/mp4';
      if (lower.endsWith('.flac')) return 'audio/flac';
      if (lower.endsWith('.ogg')) return 'audio/ogg';
      if (lower.endsWith('.mp4')) return 'video/mp4';
      if (lower.endsWith('.mov')) return 'video/quicktime';
      if (lower.endsWith('.webm')) return 'video/webm';
      return fallback;
    }

    Future<List<int>?> readPickedBytes(PlatformFile f) async {
      if (f.bytes != null) return f.bytes;
      if (f.path != null) return File(f.path!).readAsBytes();
      return null;
    }

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: const Color(0xFF181818),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => Padding(
          padding: EdgeInsets.only(
            left: 20,
            right: 20,
            top: 20,
            bottom: MediaQuery.of(ctx).viewInsets.bottom + 24,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                '음악 & 뮤직비디오 올리기',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                children: [
                  ChoiceChip(
                    label: const Text('AI 음악 / AI MV'),
                    selected: isAiGenerated,
                    onSelected: (_) => setSheetState(() {
                      isAiGenerated = true;
                      selectedTool = 'Suno v4';
                    }),
                  ),
                  ChoiceChip(
                    label: const Text('일반 음악 / 뮤직비디오'),
                    selected: !isAiGenerated,
                    onSelected: (_) => setSheetState(() {
                      isAiGenerated = false;
                      selectedTool = '오리지널 / 일반 음악';
                    }),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: uploading
                          ? null
                          : () async {
                              final res = await FilePicker.platform.pickFiles(
                                type: FileType.custom,
                                allowedExtensions: ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg'],
                              );
                              if (res != null && res.files.isNotEmpty) {
                                setSheetState(() {
                                  pickedAudio = res.files.first;
                                  if (titleCtrl.text.trim().isEmpty) {
                                    titleCtrl.text = pickedAudio!.name.replaceAll(RegExp(r'\.[^.]+$'), '');
                                  }
                                });
                              }
                            },
                      icon: const Icon(Icons.audiotrack, size: 16),
                      label: Text(
                        pickedAudio != null ? pickedAudio!.name : '오디오 (MP3/WAV)',
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 12),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: uploading
                          ? null
                          : () async {
                              final res = await FilePicker.platform.pickFiles(
                                type: FileType.custom,
                                allowedExtensions: ['mp4', 'mov', 'webm'],
                              );
                              if (res != null && res.files.isNotEmpty) {
                                setSheetState(() {
                                  pickedVideo = res.files.first;
                                  if (titleCtrl.text.trim().isEmpty) {
                                    titleCtrl.text = pickedVideo!.name.replaceAll(RegExp(r'\.[^.]+$'), '');
                                  }
                                });
                              }
                            },
                      icon: const Icon(Icons.video_file_outlined, size: 16),
                      label: Text(
                        pickedVideo != null ? pickedVideo!.name : '뮤직비디오 (MP4)',
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 12),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              SizedBox(
                width: double.infinity,
                child: OutlinedButton.icon(
                  onPressed: uploading
                      ? null
                      : () async {
                          final img = await ImagePicker().pickImage(
                            source: ImageSource.gallery,
                            maxWidth: 1280,
                            imageQuality: 85,
                          );
                          if (img != null) {
                            setSheetState(() => pickedThumbnail = img);
                          }
                        },
                  icon: const Icon(Icons.image_outlined, size: 16),
                  label: Text(
                    pickedThumbnail != null
                        ? '썸네일 선택됨: ${pickedThumbnail!.name}'
                        : '직접 만든 썸네일 올리기 (선택)',
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 12),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: titleCtrl,
                decoration: const InputDecoration(
                  labelText: '곡 제목',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: promptCtrl,
                decoration: InputDecoration(
                  labelText: isAiGenerated
                      ? 'AI 프롬프트 (자랑하기)'
                      : '곡 소개 / 뮤직비디오 노트',
                  border: const OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 16),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFFFF4E45),
                    foregroundColor: Colors.white,
                  ),
                  onPressed: uploading
                      ? null
                      : () async {
                          if (titleCtrl.text.trim().isEmpty) return;
                          setSheetState(() => uploading = true);
                          String? audioKey;
                          String? videoKey;
                          String? thumbnailKey;
                          try {
                            if (_authToken != null && pickedAudio != null) {
                              final bytes = await readPickedBytes(pickedAudio!);
                              if (bytes != null) {
                                audioKey = await _api.uploadMediaBytes(
                                  fileName: pickedAudio!.name,
                                  contentType: guessMime(pickedAudio!.name, 'audio/mpeg'),
                                  mediaKind: 'audio',
                                  bytes: bytes,
                                  jwt: _authToken!,
                                );
                              }
                            }
                            if (_authToken != null && pickedVideo != null) {
                              final bytes = await readPickedBytes(pickedVideo!);
                              if (bytes != null) {
                                videoKey = await _api.uploadMediaBytes(
                                  fileName: pickedVideo!.name,
                                  contentType: guessMime(pickedVideo!.name, 'video/mp4'),
                                  mediaKind: 'video',
                                  bytes: bytes,
                                  jwt: _authToken!,
                                );
                              }
                            }
                            if (_authToken != null && pickedThumbnail != null) {
                              final bytes = await pickedThumbnail!.readAsBytes();
                              thumbnailKey = await _api.uploadMediaBytes(
                                fileName: pickedThumbnail!.name,
                                contentType: guessMime(pickedThumbnail!.name, 'image/jpeg'),
                                mediaKind: 'thumbnail',
                                bytes: bytes,
                                jwt: _authToken!,
                              );
                            }
                          } finally {
                            if (ctx.mounted) setSheetState(() => uploading = false);
                          }

                          final createdTitle = titleCtrl.text.trim();
                          final createdPrompt = promptCtrl.text.trim();
                          final apiCreated = await _api.createTrack(
                            title: createdTitle,
                            artist: _user.displayName,
                            genre: '신스팝',
                            isAiGenerated: isAiGenerated,
                            aiTool: selectedTool,
                            aiPrompt: createdPrompt,
                            audioKey: audioKey,
                            videoKey: videoKey,
                            thumbnailKey: thumbnailKey,
                            jwt: _authToken,
                          );
                          final created = apiCreated ??
                              Track(
                                id: 'trk-mobile-${DateTime.now().millisecondsSinceEpoch}',
                                title: createdTitle,
                                artist: _user.displayName,
                                album: pickedVideo != null && pickedAudio == null
                                    ? 'Music Video'
                                    : isAiGenerated
                                        ? 'AI Creator Single'
                                        : 'Original Single',
                                genre: '신스팝',
                                durationSec: 185,
                                isAiGenerated: isAiGenerated,
                                aiTool: selectedTool,
                                aiPrompt: createdPrompt,
                                audioUrl: pickedAudio?.path,
                                videoUrl: pickedVideo?.path,
                                audioKey: audioKey,
                                videoKey: videoKey,
                                thumbnailKey: thumbnailKey,
                                accentColor: const Color(0xFFFF4E45),
                                secondaryColor: const Color(0xFF2B1055),
                              );
                          if (!mounted) return;
                          if (apiCreated != null) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              SnackBar(
                                content: Text(
                                  '"${apiCreated.title}" 비공개 등록 완료! 관리자 검수 승인 후 공개됩니다.',
                                ),
                              ),
                            );
                          }
                          setState(() {
                            _tracks = [created, ..._tracks];
                            _currentTrack = created;
                            _isPlaying = true;
                          });
                          _playTrack(created);
                          if (ctx.mounted) Navigator.pop(ctx);
                        },
                  child: Text(uploading ? 'R2 업로드 중...' : '업로드 (검수 후 공개)'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        backgroundColor: const Color(0xFF030303),
        title: const Row(
          children: [
            CircleAvatar(
              radius: 13,
              backgroundColor: Color(0xFFFF0000),
              child: Icon(Icons.play_arrow, color: Colors.white, size: 17),
            ),
            SizedBox(width: 8),
            Text('MusicFox', style: TextStyle(fontWeight: FontWeight.bold)),
          ],
        ),
        actions: [
          IconButton(
            onPressed: _openLoginSheet,
            icon: _authToken != null && _user.avatarUrl != null
                ? CircleAvatar(
                    radius: 13,
                    backgroundImage: NetworkImage(_user.avatarUrl!),
                  )
                : const Icon(Icons.account_circle_outlined, color: Colors.white),
            tooltip: '프로필 / 로그인',
          ),
          IconButton(
            onPressed: _openUploadSheet,
            icon: const Icon(Icons.upload_rounded, color: Color(0xFFFF4E45)),
            tooltip: 'AI 음악 올리기',
          ),
          TextButton.icon(
            onPressed: _openMembershipSheet,
            icon: Icon(
              Icons.workspace_premium,
              size: 16,
              color: _user.tier == MembershipTier.premium
                  ? const Color(0xFFFF4E45)
                  : Colors.white70,
            ),
            label: Text(
              _user.tier == MembershipTier.premium ? 'Premium' : '무료',
              style: const TextStyle(color: Colors.white, fontSize: 12),
            ),
          ),
        ],
      ),
      body: Column(
        children: [
          Expanded(
            child: _tabIndex == 4
                ? _buildStudioView()
                : _tabIndex == 3
                    ? _buildLibraryView()
                    : _tabIndex == 2
                        ? _buildExploreView()
                        : _tabIndex == 1
                            ? _buildSamplesView()
                            : _buildHomeView(),
          ),
          if (_isBannerLoaded && _bannerAd != null && _user.tier == MembershipTier.free)
            SizedBox(
              width: _bannerAd!.size.width.toDouble(),
              height: _bannerAd!.size.height.toDouble(),
              child: AdWidget(ad: _bannerAd!),
            ),
          if (_showAdBanner && _user.tier == MembershipTier.free)
            Container(
              color: const Color(0xFF2C1B0E),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFBBF24),
                      borderRadius: BorderRadius.circular(4),
                    ),
                    child: const Text(
                      'AD',
                      style: TextStyle(color: Colors.black, fontWeight: FontWeight.bold, fontSize: 11),
                    ),
                  ),
                  const SizedBox(width: 10),
                  const Expanded(
                    child: Text(
                      '광고 수익 20% (+15 FP) 로그인 유저에게 공유!',
                      style: TextStyle(fontSize: 12, color: Colors.white),
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                  TextButton(
                    onPressed: _skipAdAndReward,
                    child: const Text('건너뛰기 (+15 FP)'),
                  ),
                ],
              ),
            ),
          _buildMiniPlayer(),
        ],
      ),
      bottomNavigationBar: BottomNavigationBar(
        type: BottomNavigationBarType.fixed,
        backgroundColor: const Color(0xFF141414),
        selectedItemColor: Colors.white,
        unselectedItemColor: Colors.white54,
        currentIndex: _tabIndex,
        onTap: (i) => setState(() => _tabIndex = i),
        items: const [
          BottomNavigationBarItem(icon: Icon(Icons.home), label: '홈'),
          BottomNavigationBarItem(icon: Icon(Icons.play_circle_outline), label: '샘플'),
          BottomNavigationBarItem(icon: Icon(Icons.explore), label: '둘러보기'),
          BottomNavigationBarItem(icon: Icon(Icons.library_music), label: '보관함'),
          BottomNavigationBarItem(icon: Icon(Icons.monetization_on), label: '내 수익'),
        ],
      ),
    );
  }

  Widget _buildSamplesView() {
    final visible = _tracks
        .where((t) => !_blockedArtists.contains(t.artist))
        .toList();
    if (visible.isEmpty) {
      return const Center(child: Text('표시할 샘플 트랙이 없습니다.'));
    }
    return PageView.builder(
      scrollDirection: Axis.vertical,
      itemCount: visible.length,
      onPageChanged: (idx) => _playTrack(visible[idx]),
      itemBuilder: (ctx, idx) {
        final track = visible[idx];
        return Container(
          margin: const EdgeInsets.all(16),
          padding: const EdgeInsets.all(24),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(20),
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [
                track.accentColor.withValues(alpha: 0.7),
                track.secondaryColor,
                const Color(0xFF07070B),
              ],
            ),
            border: Border.all(color: Colors.white12),
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Chip(
                    backgroundColor: Colors.black45,
                    label: Text(
                      '샘플 • ${track.aiTool ?? track.genre}',
                      style: const TextStyle(fontSize: 12),
                    ),
                  ),
                  Text('${idx + 1} / ${visible.length}',
                      style: const TextStyle(color: Colors.white70)),
                ],
              ),
              Column(
                children: [
                  Container(
                    width: 170,
                    height: 170,
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(18),
                      gradient: LinearGradient(
                        colors: [track.accentColor, track.secondaryColor],
                      ),
                    ),
                    child: const Icon(Icons.graphic_eq, size: 72, color: Colors.white),
                  ),
                  const SizedBox(height: 18),
                  if (track.aiPrompt != null && track.aiPrompt!.isNotEmpty)
                    Text(
                      '"${track.aiPrompt}"',
                      textAlign: TextAlign.center,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(color: Colors.white70, fontSize: 12),
                    ),
                  const SizedBox(height: 14),
                  ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.white,
                      foregroundColor: Colors.black,
                    ),
                    onPressed: () => _playTrack(track),
                    icon: const Icon(Icons.play_arrow),
                    label: const Text('전체 곡 듣기'),
                  ),
                ],
              ),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    track.title,
                    style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
                  ),
                  Text(track.artist, style: const TextStyle(color: Colors.white70)),
                ],
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildHomeView() {
    final visible = _tracks
        .where((t) => !_blockedArtists.contains(t.artist))
        .toList();
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (_recommendedTracks.isNotEmpty) ...[
          const Text(
            '회원님을 위한 맞춤 추천',
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
          ),
          const SizedBox(height: 10),
          SizedBox(
            height: 154,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: _recommendedTracks.length.clamp(0, 8),
              separatorBuilder: (_, __) => const SizedBox(width: 10),
              itemBuilder: (_, idx) {
                final t = _recommendedTracks[idx];
                return GestureDetector(
                  onTap: () => _playTrack(t),
                  child: SizedBox(
                    width: 118,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Container(
                          width: 118,
                          height: 108,
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(10),
                            gradient: LinearGradient(
                              colors: [t.accentColor, t.secondaryColor],
                            ),
                          ),
                          child: const Icon(Icons.play_circle_fill,
                              color: Colors.white70, size: 36),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          t.title,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                              fontSize: 12, fontWeight: FontWeight.w600),
                        ),
                        Text(
                          t.artist,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                              fontSize: 11, color: Colors.white60),
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
          const SizedBox(height: 18),
        ],
        const Text(
          'AI 크리에이터 인기 트랙 & 프롬프트',
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
        ),
        const SizedBox(height: 12),
        ...visible.map(
          (track) => Card(
            color: const Color(0xFF181818),
            margin: const EdgeInsets.only(bottom: 10),
            child: ListTile(
              onTap: () => _playTrack(track),
              leading: Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(8),
                  gradient: LinearGradient(
                    colors: [track.accentColor, track.secondaryColor],
                  ),
                ),
                child: const Icon(Icons.music_note, color: Colors.white),
              ),
              title: Text(track.title, style: const TextStyle(fontWeight: FontWeight.w600)),
              subtitle: Text(
                '${track.artist} • ${track.aiTool ?? track.genre}',
                style: const TextStyle(color: Colors.white60, fontSize: 12),
              ),
              trailing: IconButton(
                icon: Icon(
                  _currentTrack.id == track.id && _isPlaying ? Icons.pause : Icons.play_arrow,
                ),
                onPressed: () => _playTrack(track),
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildExploreView() {
    const genres = ['전체', '신스팝', '시티팝', 'K-POP', '로파이', '힙합'];
    final visible = _searchQuery.trim().isNotEmpty
        ? _searchResults.where((t) => !_blockedArtists.contains(t.artist)).toList()
        : _tracks.where((t) {
            if (_blockedArtists.contains(t.artist)) return false;
            if (_selectedGenre == '전체') return true;
            return t.genre == _selectedGenre;
          }).toList();

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        TextField(
          onChanged: _runSearch,
          decoration: InputDecoration(
            hintText: '노래, 아티스트, 장르 검색...',
            prefixIcon: const Icon(Icons.search),
            filled: true,
            fillColor: const Color(0xFF181818),
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(12),
              borderSide: BorderSide.none,
            ),
            contentPadding: const EdgeInsets.symmetric(vertical: 10),
          ),
        ),
        const SizedBox(height: 14),
        const Text(
          '둘러보기 • 차트 & 장르',
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
        ),
        const SizedBox(height: 10),
        SizedBox(
          height: 36,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: genres.length,
            separatorBuilder: (_, __) => const SizedBox(width: 8),
            itemBuilder: (_, idx) {
              final g = genres[idx];
              final selected = g == _selectedGenre;
              return ChoiceChip(
                label: Text(g),
                selected: selected,
                onSelected: (_) => setState(() => _selectedGenre = g),
              );
            },
          ),
        ),
        const SizedBox(height: 14),
        ...visible.asMap().entries.map(
          (entry) {
            final rank = entry.key + 1;
            final track = entry.value;
            return ListTile(
              onTap: () => _playTrack(track),
              leading: SizedBox(
                width: 28,
                child: Center(
                  child: Text(
                    '$rank',
                    style: const TextStyle(
                      fontWeight: FontWeight.bold,
                      color: Color(0xFFFF6B63),
                    ),
                  ),
                ),
              ),
              title: Text(track.title, style: const TextStyle(fontWeight: FontWeight.w600)),
              subtitle: Text('${track.artist} • ${track.genre}',
                  style: const TextStyle(color: Colors.white60, fontSize: 12)),
              trailing: const Icon(Icons.play_arrow),
            );
          },
        ),
      ],
    );
  }

  Widget _buildLibraryView() {
    final likedTracks =
        _tracks.where((t) => _likedTrackIds.contains(t.id)).toList();
    return RefreshIndicator(
      onRefresh: () async {
        await _loadOfflineTracks();
        if (_authToken != null) {
          await _syncLikes(_authToken!);
        }
      },
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                '내 보관함',
                style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
              ),
              if (_authToken != null)
                TextButton.icon(
                  onPressed: _openCreatePlaylistDialog,
                  icon: const Icon(Icons.add, size: 18),
                  label: const Text('새 재생목록'),
                ),
            ],
          ),
          const SizedBox(height: 12),
          const Text(
            '오프라인 저장된 음악',
            style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 8),
          if (_offlineTracks.isEmpty)
            const Padding(
              padding: EdgeInsets.only(bottom: 16),
              child: Text(
                '저장된 오프라인 곡이 없습니다. 플레이어에서 다운로드할 수 있습니다.',
                style: TextStyle(color: Colors.white54, fontSize: 12),
              ),
            )
          else
            ..._offlineTracks.map(
              (t) => ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.download_done, color: Color(0xFF4ADE80)),
                title: Text(t.title),
                subtitle: Text(t.artist,
                    style: const TextStyle(color: Colors.white60, fontSize: 12)),
                trailing: IconButton(
                  icon: const Icon(Icons.play_arrow),
                  onPressed: () => _playTrack(t),
                ),
                onTap: () => _playTrack(t),
              ),
            ),
          const SizedBox(height: 16),
          const Text(
            '좋아요 표시한 음악',
            style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 8),
          if (likedTracks.isEmpty)
            const Padding(
              padding: EdgeInsets.only(bottom: 16),
              child: Text(
                '좋아요한 음악이 없습니다.',
                style: TextStyle(color: Colors.white54, fontSize: 12),
              ),
            )
          else
            ...likedTracks.map(
              (t) => ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.thumb_up, color: Color(0xFFFF4E45)),
                title: Text(t.title),
                subtitle: Text(t.artist,
                    style: const TextStyle(color: Colors.white60, fontSize: 12)),
                trailing: IconButton(
                  icon: const Icon(Icons.play_arrow),
                  onPressed: () => _playTrack(t),
                ),
                onTap: () => _playTrack(t),
              ),
            ),
          const SizedBox(height: 16),
          const Text(
            '내 재생목록',
            style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 8),
          if (_playlists.isEmpty)
            const Text(
              '만든 재생목록이 없습니다.',
              style: TextStyle(color: Colors.white54, fontSize: 12),
            )
          else
            ..._playlists.map((pl) {
              final ids = (pl['track_ids'] as List<dynamic>?)
                      ?.map((e) => e.toString())
                      .toList() ??
                  [];
              return ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.queue_music, color: Colors.white70),
                title: Text(pl['title']?.toString() ?? '재생목록'),
                subtitle: Text('${ids.length}곡',
                    style: const TextStyle(color: Colors.white60, fontSize: 12)),
                onTap: () {
                  if (ids.isEmpty) return;
                  final first = _tracks.where((t) => ids.contains(t.id)).toList();
                  if (first.isNotEmpty) {
                    _playTrack(first.first);
                  }
                },
              );
            }),
        ],
      ),
    );
  }

  Future<void> _openCreatePlaylistDialog() async {
    final ctrl = TextEditingController();
    final createdTitle = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: const Color(0xFF1A1A1A),
        title: const Text('새 재생목록 만들기'),
        content: TextField(
          controller: ctrl,
          decoration: const InputDecoration(hintText: '재생목록 이름'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('취소'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, ctrl.text.trim()),
            child: const Text('만들기'),
          ),
        ],
      ),
    );
    if (createdTitle == null || createdTitle.isEmpty || _authToken == null) return;
    final pl = await _api.createPlaylist(createdTitle, _authToken!);
    if (pl != null && mounted) {
      await _syncLikes(_authToken!);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('"$createdTitle" 재생목록이 생성되었습니다.')),
      );
    }
  }

  Widget _buildStudioView() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          color: const Color(0xFF241B0D),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('청취 리워드 지갑 (광고 20% 공유)', style: TextStyle(color: Color(0xFFFBBF24))),
                const SizedBox(height: 6),
                Text(
                  '${_user.foxPoints} FP',
                  style: const TextStyle(fontSize: 28, fontWeight: FontWeight.bold),
                ),
                Text('광고 기여 ${_user.adViewsCount}회', style: const TextStyle(color: Colors.white60)),
                const SizedBox(height: 12),
                ElevatedButton.icon(
                  onPressed: _skipAdAndReward,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFFFBBF24),
                    foregroundColor: Colors.black,
                  ),
                  icon: const Icon(Icons.play_circle_outline, size: 18),
                  label: Text('보상형 광고 보고 +${_adConfig.rewardedAdFp} FP 받기'),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          color: const Color(0xFF261219),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Day-1 즉시 수익화 (구독자 0명 가능 • 30초 완청 +₩12)',
                    style: TextStyle(color: Color(0xFFFF6B63))),
                const SizedBox(height: 6),
                Text(
                  '₩${_user.creatorEarningsWon}',
                  style: const TextStyle(fontSize: 28, fontWeight: FontWeight.bold),
                ),
                const SizedBox(height: 4),
                const Text(
                  '₩10,000 이상 적립 시 출금 가능',
                  style: TextStyle(color: Colors.white60, fontSize: 12),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildMiniPlayer() {
    return InkWell(
      onTap: _openExpandedPlayer,
      child: Container(
        height: 64,
        color: const Color(0xFF212121),
        padding: const EdgeInsets.symmetric(horizontal: 14),
        child: Row(
          children: [
            Container(
              width: 42,
              height: 42,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(6),
                gradient: LinearGradient(
                  colors: [_currentTrack.accentColor, _currentTrack.secondaryColor],
                ),
              ),
              child: const Icon(Icons.graphic_eq, color: Colors.white, size: 20),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    _currentTrack.title,
                    style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
                    overflow: TextOverflow.ellipsis,
                  ),
                  Text(
                    '${_currentTrack.artist} • 탭하여 가사/댓글 보기',
                    style: const TextStyle(color: Colors.white60, fontSize: 11),
                    overflow: TextOverflow.ellipsis,
                  ),
                ],
              ),
            ),
            StreamBuilder<bool>(
              stream: _audioService.player.playingStream,
              builder: (context, snap) {
                final playing = snap.data ?? _isPlaying;
                return IconButton(
                  onPressed: () async {
                    await _audioService.togglePlayPause();
                    if (mounted) {
                      setState(() => _isPlaying = _audioService.player.playing);
                    }
                  },
                  icon: Icon(playing ? Icons.pause : Icons.play_arrow),
                );
              },
            ),
            IconButton(
              onPressed: _playNext,
              icon: const Icon(Icons.skip_next),
            ),
          ],
        ),
      ),
    );
  }
}
