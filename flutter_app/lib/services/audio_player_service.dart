import 'dart:async';
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';
import 'package:audio_session/audio_session.dart';
import 'package:flutter/foundation.dart';
import 'package:just_audio/just_audio.dart';
import 'package:just_audio_background/just_audio_background.dart';
import 'package:path_provider/path_provider.dart';
import '../models/music_models.dart';
import 'offline_download_service.dart';

class MusicFoxAudioService {
  final AudioPlayer _player = AudioPlayer();
  bool _initialized = false;
  VoidCallback? onTrackCompleted;
  StreamSubscription<PlayerState>? _stateSub;
  bool _completionDispatched = false;

  AudioPlayer get player => _player;

  Future<void> init() async {
    if (_initialized) return;
    final session = await AudioSession.instance;
    await session.configure(const AudioSessionConfiguration.music());
    _stateSub = _player.playerStateStream.listen((state) {
      if (state.processingState == ProcessingState.completed) {
        if (!_completionDispatched) {
          _completionDispatched = true;
          onTrackCompleted?.call();
        }
      } else {
        _completionDispatched = false;
      }
    });
    _initialized = true;
  }

  Future<void> playTrack(Track track) async {
    await init();
    final mediaTag = MediaItem(
      id: track.id,
      album: track.album,
      title: track.title,
      artist: track.artist,
      duration: Duration(seconds: track.durationSec),
      artUri: track.thumbnailUrl != null && track.thumbnailUrl!.isNotEmpty
          ? Uri.tryParse(track.thumbnailUrl!)
          : null,
    );
    final offlinePath = await OfflineDownloadService.getLocalPath(track.id);
    if (offlinePath != null) {
      await _player.setAudioSource(
        AudioSource.file(offlinePath, tag: mediaTag),
      );
      await _player.setLoopMode(LoopMode.off);
      await _player.play();
      return;
    }
    if (track.audioUrl != null && track.audioUrl!.isNotEmpty) {
      await _player.setAudioSource(
        AudioSource.uri(Uri.parse(track.audioUrl!), tag: mediaTag),
      );
      await _player.setLoopMode(LoopMode.off);
      await _player.play();
      return;
    }

    // Generate a warm 8-second looping synth chord WAV in temp dir so every track plays real audio
    final wavFile = await _ensureSynthWavFile(track.id, track.rootMidi);
    await _player.setAudioSource(
      AudioSource.file(wavFile.path, tag: mediaTag),
    );
    await _player.setLoopMode(LoopMode.one);
    await _player.play();
  }

  Future<void> togglePlayPause() async {
    if (_player.playing) {
      await _player.pause();
    } else {
      await _player.play();
    }
  }

  Future<void> seek(Duration position) async {
    await _player.seek(position);
  }

  Future<void> dispose() async {
    await _stateSub?.cancel();
    await _player.dispose();
  }

  Future<File> _ensureSynthWavFile(String trackId, int rootMidi) async {
    final dir = await getTemporaryDirectory();
    final safeId = trackId.replaceAll(RegExp(r'[^a-zA-Z0-9_-]'), '_');
    final file = File('${dir.path}/musicfox_synth_${safeId}_$rootMidi.wav');
    if (await file.exists()) return file;

    const sampleRate = 22050;
    const durationSec = 8;
    const numSamples = sampleRate * durationSec;
    final chords = [
      [rootMidi, rootMidi + 3, rootMidi + 7, rootMidi + 10],
      [rootMidi - 4, rootMidi, rootMidi + 3, rootMidi + 7],
      [rootMidi - 2, rootMidi + 2, rootMidi + 5, rootMidi + 10],
      [rootMidi - 5, rootMidi - 2, rootMidi + 2, rootMidi + 7],
    ];

    final pcm = Int16List(numSamples);
    for (int i = 0; i < numSamples; i++) {
      final t = i / sampleRate;
      final chordIndex = (t ~/ 2) % chords.length;
      final localT = t - (t ~/ 2) * 2;
      final env = min(1.0, localT / 0.08) * exp(-localT * 0.75);

      double sample = 0;
      for (final midi in chords[chordIndex]) {
        final freq = 440.0 * pow(2.0, (midi - 69) / 12.0);
        sample += sin(2.0 * pi * freq * t);
      }
      // Subtle bass pulse
      final bassFreq = 440.0 * pow(2.0, (chords[chordIndex][0] - 12 - 69) / 12.0);
      sample += 0.7 * sin(2.0 * pi * bassFreq * t);

      final val = (sample / 5.5 * env * 22000).round().clamp(-32767, 32767);
      pcm[i] = val;
    }

    final wavBytes = _encodeWav(pcm, sampleRate);
    await file.writeAsBytes(wavBytes, flush: true);
    return file;
  }

  Uint8List _encodeWav(Int16List pcm, int sampleRate) {
    final dataSize = pcm.length * 2;
    final buffer = ByteData(44 + dataSize);
    // RIFF header
    buffer.setUint32(0, 0x52494646, Endian.big); // "RIFF"
    buffer.setUint32(4, 36 + dataSize, Endian.little);
    buffer.setUint32(8, 0x57415645, Endian.big); // "WAVE"
    // fmt chunk
    buffer.setUint32(12, 0x666d7420, Endian.big); // "fmt "
    buffer.setUint32(16, 16, Endian.little);
    buffer.setUint16(20, 1, Endian.little); // PCM
    buffer.setUint16(22, 1, Endian.little); // Mono
    buffer.setUint32(24, sampleRate, Endian.little);
    buffer.setUint32(28, sampleRate * 2, Endian.little);
    buffer.setUint16(32, 2, Endian.little);
    buffer.setUint16(34, 16, Endian.little);
    // data chunk
    buffer.setUint32(36, 0x64617461, Endian.big); // "data"
    buffer.setUint32(40, dataSize, Endian.little);

    final bytes = buffer.buffer.asUint8List();
    bytes.setRange(44, 44 + dataSize, pcm.buffer.asUint8List());
    return bytes;
  }
}
