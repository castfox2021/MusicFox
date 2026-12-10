import 'dart:math';
import 'package:flutter/material.dart';
import 'package:video_player/video_player.dart';
import '../models/music_models.dart';
import '../services/api_service.dart';
import '../services/audio_player_service.dart';
import '../services/offline_download_service.dart';

class ExpandedPlayerSheet extends StatefulWidget {
  final Track track;
  final List<Track> queue;
  final MusicFoxAudioService audioService;
  final void Function(Track) onSelectTrack;
  final VoidCallback onNext;
  final VoidCallback onPrev;
  final VoidCallback onTip10Fp;
  final void Function(String artist)? onBlockCreator;
  final String? authToken;

  final bool initialLiked;
  final void Function(bool liked)? onToggleLike;

  const ExpandedPlayerSheet({
    super.key,
    required this.track,
    required this.queue,
    required this.audioService,
    required this.onSelectTrack,
    required this.onNext,
    required this.onPrev,
    required this.onTip10Fp,
    this.initialLiked = false,
    this.onToggleLike,
    this.onBlockCreator,
    this.authToken,
  });

  @override
  State<ExpandedPlayerSheet> createState() => _ExpandedPlayerSheetState();
}

class _ExpandedPlayerSheetState extends State<ExpandedPlayerSheet>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  final TextEditingController _commentCtrl = TextEditingController();
  final MusicFoxApiService _api = MusicFoxApiService();
  List<TrackComment> _comments = [];
  bool _liked = false;
  bool _videoMode = false;
  VideoPlayerController? _videoCtrl;
  String? _resolvedVideoUrl;
  bool _videoLoading = false;
  bool _isDownloaded = false;
  bool _downloading = false;

  @override
  void initState() {
    super.initState();
    _liked = widget.initialLiked;
    _tabController = TabController(length: 3, vsync: this);
    _resolvedVideoUrl = widget.track.videoUrl;
    _loadComments();
    _checkOffline();
    if (_resolvedVideoUrl == null && widget.track.videoKey != null) {
      _resolveVideoUrl();
    }
  }

  Future<void> _checkOffline() async {
    final ok = await OfflineDownloadService.isDownloaded(widget.track.id);
    if (!mounted) return;
    setState(() => _isDownloaded = ok);
  }

  Future<void> _toggleOfflineDownload() async {
    if (_downloading) return;
    if (_isDownloaded) {
      await OfflineDownloadService.removeDownload(widget.track.id);
      if (!mounted) return;
      setState(() => _isDownloaded = false);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('오프라인 저장 파일이 삭제되었습니다.')),
      );
      return;
    }

    setState(() => _downloading = true);
    String? url = widget.track.audioUrl;
    if (url == null || url.isEmpty) {
      url = await _api.getPlaybackAudioUrl(widget.track.id);
    }
    final ok = await OfflineDownloadService.downloadTrack(widget.track, url);
    if (!mounted) return;
    setState(() {
      _downloading = false;
      if (ok) _isDownloaded = true;
    });
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          ok
              ? '"${widget.track.title}" 오프라인 저장 완료! 인터넷 없이도 재생됩니다.'
              : '오프라인 저장 가능한 음원 URL이 없습니다.',
        ),
      ),
    );
  }

  Future<void> _resolveVideoUrl() async {
    final urls = await _api.getPlaybackUrls(widget.track.id);
    if (!mounted) return;
    final vUrl = urls?['videoUrl'];
    if (vUrl != null && vUrl.isNotEmpty) {
      setState(() => _resolvedVideoUrl = vUrl);
    }
  }

  Future<void> _switchMediaMode(bool toVideo) async {
    if (toVideo == _videoMode) return;
    if (toVideo) {
      final url = _resolvedVideoUrl;
      if (url == null || url.isEmpty) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('이 트랙에는 등록된 뮤직비디오가 없습니다.')),
        );
        return;
      }
      await widget.audioService.togglePlayPause();
      setState(() {
        _videoMode = true;
        _videoLoading = true;
      });
      if (_videoCtrl == null) {
        final ctrl = VideoPlayerController.networkUrl(Uri.parse(url));
        _videoCtrl = ctrl;
        await ctrl.initialize();
        await ctrl.play();
      } else {
        await _videoCtrl!.play();
      }
      if (!mounted) return;
      setState(() => _videoLoading = false);
    } else {
      await _videoCtrl?.pause();
      setState(() => _videoMode = false);
      if (!widget.audioService.player.playing) {
        await widget.audioService.togglePlayPause();
      }
    }
  }

  Future<void> _loadComments() async {
    final loaded = await _api.fetchComments(widget.track.id);
    if (!mounted) return;
    setState(() => _comments = loaded);
  }

  Future<void> _postComment() async {
    final text = _commentCtrl.text.trim();
    if (text.isEmpty) return;
    _commentCtrl.clear();

    final posted = await _api.postComment(
      widget.track.id,
      text,
      jwt: widget.authToken,
    );
    if (!mounted) return;
    setState(() {
      _comments = [
        posted ??
            TrackComment(
              id: 'local-${DateTime.now().millisecondsSinceEpoch}',
              authorName: '나 (FoxCreator)',
              body: text,
              createdAt: '방금 전',
            ),
        ..._comments,
      ];
    });
  }

  @override
  void dispose() {
    _videoCtrl?.dispose();
    _tabController.dispose();
    _commentCtrl.dispose();
    super.dispose();
  }

  List<Widget> _buildSyncedLyricWidgets(List<String> rawLines, int durationSec) {
    final lrcRegex = RegExp(r'^\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]\s*(.*)$');
    final parsed = <({int timeMs, String text})>[];
    var hasTimestamps = false;

    for (var i = 0; i < rawLines.length; i++) {
      final line = rawLines[i].trim();
      final match = lrcRegex.firstMatch(line);
      if (match != null) {
        hasTimestamps = true;
        final min = int.parse(match.group(1)!);
        final sec = int.parse(match.group(2)!);
        final fracRaw = match.group(3) ?? '0';
        final ms = fracRaw.length == 3
            ? int.parse(fracRaw)
            : fracRaw.length == 2
                ? int.parse(fracRaw) * 10
                : int.parse(fracRaw) * 100;
        final text = (match.group(4) ?? '').trim();
        if (text.isNotEmpty) {
          parsed.add((timeMs: (min * 60 + sec) * 1000 + ms, text: text));
        }
      } else if (line.isNotEmpty) {
        parsed.add((timeMs: -1, text: line));
      }
    }

    if (!hasTimestamps && parsed.isNotEmpty) {
      final stepMs = max(1000, ((durationSec * 1000) / parsed.length).round());
      for (var i = 0; i < parsed.length; i++) {
        parsed[i] = (timeMs: i * stepMs, text: parsed[i].text);
      }
    } else {
      parsed.sort((a, b) => a.timeMs.compareTo(b.timeMs));
    }

    return [
      StreamBuilder<Duration>(
        stream: widget.audioService.player.positionStream,
        builder: (context, snap) {
          final posMs = (snap.data ?? Duration.zero).inMilliseconds;
          var activeIdx = -1;
          for (var i = 0; i < parsed.length; i++) {
            if (posMs >= parsed[i].timeMs) {
              activeIdx = i;
            } else {
              break;
            }
          }
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: List.generate(parsed.length, (i) {
              final item = parsed[i];
              final isActive = i == activeIdx;
              return InkWell(
                borderRadius: BorderRadius.circular(8),
                onTap: () => widget.audioService
                    .seek(Duration(milliseconds: max(0, item.timeMs))),
                child: Container(
                  width: double.infinity,
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                  margin: const EdgeInsets.symmetric(vertical: 2),
                  decoration: BoxDecoration(
                    color: isActive
                        ? const Color(0xFFFF4E45).withValues(alpha: 0.16)
                        : Colors.transparent,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    item.text,
                    style: TextStyle(
                      fontSize: isActive ? 18 : 16,
                      fontWeight: isActive ? FontWeight.bold : FontWeight.w500,
                      color: isActive ? Colors.white : Colors.white60,
                      height: 1.45,
                    ),
                  ),
                ),
              );
            }),
          );
        },
      ),
    ];
  }

  String _fmt(Duration d) {
    final m = d.inMinutes;
    final s = d.inSeconds % 60;
    return '$m:${s.toString().padLeft(2, '0')}';
  }

  @override
  Widget build(BuildContext context) {
    final track = widget.track;
    return Container(
      height: MediaQuery.of(context).size.height * 0.92,
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [
            track.accentColor.withValues(alpha: 0.35),
            const Color(0xFF07070B),
          ],
        ),
        borderRadius: const BorderRadius.vertical(top: Radius.circular(20)),
      ),
      child: SafeArea(
        child: Column(
          children: [
            // Drag Handle & Header
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  IconButton(
                    icon: const Icon(Icons.keyboard_arrow_down, size: 30),
                    onPressed: () => Navigator.pop(context),
                  ),
                  Text(
                    track.aiTool != null ? 'AI • ${track.aiTool}' : track.genre,
                    style: const TextStyle(fontSize: 12, color: Colors.white70),
                  ),
                  Row(
                    children: [
                      if (widget.onBlockCreator != null)
                        IconButton(
                          icon: const Icon(Icons.block, color: Colors.white60, size: 20),
                          tooltip: '아티스트 차단',
                          onPressed: () {
                            widget.onBlockCreator!(track.artist);
                            Navigator.pop(context);
                          },
                        ),
                      IconButton(
                        icon: _downloading
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              )
                            : Icon(
                                _isDownloaded
                                    ? Icons.download_done_rounded
                                    : Icons.download_for_offline_outlined,
                                color: _isDownloaded
                                    ? const Color(0xFF4ADE80)
                                    : Colors.white70,
                              ),
                        tooltip: _isDownloaded ? '오프라인 저장됨' : '오프라인 저장',
                        onPressed: _toggleOfflineDownload,
                      ),
                      IconButton(
                        icon: const Icon(Icons.flag_outlined, color: Colors.white70),
                        tooltip: '콘텐츠 신고하기',
                        onPressed: () async {
                          const reasons = [
                            '저작권 침해 / 무단 도용 의심',
                            '욕설 · 혐오 · 부적절한 콘텐츠',
                            '스팸 · 허위 AI 표기 · 사기',
                          ];
                          String selected = reasons[0];
                          final confirmed = await showDialog<String>(
                            context: context,
                            builder: (dCtx) => StatefulBuilder(
                              builder: (dCtx, setDState) => AlertDialog(
                                backgroundColor: const Color(0xFF1A1A1A),
                                title: const Text(
                                  '트랙 신고하기',
                                  style: TextStyle(color: Colors.white, fontSize: 16),
                                ),
                                content: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  children: reasons
                                      .map(
                                        (r) => RadioListTile<String>(
                                          value: r,
                                          groupValue: selected,
                                          activeColor: const Color(0xFFFF4E45),
                                          title: Text(
                                            r,
                                            style: const TextStyle(
                                              color: Colors.white,
                                              fontSize: 13,
                                            ),
                                          ),
                                          onChanged: (v) {
                                            if (v != null) {
                                              setDState(() => selected = v);
                                            }
                                          },
                                        ),
                                      )
                                      .toList(),
                                ),
                                actions: [
                                  TextButton(
                                    onPressed: () => Navigator.pop(dCtx),
                                    child: const Text('취소'),
                                  ),
                                  ElevatedButton(
                                    style: ElevatedButton.styleFrom(
                                      backgroundColor: const Color(0xFFFF4E45),
                                      foregroundColor: Colors.white,
                                    ),
                                    onPressed: () => Navigator.pop(dCtx, selected),
                                    child: const Text('신고 접수'),
                                  ),
                                ],
                              ),
                            ),
                          );
                          if (confirmed == null) return;
                          final ok = await _api.reportContent(
                            targetType: 'track',
                            targetId: track.id,
                            reason: confirmed,
                          );
                          if (!context.mounted) return;
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              content: Text(
                                ok
                                    ? '"${track.title}" 신고가 접수되었습니다.'
                                    : '신고 접수에 실패했습니다. 네트워크 연결을 확인해 주세요.',
                              ),
                            ),
                          );
                        },
                      ),
                      IconButton(
                        icon: Icon(
                          _liked ? Icons.thumb_up : Icons.thumb_up_outlined,
                          color: _liked ? const Color(0xFFFF4E45) : Colors.white,
                        ),
                        onPressed: () {
                          final next = !_liked;
                          setState(() => _liked = next);
                          widget.onToggleLike?.call(next);
                        },
                      ),
                    ],
                  ),
                ],
              ),
            ),

            if (_resolvedVideoUrl != null && _resolvedVideoUrl!.isNotEmpty) ...[
              Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.all(3),
                decoration: BoxDecoration(
                  color: const Color(0xFF212121),
                  borderRadius: BorderRadius.circular(20),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    GestureDetector(
                      onTap: () => _switchMediaMode(false),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                        decoration: BoxDecoration(
                          color: !_videoMode ? Colors.white : Colors.transparent,
                          borderRadius: BorderRadius.circular(16),
                        ),
                        child: Text(
                          '노래',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.bold,
                            color: !_videoMode ? Colors.black : Colors.white70,
                          ),
                        ),
                      ),
                    ),
                    GestureDetector(
                      onTap: () => _switchMediaMode(true),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                        decoration: BoxDecoration(
                          color: _videoMode ? Colors.white : Colors.transparent,
                          borderRadius: BorderRadius.circular(16),
                        ),
                        child: Text(
                          '동영상',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.bold,
                            color: _videoMode ? Colors.black : Colors.white70,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
            // Artwork or Video + Title
            if (_videoMode && _videoCtrl != null && _videoCtrl!.value.isInitialized)
              GestureDetector(
                onTap: () {
                  setState(() {
                    if (_videoCtrl!.value.isPlaying) {
                      _videoCtrl!.pause();
                    } else {
                      _videoCtrl!.play();
                    }
                  });
                },
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(16),
                  child: SizedBox(
                    height: 185,
                    child: AspectRatio(
                      aspectRatio: _videoCtrl!.value.aspectRatio,
                      child: Stack(
                        alignment: Alignment.center,
                        children: [
                          VideoPlayer(_videoCtrl!),
                          if (!_videoCtrl!.value.isPlaying)
                            const CircleAvatar(
                              backgroundColor: Colors.black54,
                              child: Icon(Icons.play_arrow, color: Colors.white),
                            ),
                        ],
                      ),
                    ),
                  ),
                ),
              )
            else if (_videoMode && _videoLoading)
              const SizedBox(
                height: 170,
                child: Center(child: CircularProgressIndicator()),
              )
            else
              Container(
                width: 170,
                height: 170,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(16),
                  gradient: LinearGradient(
                    colors: [track.accentColor, track.secondaryColor],
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: track.accentColor.withValues(alpha: 0.35),
                      blurRadius: 24,
                    ),
                  ],
                ),
                clipBehavior: Clip.antiAlias,
                child: track.thumbnailUrl != null && track.thumbnailUrl!.isNotEmpty
                    ? Image.network(
                        track.thumbnailUrl!,
                        fit: BoxFit.cover,
                        errorBuilder: (_, __, ___) =>
                            const Icon(Icons.graphic_eq, size: 72, color: Colors.white),
                      )
                    : const Icon(Icons.graphic_eq, size: 72, color: Colors.white),
              ),
            const SizedBox(height: 14),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 24),
              child: Text(
                track.title,
                style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
                textAlign: TextAlign.center,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),
            Text(
              track.artist,
              style: const TextStyle(fontSize: 14, color: Colors.white60),
            ),
            const SizedBox(height: 8),
            ActionChip(
              backgroundColor: const Color(0xFFF7971E).withValues(alpha: 0.2),
              side: BorderSide(color: const Color(0xFFF7971E).withValues(alpha: 0.4)),
              avatar: const Icon(Icons.monetization_on, size: 16, color: Color(0xFFFBBF24)),
              label: const Text(
                '+10 FP 응원 후원',
                style: TextStyle(fontSize: 12, color: Color(0xFFFBBF24), fontWeight: FontWeight.w600),
              ),
              onPressed: widget.onTip10Fp,
            ),

            // Seek Bar & Transport Controls
            StreamBuilder<Duration>(
              stream: widget.audioService.player.positionStream,
              builder: (context, posSnap) {
                final pos = posSnap.data ?? Duration.zero;
                final total = widget.audioService.player.duration ??
                    const Duration(seconds: 8);
                final maxSec = max(1.0, total.inMilliseconds.toDouble());
                final curSec = pos.inMilliseconds.toDouble().clamp(0.0, maxSec);
                return Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 20),
                  child: Column(
                    children: [
                      Slider(
                        value: curSec,
                        max: maxSec,
                        activeColor: Colors.white,
                        inactiveColor: Colors.white24,
                        onChanged: (v) => widget.audioService
                            .seek(Duration(milliseconds: v.round())),
                      ),
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 8),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(_fmt(pos),
                                style: const TextStyle(
                                    fontSize: 11, color: Colors.white60)),
                            Text(_fmt(total),
                                style: const TextStyle(
                                    fontSize: 11, color: Colors.white60)),
                          ],
                        ),
                      ),
                    ],
                  ),
                );
              },
            ),

            StreamBuilder<bool>(
              stream: widget.audioService.player.playingStream,
              builder: (context, playSnap) {
                final playing = playSnap.data ?? false;
                return Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    IconButton(
                      iconSize: 34,
                      icon: const Icon(Icons.skip_previous),
                      onPressed: widget.onPrev,
                    ),
                    const SizedBox(width: 16),
                    CircleAvatar(
                      radius: 28,
                      backgroundColor: Colors.white,
                      child: IconButton(
                        iconSize: 32,
                        color: Colors.black,
                        icon: Icon(playing ? Icons.pause : Icons.play_arrow),
                        onPressed: widget.audioService.togglePlayPause,
                      ),
                    ),
                    const SizedBox(width: 16),
                    IconButton(
                      iconSize: 34,
                      icon: const Icon(Icons.skip_next),
                      onPressed: widget.onNext,
                    ),
                  ],
                );
              },
            ),

            const SizedBox(height: 8),

            // Tabs: Up Next | Lyrics | Comments
            TabBar(
              controller: _tabController,
              indicatorColor: Colors.white,
              labelColor: Colors.white,
              unselectedLabelColor: Colors.white54,
              tabs: [
                const Tab(text: '다음 트랙'),
                const Tab(text: '가사'),
                Tab(text: '댓글 (${_comments.length})'),
              ],
            ),

            Expanded(
              child: TabBarView(
                controller: _tabController,
                children: [
                  // Tab 1: Up Next
                  ListView.builder(
                    padding: const EdgeInsets.all(12),
                    itemCount: widget.queue.length,
                    itemBuilder: (ctx, idx) {
                      final t = widget.queue[idx];
                      final active = t.id == track.id;
                      return ListTile(
                        selected: active,
                        selectedTileColor: Colors.white10,
                        onTap: () => widget.onSelectTrack(t),
                        leading: Container(
                          width: 42,
                          height: 42,
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(6),
                            gradient: LinearGradient(
                              colors: [t.accentColor, t.secondaryColor],
                            ),
                          ),
                          child: const Icon(Icons.music_note, size: 20),
                        ),
                        title: Text(t.title,
                            style: const TextStyle(fontWeight: FontWeight.w600)),
                        subtitle: Text(t.artist,
                            style: const TextStyle(
                                color: Colors.white60, fontSize: 12)),
                      );
                    },
                  ),

                  // Tab 2: Lyrics
                  ListView(
                    padding: const EdgeInsets.all(20),
                    children: [
                      if (track.aiPrompt != null && track.aiPrompt!.isNotEmpty)
                        Container(
                          padding: const EdgeInsets.all(12),
                          margin: const EdgeInsets.only(bottom: 16),
                          decoration: BoxDecoration(
                            color: Colors.white10,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Text(
                            'AI 프롬프트: ${track.aiPrompt}',
                            style: const TextStyle(
                                fontSize: 12, color: Color(0xFFFBBF24)),
                          ),
                        ),
                      ...(track.lyrics.isNotEmpty
                              ? _buildSyncedLyricWidgets(
                                  track.lyrics,
                                  track.durationSec,
                                )
                              : [
                                  const Padding(
                                    padding: EdgeInsets.symmetric(vertical: 6),
                                    child: Text(
                                      '가사 정보가 아직 등록되지 않았습니다.',
                                      style: TextStyle(
                                        fontSize: 16,
                                        color: Colors.white60,
                                        height: 1.5,
                                      ),
                                    ),
                                  ),
                                ]),
                    ],
                  ),

                  // Tab 3: Comments
                  Column(
                    children: [
                      Padding(
                        padding: const EdgeInsets.fromLTRB(12, 10, 12, 6),
                        child: Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: _commentCtrl,
                                decoration: InputDecoration(
                                  hintText: '크리에이터에게 댓글 남기기...',
                                  filled: true,
                                  fillColor: Colors.white10,
                                  contentPadding: const EdgeInsets.symmetric(
                                      horizontal: 14, vertical: 10),
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(24),
                                    borderSide: BorderSide.none,
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            CircleAvatar(
                              backgroundColor: const Color(0xFFFF4E45),
                              child: IconButton(
                                icon: const Icon(Icons.send,
                                    color: Colors.white, size: 18),
                                onPressed: _postComment,
                              ),
                            ),
                          ],
                        ),
                      ),
                      Expanded(
                        child: ListView.builder(
                          padding: const EdgeInsets.symmetric(horizontal: 12),
                          itemCount: _comments.length,
                          itemBuilder: (ctx, idx) {
                            final c = _comments[idx];
                            return Card(
                              color: Colors.white.withValues(alpha: 0.06),
                              margin: const EdgeInsets.symmetric(vertical: 4),
                              child: Padding(
                                padding: const EdgeInsets.all(12),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      mainAxisAlignment:
                                          MainAxisAlignment.spaceBetween,
                                      children: [
                                        Text(
                                          c.authorName,
                                          style: const TextStyle(
                                              fontWeight: FontWeight.bold,
                                              fontSize: 12),
                                        ),
                                        Text(
                                          c.createdAt,
                                          style: const TextStyle(
                                              color: Colors.white54,
                                              fontSize: 11),
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: 6),
                                    Text(c.body,
                                        style: const TextStyle(fontSize: 13)),
                                  ],
                                ),
                              ),
                            );
                          },
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
