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
        return true;
      }
      final src = File(url);
      if (await src.exists()) {
        await src.copy(f.path);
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
    } catch (_) {}
  }
}
