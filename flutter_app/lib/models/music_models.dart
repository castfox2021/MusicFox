import 'package:flutter/material.dart';

enum MembershipTier { free, premium }

class Track {
  final String id;
  final String title;
  final String artist;
  final String album;
  final String genre;
  final int durationSec;
  final bool isAiGenerated;
  final String? aiTool;
  final String? aiPrompt;
  final String? audioUrl;
  final String? videoUrl;
  final String? thumbnailUrl;
  final String? audioKey;
  final String? videoKey;
  final String? thumbnailKey;
  final int rootMidi;
  final List<String> lyrics;
  final Color accentColor;
  final Color secondaryColor;
  final int earningsWon;
  final int adImpressions;
  final String moderationStatus;
  final String? moderationNote;

  const Track({
    required this.id,
    required this.title,
    required this.artist,
    required this.album,
    required this.genre,
    required this.durationSec,
    this.isAiGenerated = true,
    this.aiTool,
    this.aiPrompt,
    this.audioUrl,
    this.videoUrl,
    this.thumbnailUrl,
    this.audioKey,
    this.videoKey,
    this.thumbnailKey,
    this.rootMidi = 57,
    this.lyrics = const [],
    required this.accentColor,
    required this.secondaryColor,
    this.earningsWon = 0,
    this.adImpressions = 0,
    this.moderationStatus = 'approved',
    this.moderationNote,
  });

  factory Track.fromJson(Map<String, dynamic> json) {
    return Track(
      id: json['id'].toString(),
      title: json['title'] ?? '',
      artist: json['artist'] ?? '',
      album: json['album'] ?? 'AI Creator Single',
      genre: json['genre'] ?? '신스팝',
      durationSec: (json['duration_sec'] as num?)?.toInt() ?? 180,
      isAiGenerated: json['is_ai_generated'] ?? true,
      aiTool: json['ai_tool'],
      aiPrompt: json['ai_prompt'],
      audioUrl: json['audio_url'],
      videoUrl: json['video_url'],
      thumbnailUrl: json['thumbnail_url'],
      audioKey: json['audio_key'],
      videoKey: json['video_key'],
      thumbnailKey: json['thumbnail_key'],
      accentColor: _parseColor(json['accent_color'], const Color(0xFFFF4E45)),
      secondaryColor: _parseColor(json['secondary_color'], const Color(0xFF2B1055)),
      earningsWon: (json['earnings_won'] as num?)?.toInt() ?? 0,
      adImpressions: (json['ad_impressions'] as num?)?.toInt() ?? 0,
      moderationStatus: json['moderation_status']?.toString() ?? 'approved',
      moderationNote: json['moderation_note']?.toString(),
      lyrics: (json['lyrics'] as List<dynamic>?)
              ?.map((e) => e.toString())
              .toList() ??
          const [],
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'title': title,
        'artist': artist,
        'album': album,
        'genre': genre,
        'duration_sec': durationSec,
        'is_ai_generated': isAiGenerated,
        'ai_tool': aiTool,
        'ai_prompt': aiPrompt,
        'audio_url': audioUrl,
        'video_url': videoUrl,
        'thumbnail_url': thumbnailUrl,
        'audio_key': audioKey,
        'video_key': videoKey,
        'thumbnail_key': thumbnailKey,
        'lyrics': lyrics,
        'accent_color': '#${accentColor.toARGB32().toRadixString(16).padLeft(8, '0').substring(2)}',
        'secondary_color': '#${secondaryColor.toARGB32().toRadixString(16).padLeft(8, '0').substring(2)}',
        'earnings_won': earningsWon,
        'ad_impressions': adImpressions,
        'moderation_status': moderationStatus,
        'moderation_note': moderationNote,
      };

  static Color _parseColor(dynamic hex, Color fallback) {
    if (hex is String && hex.startsWith('#') && hex.length == 7) {
      final val = int.tryParse(hex.substring(1), radix: 16);
      if (val != null) return Color(0xFF000000 | val);
    }
    return fallback;
  }
}

class TrackComment {
  final String id;
  final String authorName;
  final String body;
  final String createdAt;

  const TrackComment({
    required this.id,
    required this.authorName,
    required this.body,
    required this.createdAt,
  });
}

class AdConfig {
  final int interstitialIntervalTracks;
  final int newUserAdFreeDays;
  final int firstSocialLoginTrialDays;
  final String interstitialMode; // 'auto' | 'rewarded_prompt' | 'off'
  final int rewardedAdFp;
  final int interstitialAdFp;

  const AdConfig({
    this.interstitialIntervalTracks = 8,
    this.newUserAdFreeDays = 7,
    this.firstSocialLoginTrialDays = 3,
    this.interstitialMode = 'auto',
    this.rewardedAdFp = 15,
    this.interstitialAdFp = 5,
  });

  factory AdConfig.fromJson(Map<String, dynamic> json) {
    return AdConfig(
      interstitialIntervalTracks:
          (json['interstitial_interval_tracks'] as num?)?.toInt() ?? 8,
      newUserAdFreeDays:
          (json['new_user_ad_free_days'] as num?)?.toInt() ?? 7,
      firstSocialLoginTrialDays:
          (json['first_social_login_trial_days'] as num?)?.toInt() ?? 3,
      interstitialMode: json['interstitial_mode']?.toString() ?? 'auto',
      rewardedAdFp: (json['rewarded_ad_fp'] as num?)?.toInt() ?? 15,
      interstitialAdFp: (json['interstitial_ad_fp'] as num?)?.toInt() ?? 5,
    );
  }
}

class UserAccount {
  final String displayName;
  final String? avatarUrl;
  final MembershipTier tier;
  final int foxPoints;
  final int adViewsCount;
  final int creatorEarningsWon;
  final bool emailVerified;
  final String role;
  final DateTime? createdAt;
  final DateTime? trialEndsAt;

  const UserAccount({
    required this.displayName,
    this.avatarUrl,
    required this.tier,
    required this.foxPoints,
    required this.adViewsCount,
    required this.creatorEarningsWon,
    this.emailVerified = false,
    this.role = 'user',
    this.createdAt,
    this.trialEndsAt,
  });

  bool isAdExempt(AdConfig config) {
    if (tier == MembershipTier.premium) return true;
    final now = DateTime.now();
    if (trialEndsAt != null && trialEndsAt!.isAfter(now)) return true;
    if (createdAt != null && config.newUserAdFreeDays > 0) {
      if (now.difference(createdAt!).inDays < config.newUserAdFreeDays) {
        return true;
      }
    }
    return false;
  }

  UserAccount copyWith({
    String? displayName,
    String? avatarUrl,
    bool clearAvatar = false,
    MembershipTier? tier,
    int? foxPoints,
    int? adViewsCount,
    int? creatorEarningsWon,
    bool? emailVerified,
    String? role,
    DateTime? createdAt,
    DateTime? trialEndsAt,
  }) {
    return UserAccount(
      displayName: displayName ?? this.displayName,
      avatarUrl: clearAvatar ? null : (avatarUrl ?? this.avatarUrl),
      tier: tier ?? this.tier,
      foxPoints: foxPoints ?? this.foxPoints,
      adViewsCount: adViewsCount ?? this.adViewsCount,
      creatorEarningsWon: creatorEarningsWon ?? this.creatorEarningsWon,
      emailVerified: emailVerified ?? this.emailVerified,
      role: role ?? this.role,
      createdAt: createdAt ?? this.createdAt,
      trialEndsAt: trialEndsAt ?? this.trialEndsAt,
    );
  }
}
