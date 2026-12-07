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
  final int rootMidi;
  final List<String> lyrics;
  final Color accentColor;
  final Color secondaryColor;
  final int earningsWon;
  final int adImpressions;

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
    this.rootMidi = 57,
    this.lyrics = const [],
    required this.accentColor,
    required this.secondaryColor,
    this.earningsWon = 0,
    this.adImpressions = 0,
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
      accentColor: _parseColor(json['accent_color'], const Color(0xFFFF4E45)),
      secondaryColor: _parseColor(json['secondary_color'], const Color(0xFF2B1055)),
      earningsWon: (json['earnings_won'] as num?)?.toInt() ?? 0,
      adImpressions: (json['ad_impressions'] as num?)?.toInt() ?? 0,
    );
  }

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

class UserAccount {
  final String displayName;
  final String? avatarUrl;
  final MembershipTier tier;
  final int foxPoints;
  final int adViewsCount;
  final int creatorEarningsWon;

  const UserAccount({
    required this.displayName,
    this.avatarUrl,
    required this.tier,
    required this.foxPoints,
    required this.adViewsCount,
    required this.creatorEarningsWon,
  });

  UserAccount copyWith({
    String? displayName,
    String? avatarUrl,
    bool clearAvatar = false,
    MembershipTier? tier,
    int? foxPoints,
    int? adViewsCount,
    int? creatorEarningsWon,
  }) {
    return UserAccount(
      displayName: displayName ?? this.displayName,
      avatarUrl: clearAvatar ? null : (avatarUrl ?? this.avatarUrl),
      tier: tier ?? this.tier,
      foxPoints: foxPoints ?? this.foxPoints,
      adViewsCount: adViewsCount ?? this.adViewsCount,
      creatorEarningsWon: creatorEarningsWon ?? this.creatorEarningsWon,
    );
  }
}
