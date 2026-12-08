import 'dart:convert';
import 'dart:io';
import 'package:http/http.dart' as http;
import 'package:path_provider/path_provider.dart';
import '../models/music_models.dart';

class OfflineDownloadService {
  static Future<Directory> _offlineDir() async {
    final base = await getApplicationDocumentsDirectory();
    final dir = Directory('${base.path}/offline_tracks');
    if (!await dir.exists()) {
      await dir.create(recursive: true);
    }
    return dir;
  }

  static String _safeId(String trackId) =>
      trackId.replaceAll(RegExp(r'[^a-zA-Z0-9_-]'), '_');

  static Future<File> _fileForTrack(String trackId) async {
    final dir = await _offlineDir();
    return File('${dir.path}/${_safeId(trackId)}.m4a');
  }

  static Future<File> _indexFile() async {
    final dir = await _offlineDir();
    return File('${dir.path}/index.json');
  }

  static Future<List<Track>> getOfflineTracks() async {
    try {
      final f = await _indexFile();
      if (!await f.exists()) return [];
      final raw = await f.readAsString();
      final decoded = jsonDecode(raw) as List<dynamic>;
      final tracks = <Track>[];
      for (final item in decoded) {
        if (item is Map<String, dynamic>) {
          final track = Track.fromJson(item);
          if (await isDownloaded(track.id)) {
            tracks.add(track);
          }
        }
      }
      return tracks;
    } catch (_) {
      return [];
    }
  }

  static Future<void> _saveTrackMetadata(Track track) async {
    try {
      final existing = await getOfflineTracks();
      final updated = [
        track,
        ...existing.where((t) => t.id != track.id),
      ];
      final f = await _indexFile();
      await f.writeAsString(jsonEncode(updated.map((t) => t.toJson()).toList()));
    } catch (_) {}
  }

  static Future<void> _removeTrackMetadata(String trackId) async {
    try {
      final existing = await getOfflineTracks();
      final updated = existing.where((t) => t.id != trackId).toList();
      final f = await _indexFile();
      await f.writeAsString(jsonEncode(updated.map((t) => t.toJson()).toList()));
    } catch (_) {}
  }

  static Future<bool> isDownloaded(String trackId) async {
    final f = await _fileForTrack(trackId);
    return f.exists();
  }

  static Future<String?> getLocalPath(String trackId) async {
    final f = await _fileForTrack(trackId);
    if (await f.exists() && await f.length() > 0) {
      return f.path;
    }
    return null;
  }

  static Future<bool> downloadTrack(Track track, String? resolvedAudioUrl) async {
    final url = resolvedAudioUrl ?? track.audioUrl;
    if (url == null || url.isEmpty) return false;
    try {
      final f = await _fileForTrack(track.id);
      if (url.startsWith('http://') || url.startsWith('https://')) {
        final res = await http.get(Uri.parse(url));
        if (res.statusCode < 200 || res.statusCode >= 300 || res.bodyBytes.isEmpty) {
          return false;
        }
        await f.writeAsBytes(res.bodyBytes);
        await _saveTrackMetadata(track);
        return true;
      }
      final src = File(url);
      if (await src.exists()) {
        await src.copy(f.path);
        await _saveTrackMetadata(track);
        return true;
      }
    } catch (_) {}
    return false;
  }

  static Future<void> removeDownload(String trackId) async {
    try {
      final f = await _fileForTrack(trackId);
      if (await f.exists()) {
        await f.delete();
      }
      await _removeTrackMetadata(trackId);
    } catch (_) {}
  }
}
