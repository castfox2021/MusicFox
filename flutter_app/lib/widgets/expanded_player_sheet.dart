import 'dart:math';
import 'package:flutter/material.dart';
import '../models/music_models.dart';
import '../services/api_service.dart';
import '../services/audio_player_service.dart';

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

  const ExpandedPlayerSheet({
    super.key,
    required this.track,
    required this.queue,
    required this.audioService,
    required this.onSelectTrack,
    required this.onNext,
    required this.onPrev,
    required this.onTip10Fp,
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

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 3, vsync: this);
    _loadComments();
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
    _tabController.dispose();
    _commentCtrl.dispose();
    super.dispose();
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
                        icon: const Icon(Icons.flag_outlined, color: Colors.white70),
                        tooltip: '콘텐츠 신고하기',
                        onPressed: () async {
                          await _api.reportContent(
                            targetType: 'track',
                            targetId: track.id,
                            reason: 'Reported from iOS/Android app',
                          );
                          if (!context.mounted) return;
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(content: Text('"${track.title}" 신고가 접수되었습니다.')),
                          );
                        },
                      ),
                      IconButton(
                        icon: Icon(
                          _liked ? Icons.thumb_up : Icons.thumb_up_outlined,
                          color: _liked ? const Color(0xFFFF4E45) : Colors.white,
                        ),
                        onPressed: () => setState(() => _liked = !_liked),
                      ),
                    ],
                  ),
                ],
              ),
            ),

            // Artwork + Title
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
              child: const Icon(Icons.graphic_eq, size: 72, color: Colors.white),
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
                              ? track.lyrics
                              : ['가사 정보가 아직 등록되지 않았습니다.'])
                          .map(
                        (line) => Padding(
                          padding: const EdgeInsets.symmetric(vertical: 6),
                          child: Text(
                            line,
                            style: const TextStyle(
                              fontSize: 17,
                              fontWeight: FontWeight.w500,
                              height: 1.5,
                            ),
                          ),
                        ),
                      ),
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
